import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import { ToggleField } from '../../../components/ui/ToggleField';
import { attackAbilityNote, gearSaveDc, spellAttack, spellSaveDc } from '../compile';
import type { Build, Character, Feats, FightingStyle, SpellcastingAbility } from '../model';
import {
    FIGHTING_STYLES,
    SPELLCASTING_ABILITIES,
    updateAbilities,
    updateCharacter,
    updateFeats,
} from '../model';
import {
    ABILITIES,
    ABILITY_NAMES,
    CRIT_THRESHOLDS,
    MAX_ABILITY_SCORE,
    MAX_ATTACKS_PER_ACTION,
    MAX_LEVEL,
    MAX_NAME_LENGTH,
    MAX_SNEAK_ATTACK_DICE,
    MIN_ABILITY_SCORE,
    MIN_LEVEL,
    abilityModifier,
    formatModifier,
    proficiencyBonus,
    sneakAttackLevels,
} from '../rules';
import type { BuildUpdater } from './types';

const SNEAK_ATTACK_OPTIONS: SelectOption[] = [
    { value: '0', label: 'None' },
    ...Array.from({ length: MAX_SNEAK_ATTACK_DICE }, (_, i) => ({
        value: String(i + 1),
        label: `${i + 1}d6 (${sneakAttackLevels(i + 1)})`,
    })),
];

export const ATTACKS_PER_ACTION_LABELS = [
    'One attack',
    'Two: Extra Attack (level 5 martial classes)',
    'Three: Improved Extra Attack (Fighter 11)',
];
const ATTACKS_PER_ACTION_OPTIONS: SelectOption[] = Array.from(
    { length: MAX_ATTACKS_PER_ACTION },
    (_, i) => ({ value: String(i + 1), label: ATTACKS_PER_ACTION_LABELS[i] }),
);

/** How a crit threshold reads. Effects lower it by different amounts, so past 19 only the total is named. */
export function critLabel(threshold: number): string {
    if (threshold === 20) {
        return 'Natural 20';
    }
    if (threshold === 19) {
        return '19–20: Improved Critical Hit (Champion 3)';
    }
    return `${threshold}–20: lowered by ${20 - threshold}`;
}
const CRIT_OPTIONS: SelectOption[] = CRIT_THRESHOLDS.map((threshold) => ({
    value: String(threshold),
    label: critLabel(threshold),
}));

export const FIGHTING_STYLE_LABELS: Record<FightingStyle, string> = {
    none: 'None',
    archery: 'Archery: +2 to hit with ranged weapons',
    dueling: 'Duelling: +2 damage with a one-handed melee weapon',
    great_weapon_fighting: 'Great Weapon Fighting: reroll 1s and 2s',
    two_weapon_fighting: 'Two-Weapon Fighting: modifier on off-hand damage',
};
const SPELLCASTING_OPTIONS: SelectOption[] = SPELLCASTING_ABILITIES.map((ability) => ({
    value: ability,
    label: ABILITY_NAMES[ability],
}));

const FIGHTING_STYLE_OPTIONS = FIGHTING_STYLES.map((style) => ({
    value: style,
    label: FIGHTING_STYLE_LABELS[style],
}));

export const FEAT_TOGGLES: { feat: keyof Feats; label: string; description: string }[] = [
    {
        feat: 'savageAttacker',
        label: 'Savage Attacker',
        description: 'Melee damage dice are rolled twice; the higher roll counts.',
    },
    {
        feat: 'greatWeaponMaster',
        label: 'Great Weapon Master: All In',
        description: '−5 to hit, +10 damage with two-handed melee weapons.',
    },
    {
        feat: 'sharpshooter',
        label: 'Sharpshooter: All In',
        description: '−5 to hit, +10 damage with ranged weapons.',
    },
    {
        feat: 'dualWielder',
        label: 'Dual Wielder',
        description: "Dual-wield one-handed weapons that aren't Light.",
    },
    {
        feat: 'spellSniper',
        label: 'Spell Sniper',
        description: 'Spell attacks crit on a roll one lower.',
    },
];

type CharacterPanelProps = {
    build: Build;
    update: BuildUpdater;
};

