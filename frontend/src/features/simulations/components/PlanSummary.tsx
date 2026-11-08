import { bonusComponentLabel, damageComponentLabel, planBudgetUsage } from '../plan';
import type { TurnBudgetSpecRequest, TurnStepRequest } from '../../../api/types';

type PlanSummaryProps = {
    steps: TurnStepRequest[];
    budget: TurnBudgetSpecRequest;
    validationError: string | null;
};

export function PlanSummary({ steps, budget, validationError }: PlanSummaryProps) {
    const usage = planBudgetUsage(steps);

    return (
        <section className="subsection summary-box" aria-live="polite">
            <h3>Turn Plan Summary</h3>
            <p>
                Budget: {budget.actions} action(s), {budget.bonus_actions} bonus action(s)
            </p>
            <p>
                Planned usage: {usage.actions} action(s), {usage.bonusActions} bonus action(s)
            </p>
            <ul className="summary-list">
                {steps.map((step, index) => (
                    <li key={`summary-${index}`}>
                        <strong>{step.name}</strong> [{step.cost.kind} x{step.cost.amount}] -{' '}
                        {step.attack.name} (crit {step.attack.crit_min}, mode {step.attack.spec.mode}
                        {step.attack.spec.halfling_luck ? ', halfling luck' : ''})
                        <div>
                            To-hit:{' '}
                            {step.attack.attack_bonus.components.map(bonusComponentLabel).join(' + ')}
                        </div>
                        <div>
                            Damage:{' '}
                            {step.attack.damage.components.map(damageComponentLabel).join(' + ')}
                        </div>
                    </li>
                ))}
            </ul>
            {validationError ? <p className="error">{validationError}</p> : null}
        </section>
    );
}
