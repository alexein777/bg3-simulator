import type { TurnBudgetSpecRequest } from '../../../api/types';

type BudgetEditorProps = {
    budget: TurnBudgetSpecRequest;
    onChange: (budget: TurnBudgetSpecRequest) => void;
};

export function BudgetEditor({ budget, onChange }: BudgetEditorProps) {
    return (
        <section className="subsection">
            <h3>Turn Budget</h3>
            <div className="inline-grid-2">
                <label htmlFor="budget-actions">
                    Actions
                    <input
                        id="budget-actions"
                        type="number"
                        value={budget.actions}
                        min={0}
                        onChange={(event) =>
                            onChange({ ...budget, actions: Number(event.target.value) })
                        }
                    />
                </label>

                <label htmlFor="budget-bonus-actions">
                    Bonus actions
                    <input
                        id="budget-bonus-actions"
                        type="number"
                        value={budget.bonus_actions}
                        min={0}
                        onChange={(event) =>
                            onChange({ ...budget, bonus_actions: Number(event.target.value) })
                        }
                    />
                </label>
            </div>
        </section>
    );
}
