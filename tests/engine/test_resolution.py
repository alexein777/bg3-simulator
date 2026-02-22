from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import HitOutcome, RollMode
from bg3sim.engine.resolution import resolve_attack_roll, roll_attack_bonus
from bg3sim.engine.rng import RNG


def test_roll_attack_bonus_flat_only() -> None:
    rng = RNG(seed=123)

    src = SourceRef(kind=SourceKind.OTHER, name='Base attack bonus')
    bonus = AttackBonus.flat(7, source=src)

    res = roll_attack_bonus(rng, bonus)

    assert res.total == 7
    assert len(res.contributions) == 1
    assert res.contributions[0].source == src
    assert res.contributions[0].amount == 7


def test_roll_attack_bonus_includes_dice_pool() -> None:
    rng = RNG(seed=42)

    base = SourceRef(kind=SourceKind.OTHER, name='Base attack bonus')
    bless = SourceRef(kind=SourceKind.SPELL, name='Bless')

    bonus = AttackBonus(
        components=(
            AttackBonusComponent(source=base, flat=5),
            AttackBonusComponent(source=bless, pool=DicePool.from_label('1d4')),
        )
    )

    res = roll_attack_bonus(rng, bonus)

    # deterministic with seed: we don't assert exact d4 face unless you want;
    # we assert bounds and attribution
    assert 6 <= res.total <= 9
    assert len(res.contributions) == 2
    assert res.contributions[0].amount == 5
    assert 1 <= res.contributions[1].amount <= 4


def test_resolve_attack_roll_nat1_auto_miss(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    # Patch the function used by `resolve_attack_roll` so it always returns 1.
    # `resolution` imports `roll_d20_test` at module scope, so patch that target.
    mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=1)

    bonus = AttackBonus.flat(
        1000, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
    )
    res = resolve_attack_roll(rng=rng, spec=spec, attack_bonus=bonus, target_ac=1)

    assert res.hit_outcome == HitOutcome.MISS


def test_resolve_attack_roll_nat20_auto_crit(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    # Patch the function used by `resolve_attack_roll` so it always returns 20.
    # `resolution` imports `roll_d20_test` at module scope, so patch that target.
    mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=20)

    bonus = AttackBonus.flat(
        -1000, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
    )
    res = resolve_attack_roll(rng=rng, spec=spec, attack_bonus=bonus, target_ac=100)

    assert res.hit_outcome == HitOutcome.CRIT


def test_resolve_attack_roll_total_equals_ac_is_hit(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    roll = 2  # Fix the natural roll to 2 for deterministic testing

    for ac in range(2, 31):
        flat_bonus = 1 if ac - roll == 0 else ac - roll
        attack_bonus = AttackBonus.flat(
            flat_bonus, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
        )  # Set bonus so that total roll equals AC
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=roll)
        res = resolve_attack_roll(
            rng=rng, spec=spec, attack_bonus=attack_bonus, target_ac=ac
        )
        assert res.hit_outcome == HitOutcome.HIT


def test_resolve_attack_roll_total_less_than_ac_is_miss(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    roll = 2  # Fix the natural roll to 2 for deterministic testing

    for ac in range(2, 31):
        flat_bonus = -1 if ac - roll - 1 == 0 else ac - roll - 1
        attack_bonus = AttackBonus.flat(
            flat_bonus, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
        )  # Set bonus so that total roll is 1 less than AC
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=roll)
        res = resolve_attack_roll(
            rng=rng, spec=spec, attack_bonus=attack_bonus, target_ac=ac
        )
        assert res.hit_outcome == HitOutcome.MISS


def test_resolve_attack_roll_expanded_crit_range(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    flat_bonus = 2
    attack_bonus = AttackBonus.flat(
        flat_bonus, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
    )

    for crit_min in range(2, 20):
        # Patch the function used by `resolve_attack_roll` so it always returns `crit_min`.
        # `resolution` imports `roll_d20_test` at module scope, so patch that target.
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=crit_min)
        target_ac = (
            crit_min + flat_bonus
        )  # So the roll would hit but only crit if `crit_min` is met

        res = resolve_attack_roll(
            rng=rng,
            spec=spec,
            attack_bonus=attack_bonus,
            target_ac=target_ac,
            crit_min=crit_min,
        )

        assert res.hit_outcome == HitOutcome.CRIT


def test_resolve_attack_roll_expanded_crit_range_but_roll_misses_on_high_ac(mocker):
    rng = RNG(seed=123)
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    flat_bonus = 2
    attack_bonus = AttackBonus.flat(
        flat_bonus, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
    )

    for crit_min in range(2, 20):
        # Patch the function used by `resolve_attack_roll` so it always returns `crit_min`.
        # `resolution` imports `roll_d20_test` at module scope, so patch that target.
        mocker.patch('bg3sim.engine.resolution.roll_d20_test', return_value=crit_min)
        target_ac = (
            crit_min + flat_bonus + 1
        )  # So the roll would miss due to high AC, even though it meets `crit_min`

        res = resolve_attack_roll(
            rng=rng,
            spec=spec,
            attack_bonus=attack_bonus,
            target_ac=target_ac,
            crit_min=crit_min,
        )

        assert res.hit_outcome == HitOutcome.MISS
