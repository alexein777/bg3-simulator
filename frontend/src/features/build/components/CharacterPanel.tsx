import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import { ToggleField } from '../../../components/ui/ToggleField';
import type { Character, Feats, FightingStyle } from '../model';
import { updateCharacter, updateFeats } from '../model';
import {
    MAX_ABILITY_SCORE,
    MAX_LEVEL,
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

const ATTACKS_PER_ACTION_OPTIONS: SelectOption[] = [
    { value: '1', label: 'One attack' },
    { value: '2', label: 'Two: Extra Attack (level 5 martial classes)' },
    { value: '3', label: 'Three: Improved Extra Attack (Fighter 11)' },
];

const CRIT_OPTIONS: SelectOption[] = [
    { value: '20', label: 'Natural 20' },
    { value: '19', label: '19–20: Improved Critical Hit (Champion 3)' },
    { value: '18', label: '18–20: two crit-range effects' },
];

const FIGHTING_STYLE_OPTIONS: { value: FightingStyle; label: string }[] = [
    { value: 'none', label: 'None' },
    { value: 'archery', label: 'Archery: +2 to hit with ranged weapons' },
    { value: 'dueling', label: 'Duelling: +2 damage with a one-handed melee weapon' },
    { value: 'great_weapon_fighting', label: 'Great Weapon Fighting: reroll 1s and 2s' },
    { value: 'two_weapon_fighting', label: 'Two-Weapon Fighting: modifier on off-hand damage' },
];

const FEAT_TOGGLES: { feat: keyof Feats; label: string; description: string }[] = [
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
];

type CharacterPanelProps = {
    character: Character;
    update: BuildUpdater;
};

export function CharacterPanel({ character, update }: CharacterPanelProps) {
    const set = (changes: Partial<Character>) => update((build) => updateCharacter(build, changes));
    const setFeats = (changes: Partial<Feats>) => update((build) => updateFeats(build, changes));
    const abilityBadge = (score: number) => formatModifier(abilityModifier(score));

    return (
        <Panel title="Character" subtitle="Level, abilities and class features">
            <div className="field">
                <label htmlFor="character-name">Name</label>
                <input
                    id="character-name"
                    type="text"
                    value={character.name}
                    placeholder="My build"
                    onChange={(event) => set({ name: event.target.value })}
                />
            </div>

            <div className="grid-3">
                <NumberStepper
                    id="level"
                    label="Level"
                    value={character.level}
                    min={MIN_LEVEL}
                    max={MAX_LEVEL}
                    onChange={(level) => set({ level })}
                    badge={`Prof. ${formatModifier(proficiencyBonus(character.level))}`}
                />
                <NumberStepper
                    id="strength"
                    label="Strength"
                    value={character.strength}
                    min={MIN_ABILITY_SCORE}
                    max={MAX_ABILITY_SCORE}
                    onChange={(strength) => set({ strength })}
                    badge={abilityBadge(character.strength)}
                />
                <NumberStepper
                    id="dexterity"
                    label="Dexterity"
                    value={character.dexterity}
                    min={MIN_ABILITY_SCORE}
                    max={MAX_ABILITY_SCORE}
                    onChange={(dexterity) => set({ dexterity })}
                    badge={abilityBadge(character.dexterity)}
                />
            </div>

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
