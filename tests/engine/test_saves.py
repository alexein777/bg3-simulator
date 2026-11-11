"""Resolving one saving throw: the target's d20, the damage, and the order of
halving and defenses (D17), with scripted dice."""

from fractions import Fraction

import pytest

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageContribution, DamageProfile
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.dice import DicePool
from bg3sim.domain.saves import SaveOnSuccess, SaveProfile
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import Ability, DamageType, RollMode
from bg3sim.engine.defenses import DEFENSE_SOURCES, DamageTaken
from bg3sim.engine.saves import SAVE_SOURCES, halve_on_save, resolve_save
from tests.support import ScriptedRandom, exact_distribution, source

FIRE = DamageType.FIRE
COLD = DamageType.COLD
SPELL = source('Test spell', SourceKind.SPELL)
FROST = source('Frost', SourceKind.SPELL)


def save(
    pool: str = '2d6',
    *,
    dc: int = 15,
    on_success: SaveOnSuccess = SaveOnSuccess.HALF,
    spec: D20TestSpec = D20TestSpec(),
    extra: tuple[DamageComponent, ...] = (),
) -> SaveProfile:
    """A ``pool`` fire save against ``dc``, plus any ``extra`` components."""
    fire = DamageComponent(
        source=SPELL, pool=DicePool.from_label(pool), damage_type=FIRE
    )
    return SaveProfile(
        name='Test spell',
        dc=dc,
        ability=Ability.DEXTERITY,
        damage=DamageProfile(components=[fire, *extra]),
        on_success=on_success,
        spec=spec,
    )


def row(src: SourceRef, damage_type: DamageType, amount: int) -> DamageContribution:
    return DamageContribution(source=src, damage_type=damage_type, amount=amount)


def saved(damage_type: DamageType, amount: int) -> DamageContribution:
    return row(SAVE_SOURCES[damage_type], damage_type, amount)


def defended(
    taken: DamageTaken, damage_type: DamageType, amount: int
) -> DamageContribution:
    return row(DEFENSE_SOURCES[taken, damage_type], damage_type, amount)


def test_a_failed_save_takes_the_damage_in_full() -> None:
    rng = ScriptedRandom([12, 6, 5])  # 12 + 2 misses DC 15; then 2d6

    result = resolve_save(rng, save(), bonus=2)

    assert not result.succeeded
    assert (result.natural_roll, result.bonus, result.dc) == (12, 2, 15)
    assert result.damage_result.contributions == (row(SPELL, FIRE, 11),)
    assert rng.remaining == 0


def test_a_natural_20_below_the_dc_fails_and_never_crits() -> None:
    # The dice roll once: two draws for 2d6, not four.
    rng = ScriptedRandom([20, 6, 6])

    result = resolve_save(rng, save(dc=25), bonus=0)

    assert not result.succeeded
    assert result.total_damage == 12
    assert rng.remaining == 0


def test_a_natural_1_that_meets_the_dc_succeeds() -> None:
    result = resolve_save(ScriptedRandom([1, 6, 5]), save(), bonus=14)

    assert result.succeeded
    assert result.damage_result.contributions == (
        row(SPELL, FIRE, 11),
        saved(FIRE, -6),
    )
    assert result.total_damage == 5


def test_a_success_halves_each_damage_type_rounding_down() -> None:
    frost = DamageComponent(
        source=FROST, pool=DicePool.from_label('1d4'), damage_type=COLD
    )
    # Fire 5 and cold 3: halved per type, 2 + 1 = 3, not (5 + 3) // 2 = 4.
    result = resolve_save(ScriptedRandom([18, 5, 3]), save('1d6', extra=(frost,)), 0)

    assert result.damage_result.contributions == (
        row(SPELL, FIRE, 5),
        row(FROST, COLD, 3),
        saved(FIRE, -3),
        saved(COLD, -2),
    )
    assert result.total_damage == 3


def test_halving_totals_each_type_before_rounding() -> None:
    # Two fire contributions of 3: 6 halves to 3, not 1 + 1.
    contributions = [row(SPELL, FIRE, 3), row(FROST, FIRE, 3)]

    assert halve_on_save(contributions) == [*contributions, saved(FIRE, -3)]
    assert halve_on_save([row(SPELL, FIRE, 1)]) == [
        row(SPELL, FIRE, 1),
        saved(FIRE, -1),
    ]
    assert halve_on_save([]) == []
    # Nothing to halve, so no change row.
    assert halve_on_save([row(SPELL, FIRE, 0)]) == [row(SPELL, FIRE, 0)]


