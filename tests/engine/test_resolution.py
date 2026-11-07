import pytest

from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind
from bg3sim.domain.types import HitOutcome, RollMode
from bg3sim.engine.resolution import (
    classify_attack_roll,
    resolve_attack_roll,
    roll_attack_bonus,
)
from tests.support import ScriptedRandom, source


@pytest.mark.parametrize(
    ('natural', 'total', 'target_ac', 'crit_min', 'expected'),
    [
        # A natural 1 misses no matter the total.
        (1, 1001, 1, 20, HitOutcome.MISS),
        # A natural 20 crits (and hits) no matter the AC.
        (20, -980, 100, 20, HitOutcome.CRIT),
        # An expanded crit range crits even when the total is below AC (BG3).
        (19, 21, 30, 19, HitOutcome.CRIT),
        (18, 21, 30, 19, HitOutcome.MISS),
        # Otherwise the total is compared with AC; meeting it hits.
        (10, 16, 16, 20, HitOutcome.HIT),
        (10, 15, 16, 20, HitOutcome.MISS),
        (2, 40, 16, 20, HitOutcome.HIT),
    ],
)
def test_classify_attack_roll(
    natural: int, total: int, target_ac: int, crit_min: int, expected: HitOutcome
) -> None:
    assert classify_attack_roll(natural, total, target_ac, crit_min) == expected


def test_roll_attack_bonus_flat_only_draws_no_dice() -> None:
    rng = ScriptedRandom([])
    src = source('Base attack bonus')

    res = roll_attack_bonus(rng, AttackBonus.flat(7, source=src))

    assert res.total == 7
    assert [(c.source, c.amount) for c in res.contributions] == [(src, 7)]


def test_roll_attack_bonus_rolls_dice_and_keeps_attribution() -> None:
    base = source('Base attack bonus')
    bless = source('Bless', SourceKind.SPELL)
    bonus = AttackBonus(
        components=[
            AttackBonusComponent(source=base, flat=5),
            AttackBonusComponent(
                source=bless, pool=DicePool.from_label('1d4'), flat=-1
            ),
        ]
    )

    res = roll_attack_bonus(ScriptedRandom([3]), bonus)

    assert res.total == 7
    assert [(c.source, c.amount) for c in res.contributions] == [(base, 5), (bless, 2)]


def test_resolve_attack_roll_draws_d20_before_bonus_dice() -> None:
    bonus = AttackBonus.pool(DicePool.from_label('1d4'), source=source('Bless'))
    rng = ScriptedRandom([14, 2])

    res = resolve_attack_roll(rng, spec=D20TestSpec(), attack_bonus=bonus, target_ac=16)

    assert res.natural_roll == 14
    assert res.bonus_result.total == 2
    assert res.total == 16
    assert res.hit_outcome == HitOutcome.HIT
    assert rng.remaining == 0


def test_resolve_attack_roll_uses_roll_mode_and_crit_range() -> None:
    bonus = AttackBonus.flat(1, source=source())

    res = resolve_attack_roll(
        ScriptedRandom([3, 19]),
        spec=D20TestSpec(mode=RollMode.ADVANTAGE),
        attack_bonus=bonus,
        target_ac=25,
        crit_min=19,
    )

    assert res.natural_roll == 19
    assert res.hit_outcome == HitOutcome.CRIT
