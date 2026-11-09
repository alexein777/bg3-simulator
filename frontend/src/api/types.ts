// Request and response shapes of the backend API (src/bg3sim/api/schemas).

export type HealthResponse = {
    status: 'ok' | string;
};

export type TurnSimulationRequest = {
    iterations: number;
    seed: number | null;
    target_ac: number;
    plan: TurnPlanRequest;
    budget_spec: TurnBudgetSpecRequest;
    target_defenses: TargetDefensesRequest;
};

/**
 * Damage types the target resists, is vulnerable to, or is immune to. Never
 * 'untyped', and no type repeats within a list.
 */
export type TargetDefensesRequest = {
    resistances: DamageType[];
    vulnerabilities: DamageType[];
    immunities: DamageType[];
};

export type SourceRefRequest = {
    kind: SourceKind;
    name: string;
    description?: string;
    tags?: string[];
};

export type SourceKind =
    | 'weapon'
    | 'spell'
    | 'item'
    | 'feat'
    | 'attribute'
    | 'proficiency'
    | 'class_feature'
    | 'condition'
    | 'other';

export type RollMode = 'normal' | 'advantage' | 'disadvantage';

export type DamageType =
    | 'untyped'
    | 'slashing'
    | 'piercing'
    | 'bludgeoning'
    | 'fire'
    | 'cold'
    | 'lightning'
    | 'thunder'
    | 'poison'
    | 'acid'
    | 'force'
    | 'necrotic'
    | 'radiant'
    | 'psychic';

/** Applied by the backend in BG3 order (GWF first), whatever the list order. */
export type DamageDiceModifier = 'great_weapon_fighting' | 'savage_attacker';

export type AttackBonusComponentRequest = {
    source: SourceRefRequest;
    flat: number;
    pool_label: string | null;
};

export type AttackBonusRequest = {
    components: AttackBonusComponentRequest[];
};

export type DamageComponentRequest = {
    source: SourceRefRequest;
    flat_bonus: number;
    pool_label: string | null;
    damage_type: DamageType;
    dice_modifiers: DamageDiceModifier[];
};

export type DamageProfileRequest = {
    components: DamageComponentRequest[];
};

export type D20TestSpecRequest = {
    mode: RollMode;
    halfling_luck: boolean;
};

export type AttackProfileRequest = {
    name: string;
    attack_bonus: AttackBonusRequest;
    damage: DamageProfileRequest;
    spec: D20TestSpecRequest;
    crit_min: number;
    once_per_turn_damage: DamageComponentRequest[];
};

export type ActionType = 'action' | 'bonus_action';

export type ActionCostRequest = {
    kind: ActionType;
    amount: number;
};

export type TurnStepRequest = {
    name: string;
    cost: ActionCostRequest;
    attack: AttackProfileRequest;
    /**
     * Attack rolls made with `attack` for the one cost, 1-20 (default 1), e.g.
     * Eldritch Blast's beams. The build compiler doesn't use it yet.
     */
    attack_count?: number;
};

export type TurnPlanRequest = {
    steps: TurnStepRequest[];
};

export type TurnBudgetSpecRequest = {
    actions: number;
    bonus_actions: number;
};

export type TurnMetrics = {
    mean_damage: number;
    stddev_damage: number;
    median_damage: number;
    p90_damage: number;
    p95_damage: number;
    max_damage: number;
    total_damage: number;
    zero_damage_rate: number;
    hit_rate: number;
    crit_rate: number;
    miss_rate: number;
    nat1_rate: number;
};

/**
 * Rows of kind 'condition' are the target's defenses, e.g. "Resistance:
 * piercing": the change to the damage dealt, negative or positive.
 */
export type SourceDamage = {
    kind: SourceKind;
    name: string;
    mean_damage: number;
};

export type TurnSimulationResponse = {
    sample_size: number;
    seed: number | null;
    metrics: TurnMetrics;
    damage_by_source: SourceDamage[];
};

/** Iterations are per AC. Each AC uses its own RNG from the seed. */
export type AcSweepRequest = {
    iterations: number;
    seed: number | null;
    ac_values: number[];
    plan: TurnPlanRequest;
    budget_spec: TurnBudgetSpecRequest;
    target_defenses: TargetDefensesRequest;
};

export type AcSweepRow = {
    ac: number;
    sample_size: number;
    metrics: TurnMetrics;
};

/** Rows are sorted by AC. */
export type AcSweepResponse = {
    rows: AcSweepRow[];
    seed: number | null;
};