export function CharacterPanel({ build, update }: CharacterPanelProps) {
    const { character } = build;
    const set = (changes: Partial<Character>) => update((b) => updateCharacter(b, changes));
    const setFeats = (changes: Partial<Feats>) => update((b) => updateFeats(b, changes));
    const spell = spellAttack(build);

    return (
        <Panel title="Character" subtitle="Level, ability scores and class features">
            <div className="grid-2">
                <div className="field">
                    <label htmlFor="character-name">Name</label>
                    <input
                        id="character-name"
                        type="text"
                        value={character.name}
                        maxLength={MAX_NAME_LENGTH}
                        placeholder="My build"
                        onChange={(event) => set({ name: event.target.value })}
                    />
                </div>
                <NumberStepper
                    id="level"
                    label="Level"
                    value={character.level}
                    min={MIN_LEVEL}
                    max={MAX_LEVEL}
                    onChange={(level) => set({ level })}
                    badge={`Prof. ${formatModifier(proficiencyBonus(character.level))}`}
                />
            </div>

            <h3 className="section-title">Ability scores</h3>
            <div className="grid-3">
                {ABILITIES.map((ability) => (
                    <NumberStepper
                        key={ability}
                        id={ability}
                        label={ABILITY_NAMES[ability]}
                        value={character.abilities[ability]}
                        min={MIN_ABILITY_SCORE}
                        max={MAX_ABILITY_SCORE}
                        onChange={(score) => update((b) => updateAbilities(b, { [ability]: score }))}
                        badge={formatModifier(abilityModifier(character.abilities[ability]))}
                    />
                ))}
            </div>
            <p className="hint">
                {attackAbilityNote(build)} Weapons only use Strength or Dexterity; spells use
                your spellcasting ability.
            </p>

            <h3 className="section-title">Class features</h3>
            <div className="grid-2">
                <SelectField
                    id="sneak-attack"
                    label="Sneak Attack"
                    value={String(character.sneakAttackDice)}
                    options={SNEAK_ATTACK_OPTIONS}
                    onChange={(value) => set({ sneakAttackDice: Number(value) })}
                />
                <SelectField
                    id="attacks-per-action"
                    label="Attacks per Attack action"
                    value={String(character.attacksPerAction)}
                    options={ATTACKS_PER_ACTION_OPTIONS}
                    onChange={(value) => set({ attacksPerAction: Number(value) })}
                />
                <SelectField
                    id="crit-threshold"
                    label="Critical hits on"
                    value={String(character.critThreshold)}
                    options={CRIT_OPTIONS}
                    onChange={(value) => set({ critThreshold: Number(value) })}
                />
                <SelectField
                    id="fighting-style"
                    label="Fighting style"
                    value={character.fightingStyle}
                    options={FIGHTING_STYLE_OPTIONS}
                    onChange={(value) => set({ fightingStyle: value as FightingStyle })}
                />
            </div>
            <div className="toggle-list">
                <ToggleField
                    id="fast-hands"
                    label="Fast Hands"
                    description="Thief 3: an extra bonus action every turn."
                    checked={character.fastHands}
                    onChange={(fastHands) => set({ fastHands })}
                />
                <ToggleField
                    id="halfling-luck"
                    label="Halfling Luck"
                    description="Every natural 1 on an attack roll is rerolled once."
                    checked={character.halflingLuck}
                    onChange={(halflingLuck) => set({ halflingLuck })}
                />
            </div>

            <h3 className="section-title">Spellcasting</h3>
            <div className="grid-2">
                <SelectField
                    id="spellcasting-ability"
                    label="Spellcasting ability"
                    value={character.spellcastingAbility}
                    options={SPELLCASTING_OPTIONS}
                    onChange={(value) => set({ spellcastingAbility: value as SpellcastingAbility })}
                    hint={
                        `Spell attacks: ${formatModifier(spell.bonus)} to hit ` +
                        `(${ABILITY_NAMES[character.spellcastingAbility]} ${formatModifier(spell.modifier)}, ` +
                        `proficiency ${formatModifier(proficiencyBonus(character.level))}` +
                        `${spell.gear > 0 ? `, other bonuses ${formatModifier(spell.gear)}` : ''}). ` +
                        `Spell save DC ${spellSaveDc(build)}` +
                        `${gearSaveDc(build) > 0 ? `, with other bonuses ${formatModifier(gearSaveDc(build))}` : ''}.`
                    }
                />
            </div>
            <div className="toggle-list">
                <ToggleField
                    id="agonising-blast"
                    label="Agonising Blast"
                    description="Warlock 2: Eldritch Blast beams add your Charisma modifier."
                    checked={character.agonisingBlast}
                    onChange={(agonisingBlast) => set({ agonisingBlast })}
                />
            </div>

            <h3 className="section-title">Feats</h3>
            <div className="toggle-list">
                {FEAT_TOGGLES.map(({ feat, label, description }) => (
                    <ToggleField
                        key={feat}
                        id={`feat-${feat}`}
                        label={label}
                        description={description}
                        checked={character.feats[feat]}
                        onChange={(checked) => setFeats({ [feat]: checked })}
                    />
                ))}
            </div>
        </Panel>
    );
}