def test_a_success_that_negates_rolls_no_damage_dice() -> None:
    rng = ScriptedRandom([15])

    result = resolve_save(rng, save(on_success=SaveOnSuccess.NONE), bonus=0)

    assert result.succeeded
    assert result.damage_result.contributions == ()
    assert rng.remaining == 0
    failed = resolve_save(
        ScriptedRandom([14, 2, 3]), save(on_success=SaveOnSuccess.NONE), bonus=0
    )
    assert failed.total_damage == 5


@pytest.mark.parametrize(
    ('defenses', 'last_row', 'total'),
    [
        # D17: halve for the save first, then the defense: 13 -> 6 -> ...
        (DamageDefenses(resistances={FIRE}), defended(DamageTaken.HALF, FIRE, -3), 3),
        (
            DamageDefenses(vulnerabilities={FIRE}),
            defended(DamageTaken.DOUBLE, FIRE, 6),
            12,
        ),
        (DamageDefenses(immunities={FIRE}), defended(DamageTaken.NONE, FIRE, -6), 0),
    ],
)
def test_defenses_apply_after_a_successful_save(
    defenses: DamageDefenses, last_row: DamageContribution, total: int
) -> None:
    result = resolve_save(ScriptedRandom([19, 6, 4, 3]), save('3d6'), 0, defenses)

    assert result.damage_result.contributions == (
        row(SPELL, FIRE, 13),
        saved(FIRE, -7),
        last_row,
    )
    assert result.total_damage == total


def test_defenses_apply_to_a_failed_save_as_to_a_hit() -> None:
    resistant = DamageDefenses(resistances={FIRE})

    result = resolve_save(ScriptedRandom([2, 6, 4, 3]), save('3d6'), 0, resistant)

    assert result.damage_result.contributions == (
        row(SPELL, FIRE, 13),
        defended(DamageTaken.HALF, FIRE, -7),
    )
    # Untouched damage types keep no defense rows.
    cold = DamageDefenses(resistances={COLD})
    assert (
        resolve_save(ScriptedRandom([2, 6, 4, 3]), save('3d6'), 0, cold).total_damage
        == 13
    )


@pytest.mark.parametrize(
    ('mode', 'draws', 'natural', 'damage'),
    [
        # Two d20s: the higher 16 succeeds, so no damage dice are rolled.
        (RollMode.ADVANTAGE, [4, 16], 16, 0),
        # The lower 4 fails: 2d6 follow.
        (RollMode.DISADVANTAGE, [16, 4, 1, 1], 4, 2),
    ],
)
def test_the_target_rolls_with_its_own_advantage_or_disadvantage(
    mode: RollMode, draws: list[int], natural: int, damage: int
) -> None:
    profile = save(on_success=SaveOnSuccess.NONE, spec=D20TestSpec(mode=mode))
    rng = ScriptedRandom(draws)

    result = resolve_save(rng, profile, bonus=0)

    assert result.natural_roll == natural
    assert result.total_damage == damage
    assert rng.remaining == 0


def test_the_targets_halfling_luck_rerolls_a_natural_1() -> None:
    profile = save(on_success=SaveOnSuccess.NONE, spec=D20TestSpec(halfling_luck=True))

    result = resolve_save(ScriptedRandom([1, 15]), profile, bonus=0)

    assert result.natural_roll == 15
    assert result.succeeded


def test_expected_damage_matches_the_exact_odds() -> None:
    # 2d6 fire, DC 15 against +2: the target fails on 1-12, so 60% of the time.
    # Full damage averages 7; half averages (7 - 1/2) / 2, as 2d6 is odd half
    # the time. So 0.6 * 7 + 0.4 * 13/4 = 11/2.
    distribution = exact_distribution(
        lambda rng: resolve_save(rng, save(), bonus=2).total_damage
    )

    assert sum(p * damage for damage, p in distribution.items()) == Fraction(11, 2)
