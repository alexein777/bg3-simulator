import type { DamageType, RollMode } from '../../../api/types';
import { NumberStepper } from '../../../components/ui/NumberStepper';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import {
    ABILITY_SHORT_NAMES,
    attackContext,
    attackRollsLabel,
    compileAttack,
    firstSneakAttackId,
    isAttackStep,
    plannedAttackTitle,
    sneakAttackStatus,
    stepMark,
    summarizeSaveStep,
    summarizeStep,
    type SneakAttackStatus,
} from '../compile';
import { attackBonusTexts } from '../bonuses';
import type { Build, CustomSaveCast, PlannedAttack, Scenario, SpellCast, SpellChoice } from '../model';
import {
    CUSTOM_SAVE,
    CUSTOM_SPELL,
    isCatalogCast,
    isCustomSaveCast,
    isWeaponAttack,
    makesAttackRolls,
    moveAttack,
    removeAttack,
    setRollMode,
    setSpell,
    setSpellSlot,
    setSpellVariant,
    updateCustomSave,
    updateCustomSpell,
} from '../model';
import {
    ABILITIES,
    ABILITY_NAMES,
    MAX_NAME_LENGTH,
    MAX_SPELL_ATTACK_ROLLS,
    MAX_SPELL_DICE,
    TARGET_DAMAGE_TYPES,
    fullCasterMaxSlot,
    type Ability,
} from '../rules';
import {
    CUSTOM_SAVE_NAME,
    CUSTOM_SPELL_NAME,
    DICE,
    MAX_SPELL_SLOT,
    SPELLS,
    spellById,
    type Die,
    type SaveOutcome,
    type SpellDefinition,
} from '../spells';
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

/** "fire", "choose a type", or "DEX save, fire" for a spell the target saves against. */
function spellOptionDetail(spell: SpellDefinition): string {
    const damage = spell.variants ? 'choose a type' : spell.damageType;
    return spell.save ? `${ABILITY_SHORT_NAMES[spell.save.ability]} save, ${damage}` : damage;
}

const SPELL_OPTIONS: SelectOption[] = [
    ...SPELLS.map((spell) => ({
        value: spell.id,
        label: `${spell.name} (${spellOptionDetail(spell)}, ${spell.range})`,
        group: spell.level === 0 ? 'Cantrips' : `Level ${spell.level} spells`,
    })),
    { value: CUSTOM_SPELL, label: 'Custom spell attack', group: 'Your own' },
    { value: CUSTOM_SAVE, label: 'Custom saving throw spell', group: 'Your own' },
];

const SAVE_ABILITY_OPTIONS = ABILITIES.map((ability) => ({
    value: ability,
    label: ABILITY_NAMES[ability],
}));

export const SAVE_OUTCOME_LABELS: Record<SaveOutcome, string> = {
    half: 'Half damage',
    none: 'No damage',
};

const SAVE_OUTCOME_OPTIONS = Object.entries(SAVE_OUTCOME_LABELS).map(([value, label]) => ({
    value,
    label,
}));

const DIE_OPTIONS = DICE.map((die) => ({ value: die, label: die }));

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/** A leveled spell's slots: its own level up to 6. */
function slotOptions(spell: SpellDefinition) {
    return Array.from({ length: MAX_SPELL_SLOT - spell.level + 1 }, (_, i) => {
        const slot = spell.level + i;
        return { value: String(slot), label: `Level ${slot}${slot === spell.level ? '' : ' (upcast)'}` };
    });
}

