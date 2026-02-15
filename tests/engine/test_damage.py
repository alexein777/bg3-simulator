from bg3sim.domain.damage import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool, Die
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.rng import RNG


def test_roll_damage_miss_is_zero():
    rng = RNG(seed=123)
    profile = DamageProfile(
        components=[
            DamageComponent(
                pool=DicePool(die=Die(6), count=2),
                flat_bonus=3,
                damage_type='fire',
            ),
            DamageComponent(
                pool=DicePool(die=Die(8), count=1),
                flat_bonus=0,
                damage_type='cold',
            ),
        ]
    )

    damage = roll_damage(rng=rng, profile=profile, hit_outcome=HitOutcome.MISS)
    assert damage == 0


def test_roll_damage_is_positive_and_deterministic() -> None:
    profile = DamageProfile(
        components=[
            DamageComponent(
                pool=DicePool(die=Die(4), count=2),
                flat_bonus=3,
                damage_type='fire',
            ),
            DamageComponent(
                pool=DicePool(die=Die(8), count=1),
                flat_bonus=0,
                damage_type='cold',
            ),
        ]
    )

    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    damage1 = roll_damage(rng=rng1, profile=profile, hit_outcome=HitOutcome.HIT)
    damage2 = roll_damage(rng=rng2, profile=profile, hit_outcome=HitOutcome.HIT)
    assert damage1 == damage2
    assert damage1 > 0


def test_roll_damage_crit_rolls_dice_twice() -> None:
    profile = DamageProfile(
        components=[
            DamageComponent(
                pool=DicePool.from_label('1d6'),
                flat_bonus=3,
                damage_type='fire',
            ),
        ]
    )

    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    damage_hit = roll_damage(rng=rng1, profile=profile, hit_outcome=HitOutcome.HIT)
    damage_crit = roll_damage(rng=rng2, profile=profile, hit_outcome=HitOutcome.CRIT)

    assert damage_crit > damage_hit
    assert 1 + 3 + 1 <= damage_crit <= 6 + 3 + 6  # Min is 1d6 + flat, Max is 2d6 + flat


def test_roll_damage_multiple_components_sum() -> None:
    profile = DamageProfile(
        components=[
            DamageComponent(pool=DicePool.from_label('1d6'), flat_bonus=2),
            DamageComponent(pool=DicePool.from_label('2d4'), flat_bonus=0),
        ]
    )

    rng1 = RNG(seed=99)
    rng2 = RNG(seed=99)

    dmg1 = roll_damage(rng1, profile, HitOutcome.HIT)
    dmg2 = roll_damage(rng2, profile, HitOutcome.HIT)

    assert dmg1 == dmg2
    assert 1 + 2 + (2 * 1) <= dmg1 <= 6 + 2 + (2 * 4)  # (1d6+2) + (2d4)
