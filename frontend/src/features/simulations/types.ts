export type HealthResponse = {
    status: 'ok' | string;
};

export type TurnSimulationRequest = {
    iterations: number;
    seed: number | null;
    target_ac: number;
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

export type TurnSimulationResponse = {
    sample_size: number;
    seed: number | null;
    metrics: TurnMetrics;
};