/** e.g. "Thunder (3d8 base)", "Fire (2d8 base)": each type with its dice at the spell's own level. */
function variantOptions(spell: SpellDefinition) {
    return (spell.variants ?? []).map((variant) => ({
        value: variant.damageType,
        label: `${capitalize(variant.damageType)} (${variant.dice}${spell.base.die} base)`,
    }));
}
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
    const custom = attack.kind === 'spell' && attack.spellId === CUSTOM_SPELL ? attack : null;
    const saveCast = isCustomSaveCast(attack) ? attack : null;
    const catalogCast = isCatalogCast(attack) ? attack : null;
    const spell = catalogCast ? spellById(catalogCast.spellId) : null;
    const slot = spell && catalogCast && spell.level > 0 ? (catalogCast.slot ?? spell.level) : null;
    const fullCasterSlot = fullCasterMaxSlot(build.character.level);
    // A weapon attack compiles only when its hand holds a weapon.
    const step = context || attack.kind === 'spell' ? compileAttack(build, scenario, attack, index) : null;
    const summary = step && isAttackStep(step) ? summarizeStep(step) : null;
    const mark = step && isAttackStep(step) ? stepMark(step) : null;
    const saveSummary = step && !isAttackStep(step) ? summarizeSaveStep(step) : null;
    const sneakAttackFirst = firstSneakAttackId(build, scenario) === attack.id;
    const sneakNote =
        context && isWeaponAttack(attack)
            ? NO_SNEAK_ATTACK[sneakAttackStatus(build, scenario, attack, context.weapon)]
            : undefined;
    const isAction = attack.kind === 'spell' || attack.hand === 'main';
    const rolls = summary && makesAttackRolls(attack) ? attackRollsLabel(attack, summary.attackRolls) : null;
    const bonuses = attackBonusTexts(build, attack);
    const bonusLine = bonuses.length > 0 ? <p className="hint attack-bonuses">Bonuses: {bonuses.join(' · ')}</p> : null;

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
            {spell && catalogCast && (slot !== null || spell.variants) ? (
                <div className="grid-2">
                    {slot !== null ? (
                        <SelectField
                            id={`spell-slot-${attack.id}`}
                            label="Spell slot"
                            value={String(slot)}
                            options={slotOptions(spell)}
                            onChange={(value) => update((b) => setSpellSlot(b, attack.id, Number(value)))}
                        />
                    ) : null}
                    {spell.variants ? (
                        <SelectField
                            id={`spell-variant-${attack.id}`}
                            label="Damage type"
                            value={catalogCast.damageType ?? spell.variants[0].damageType}
                            options={variantOptions(spell)}
                            onChange={(value) => update((b) => setSpellVariant(b, attack.id, value as DamageType))}
                        />
                    ) : null}
                </div>
            ) : null}
            {custom ? <CustomSpellFields cast={custom} update={update} /> : null}
            {saveCast ? <CustomSaveFields cast={saveCast} update={update} /> : null}
            {makesAttackRolls(attack) ? (
                <SegmentedControl
                    name={`roll-mode-${attack.id}`}
                    label={`Roll for attack ${index + 1}`}
                    hideLabel
                    value={attack.rollMode}
                    options={ROLL_MODE_OPTIONS}
                    onChange={(mode) => update((b) => setRollMode(b, attack.id, mode))}
                />
            ) : null}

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
                        {slot !== null ? <li className="chip">Level {slot} slot</li> : null}
                        {mark ? <li className="chip chip-gold">{mark} +1d6</li> : null}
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
                    {bonusLine}
                </>
            ) : null}
            {saveSummary ? (
                <>
                    <p className="attack-summary">
                        <span>
                            <strong>DC {saveSummary.dc}</strong> {saveSummary.ability} save
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{saveSummary.damage}</span>
                    </p>
                    <ul className="chips" aria-label="Also applies">
                        <li className="chip">Saving throw</li>
                        <li className="chip">{SAVE_OUTCOME_LABELS[saveSummary.onSuccess]} on a success</li>
                        {slot !== null ? <li className="chip">Level {slot} slot</li> : null}
                    </ul>
                    {bonusLine}
                    <p className="hint">
                        The target rolls d20 + its {saveSummary.ability} save bonus (under Target)
                        against your spell save DC. Saves never crit.
                    </p>
                </>
            ) : null}
            {sneakNote ? <p className="hint">{sneakNote}</p> : null}
            {spell?.note ? <p className="hint">{spell.note}</p> : null}
            {slot !== null && slot > fullCasterSlot ? (
                <p className="hint">
                    A full caster gets level {slot} slots at character level {2 * slot - 1}; this
                    build is level {build.character.level}. Slots aren't spent here.
                </p>
            ) : null}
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

/** What every custom spell has: a name, and the damage dice and type it rolls. */
type SpellDamage = { name: string; dice: number; die: Die; damageType: DamageType };

type SpellDamageFieldsProps = {
    id: string;
    value: SpellDamage;
    placeholder: string;
    set: (changes: Partial<SpellDamage>) => void;
};

/** The name field; the dice and damage type fields go in the caller's grid. */
function SpellNameField({ id, value, placeholder, set }: SpellDamageFieldsProps) {
    return (
        <div className="field">
            <label htmlFor={`spell-name-${id}`}>Spell name</label>
            <input
                id={`spell-name-${id}`}
                type="text"
                value={value.name}
                maxLength={MAX_NAME_LENGTH}
                placeholder={placeholder}
                onChange={(event) => set({ name: event.target.value })}
            />
        </div>
    );
}

function SpellDamageFields({ id, value, set }: SpellDamageFieldsProps) {
    return (
        <>
            <NumberStepper
                id={`spell-dice-${id}`}
                label="Damage dice"
                value={value.dice}
                min={1}
                max={MAX_SPELL_DICE}
                onChange={(dice) => set({ dice })}
            />
            <SelectField
                id={`spell-die-${id}`}
                label="Die"
                value={value.die}
                options={DIE_OPTIONS}
                onChange={(die) => set({ die: die as Die })}
            />
            <SelectField
                id={`spell-type-${id}`}
                label="Damage type"
                value={value.damageType}
                options={DAMAGE_TYPE_OPTIONS}
                onChange={(damageType) => set({ damageType: damageType as DamageType })}
            />
        </>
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
    const fields = { id, value: custom, placeholder: CUSTOM_SPELL_NAME, set };

    return (
        <div className="custom-spell">
            <SpellNameField {...fields} />
            <div className="grid-2">
                <SpellDamageFields {...fields} />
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

/** The numbers of a custom saving-throw spell: what the target saves against. */
function CustomSaveFields({ cast, update }: { cast: CustomSaveCast; update: BuildUpdater }) {
    const { id, save } = cast;
    const set = (changes: Partial<typeof save>) => update((b) => updateCustomSave(b, id, changes));
    const fields = { id, value: save, placeholder: CUSTOM_SAVE_NAME, set };

    return (
        <div className="custom-spell">
            <SpellNameField {...fields} />
            <div className="grid-2">
                <SpellDamageFields {...fields} />
                <SelectField
                    id={`spell-save-${id}`}
                    label="Saving throw"
                    value={save.ability}
                    options={SAVE_ABILITY_OPTIONS}
                    onChange={(ability) => set({ ability: ability as Ability })}
                />
                <SelectField
                    id={`spell-success-${id}`}
                    label="On a successful save"
                    value={save.onSuccess}
                    options={SAVE_OUTCOME_OPTIONS}
                    onChange={(onSuccess) => set({ onSuccess: onSuccess as SaveOutcome })}
                />
            </div>
        </div>
    );
}
