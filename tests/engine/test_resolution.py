from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.types import HitOutcome, RollMode
from bg3sim.engine.resolution import resolve_attack_roll
from bg3sim.engine.rng import RNG


def test_resolve_attack_roll_nat1_auto_miss(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    # Patch the function used by `resolve_attack_roll` so it always returns 1.
    # `resolution` imports `roll_d20_test` at module scope, so patch that target.
    mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=1)

    outcome = resolve_attack_roll(rng=rng, spec=spec, attack_bonus=1000, target_ac=1)

    assert outcome == HitOutcome.MISS


def test_resolve_attack_roll_nat20_auto_crit(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    # Patch the function used by `resolve_attack_roll` so it always returns 20.
    # `resolution` imports `roll_d20_test` at module scope, so patch that target.
    mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=20)

    outcome = resolve_attack_roll(rng=rng, spec=spec, attack_bonus=-1000, target_ac=100)

    assert outcome == HitOutcome.CRIT


def test_resolve_attack_roll_total_equals_ac_is_hit(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    for ac in range(2, 31):
        attack_bonus = ac - 2
        roll = ac - attack_bonus  # So total roll equals AC
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=roll)
        outcome = resolve_attack_roll(
            rng=rng, spec=spec, attack_bonus=attack_bonus, target_ac=ac
        )
        assert outcome == HitOutcome.HIT


def test_resolve_attack_roll_total_less_than_ac_is_miss(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    for ac in range(2, 31):
        attack_bonus = ac - 1
        roll = ac - attack_bonus - 1  # So total roll is one less than AC
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=roll)
        outcome = resolve_attack_roll(
            rng=rng, spec=spec, attack_bonus=attack_bonus, target_ac=ac
        )
        assert outcome == HitOutcome.MISS


def test_resolve_attack_roll_expanded_crit_range(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    attack_bonus = 2

    for crit_min in range(2, 20):
        # Patch the function used by `resolve_attack_roll` so it always returns `crit_min`.
        # `resolution` imports `roll_d20_test` at module scope, so patch that target.
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=crit_min)
        target_ac = (
            crit_min + attack_bonus
        )  # So the roll would hit but only crit if `crit_min` is met

        outcome = resolve_attack_roll(
            rng=rng,
            spec=spec,
            attack_bonus=attack_bonus,
            target_ac=target_ac,
            crit_min=crit_min,
        )

        assert outcome == HitOutcome.CRIT


def test_resolve_attack_roll_expanded_crit_range_but_roll_misses_on_high_ac(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    attack_bonus = 2

    for crit_min in range(2, 20):
        # Patch the function used by `resolve_attack_roll` so it always returns `crit_min`.
        # `resolution` imports `roll_d20_test` at module scope, so patch that target.
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=crit_min)
        target_ac = (
            crit_min + attack_bonus + 1
        )  # So the roll would miss due to high AC, even though it meets `crit_min`

        outcome = resolve_attack_roll(
            rng=rng,
            spec=spec,
            attack_bonus=attack_bonus,
            target_ac=target_ac,
            crit_min=crit_min,
        )

        assert outcome == HitOutcome.MISS
