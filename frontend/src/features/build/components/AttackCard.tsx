import type { RollMode } from '../../../api/types';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import {
    attackContext,
    compileAttack,
    firstSneakAttackId,
    sneakAttackStatus,
    summarizeStep,
    weaponLabel,
    type SneakAttackStatus,
} from '../compile';
import type { Build, PlannedAttack, Scenario } from '../model';
import { moveAttack, removeAttack, setRollMode } from '../model';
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
    const summary = context ? summarizeStep(compileAttack(build, scenario, attack, index)) : null;
    const sneakAttackFirst = firstSneakAttackId(build, scenario) === attack.id;
    const sneakNote = context
        ? NO_SNEAK_ATTACK[sneakAttackStatus(build, scenario, attack, context.weapon)]
        : undefined;
    const isMain = attack.hand === 'main';
    const hand = isMain ? 'Main hand' : 'Off hand';
    const title = context ? `${hand}: ${weaponLabel(context.weapon, context.slot)}` : hand;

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
                    <strong>{title}</strong>
                    <span className={isMain ? 'cost cost-action' : 'cost cost-bonus'}>
                        {isMain ? 'Action' : 'Bonus action'}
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
            {issues.map((issue) => (
                <p className="issue" key={issue.message}>
                    {issue.message}
                </p>
            ))}
        </li>
    );
}
