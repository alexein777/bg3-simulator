import type { DamageType, RollMode } from '../../../api/types';
import { NumberStepper } from '../../../components/ui/NumberStepper';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import {
    attackContext,
    attackRollsLabel,
    compileAttack,
    firstSneakAttackId,
    plannedAttackTitle,
    sneakAttackStatus,
    summarizeStep,
    type SneakAttackStatus,
} from '../compile';
import type { Build, PlannedAttack, Scenario, SpellCast, SpellChoice } from '../model';
import {
    CUSTOM_SPELL,
    moveAttack,
    removeAttack,
    setRollMode,
    setSpell,
    updateCustomSpell,
} from '../model';
import {
    MAX_NAME_LENGTH,
    MAX_SPELL_ATTACK_ROLLS,
    MAX_SPELL_DICE,
    TARGET_DAMAGE_TYPES,
} from '../rules';
import { CUSTOM_SPELL_NAME, DICE, SPELLS, spellById, type Die } from '../spells';
import type { BuildIssue } from '../validate';
import type { BuildUpdater } from './types';

export const ROLL_MODE_OPTIONS: { value: RollMode; label: string }[] = [
    { value: 'normal', label: 'Normal' },
    { value: 'advantage', label: 'Advantage' },
    { value: 'disadvantage', label: 'Disadvantage' },
];

const NO_SNEAK_ATTACK: Partial<Record<SneakAttackStatus, string>> = {
    weapon: 'No Sneak Attack: needs a finesse or ranged weapon.',
    disadvantage: 'No Sneak Attack while you have disadvantage.',
    needs_advantage_or_ally: 'No Sneak Attack: needs advantage or an ally next to the target.',
};

export const DICE_MODIFIER_LABELS = {
    great_weapon_fighting: 'Great Weapon Fighting',
    savage_attacker: 'Savage Attacker',
} as const;

const SPELL_OPTIONS: SelectOption[] = [
    ...SPELLS.map((spell) => ({
        value: spell.id,
        label: `${spell.name} (${spell.damageType}, ${spell.range})`,
        group: 'Cantrips',
    })),
    { value: CUSTOM_SPELL, label: 'Custom spell attack', group: 'Your own' },
];

const DIE_OPTIONS = DICE.map((die) => ({ value: die, label: die }));
const DAMAGE_TYPE_OPTIONS = TARGET_DAMAGE_TYPES.map((type) => ({
    value: type,
    label: type[0].toUpperCase() + type.slice(1),
}));

type AttackCardProps = {
    build: Build;
    scenario: Scenario;
    attack: PlannedAttack;
    index: number;
    issues: BuildIssue[];
    update: BuildUpdater;
};

export function AttackCard({ build, scenario, attack, index, issues, update }: AttackCardProps) {
    const { attacks } = build.turn;
    const context = attackContext(build, attack);
    const spell = attack.kind === 'spell' && attack.spellId !== CUSTOM_SPELL ? spellById(attack.spellId) : null;
    const custom = attack.kind === 'spell' && attack.spellId === CUSTOM_SPELL ? attack : null;
    const summary =
        context || attack.kind === 'spell' ? summarizeStep(compileAttack(build, scenario, attack, index)) : null;
    const sneakAttackFirst = firstSneakAttackId(build, scenario) === attack.id;
    const sneakNote = context
        ? NO_SNEAK_ATTACK[sneakAttackStatus(build, scenario, attack, context.weapon)]
        : undefined;
    const isAction = attack.kind === 'spell' || attack.hand === 'main';
    const rolls = summary ? attackRollsLabel(attack, summary.attackRolls) : null;

    return (
        <li
            className={issues.length > 0 ? 'attack-card has-issue' : 'attack-card'}
            aria-label={`Attack ${index + 1}`}
        >
            <div className="attack-card-header">
                <span className="attack-index" aria-hidden="true">
                    {index + 1}
                </span>
                <div className="attack-title">
                    <strong>{plannedAttackTitle(build, attack)}</strong>
                    <span className={isAction ? 'cost cost-action' : 'cost cost-bonus'}>
                        {isAction ? 'Action' : 'Bonus action'}
                    </span>
                </div>
                <div className="attack-card-buttons">
                    <button
                        type="button"
                        className="icon-button"
                        aria-label={`Move attack ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => update((b) => moveAttack(b, attack.id, -1))}
                    >
                        ↑
                    </button>
                    <button
                        type="button"
                        className="icon-button"
                        aria-label={`Move attack ${index + 1} down`}
                        disabled={index === attacks.length - 1}
                        onClick={() => update((b) => moveAttack(b, attack.id, 1))}
                    >
                        ↓
                    </button>
                    <button
                        type="button"
                        className="icon-button danger"
                        aria-label={`Remove attack ${index + 1}`}
                        onClick={() => update((b) => removeAttack(b, attack.id))}
                    >
                        ✕
                    </button>
                </div>
            </div>

            {attack.kind === 'spell' ? (
                <SelectField
                    id={`spell-${attack.id}`}
                    label="Spell"
                    value={attack.spellId}
                    options={SPELL_OPTIONS}
                    onChange={(choice) => update((b) => setSpell(b, attack.id, choice as SpellChoice))}
                />
            ) : null}
            {custom ? <CustomSpellFields cast={custom} update={update} /> : null}
            <SegmentedControl
                name={`roll-mode-${attack.id}`}
                label={`Roll for attack ${index + 1}`}
                hideLabel
                value={attack.rollMode}
                options={ROLL_MODE_OPTIONS}
                onChange={(mode) => update((b) => setRollMode(b, attack.id, mode))}
            />

            {summary ? (
                <>
                    <p className="attack-summary">
                        <span>
                            <strong>{summary.toHit}</strong> to hit
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{summary.damage}</span>
                    </p>
                    <ul className="chips" aria-label="Also applies">
                        {rolls ? <li className="chip chip-gold">{rolls}</li> : null}
                        {spell ? (
                            <li className="chip">
                                {spell.delivery === 'melee' ? 'Melee' : 'Ranged'} spell attack
                            </li>
                        ) : null}
                        {custom ? <li className="chip">Spell attack</li> : null}
                        {summary.sneakAttack ? (
                            <li className="chip chip-gold">
                                Sneak Attack {summary.sneakAttack}{' '}
                                {sneakAttackFirst ? 'on a hit' : 'if not used yet'}
                            </li>
                        ) : null}
                        {summary.critRange ? (
                            <li className="chip">Crits on {summary.critRange}</li>
                        ) : null}
                        {summary.diceModifiers.map((modifier) => (
                            <li className="chip" key={modifier}>
                                {DICE_MODIFIER_LABELS[modifier]}
                            </li>
                        ))}
                    </ul>
                </>
            ) : null}
            {sneakNote ? <p className="hint">{sneakNote}</p> : null}
            {spell?.note ? <p className="hint">{spell.note}</p> : null}
            {custom ? (
                <p className="hint">
                    Rolls exactly these numbers: it doesn't grow with level, and Agonising Blast
                    doesn't apply.
                </p>
            ) : null}
            {issues.map((issue) => (
                <p className="issue" key={issue.message}>
                    {issue.message}
                </p>
            ))}
        </li>
    );
}

type CustomSpellFieldsProps = {
    cast: Extract<SpellCast, { spellId: typeof CUSTOM_SPELL }>;
    update: BuildUpdater;
};

/** The numbers of a custom spell attack: what one cast rolls. */
function CustomSpellFields({ cast, update }: CustomSpellFieldsProps) {
    const { id, custom } = cast;
    const set = (changes: Partial<typeof custom>) => update((b) => updateCustomSpell(b, id, changes));

    return (
        <div className="custom-spell">
            <div className="field">
                <label htmlFor={`spell-name-${id}`}>Spell name</label>
                <input
                    id={`spell-name-${id}`}
                    type="text"
                    value={custom.name}
                    maxLength={MAX_NAME_LENGTH}
                    placeholder={CUSTOM_SPELL_NAME}
                    onChange={(event) => set({ name: event.target.value })}
                />
            </div>
            <div className="grid-2">
                <NumberStepper
                    id={`spell-dice-${id}`}
                    label="Damage dice"
                    value={custom.dice}
                    min={1}
                    max={MAX_SPELL_DICE}
                    onChange={(dice) => set({ dice })}
                />
                <SelectField
                    id={`spell-die-${id}`}
                    label="Die"
                    value={custom.die}
                    options={DIE_OPTIONS}
                    onChange={(die) => set({ die: die as Die })}
                />
                <SelectField
                    id={`spell-type-${id}`}
                    label="Damage type"
                    value={custom.damageType}
                    options={DAMAGE_TYPE_OPTIONS}
                    onChange={(damageType) => set({ damageType: damageType as DamageType })}
                />
                <NumberStepper
                    id={`spell-rolls-${id}`}
                    label="Attack rolls"
                    value={custom.attackRolls}
                    min={1}
                    max={MAX_SPELL_ATTACK_ROLLS}
                    onChange={(attackRolls) => set({ attackRolls })}
                />
            </div>
        </div>
    );
}
