"""
Save steps in turns, runs, sweeps and statistics (S11a): the target's saving
throws add damage alongside attack rolls, without touching anything that is
about attack rolls (hits, crits, Sneak Attack).
"""

import pytest

from bg3sim.domain.damages import (
    DamageComponent,
    DamageContribution,
    DamageProfile,
    DamageResult,
)
from bg3sim.domain.dice import DicePool
from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.predicates import HadHit
from bg3sim.domain.saves import SaveBonuses, SaveOnSuccess, SaveProfile, SaveResult
from bg3sim.domain.sources import SourceKind
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnResult,
    TurnStep,
)
from bg3sim.domain.types import Ability, DamageType, HitOutcome
from bg3sim.engine.rng import RNG
from bg3sim.engine.saves import SAVE_SOURCES
from bg3sim.engine.simulation import TurnsSimResult, simulate_turns
from bg3sim.engine.turn import resolve_turn
from bg3sim.reporting.aggregate import (
    max_single_turn_damage_by_source,
    total_damage_by_source,
    total_damage_by_type,
)
from bg3sim.reporting.metrics import TurnStats
from bg3sim.scenarios.sweep import sweep_ac, sweep_ac_seeded
from tests.support import (
    SNEAK_ATTACK_SOURCE,
    ScriptedRandom,
    attack_profile,
    attack_result,
    sneak_attack,
    source,
)

ACTION = ActionCost(ActionType.ACTION)
BONUS_ACTION = ActionCost(ActionType.BONUS_ACTION)
ONE_EACH = TurnBudgetSpec(actions=1, bonus_actions=1)
FIRE = DamageType.FIRE
SPELL = source('Fire spell', SourceKind.SPELL)

# DC 15 DEX save, 2d6 fire, half on a success.
FIRE_SAVE = SaveProfile(
    name='Fire spell',
    dc=15,
    ability=Ability.DEXTERITY,
    damage=DamageProfile(
        components=[
            DamageComponent(
                source=SPELL, pool=DicePool.from_label('2d6'), damage_type=FIRE
            )
        ]
    ),
    on_success=SaveOnSuccess.HALF,
)
# +5 to hit, 1d8 + 3 slashing, with Sneak Attack (2d6).
SNEAKY = attack_profile(once_per_turn_damage=[sneak_attack()])
SAVE_THEN_ATTACK = TurnPlan(
    steps=[
        TurnStep(cost=ACTION, save=FIRE_SAVE),
        TurnStep(cost=BONUS_ACTION, attack=SNEAKY),
    ]
)


def test_a_turn_resolves_saves_and_attacks_in_order() -> None:
    # Save: d20 5 fails, 3 + 4 fire. Attack: 15 + 5 hits AC 14, 1d8 6 + 3, and
    # Sneak Attack 2 + 2: the save didn't use it up.
    rng = ScriptedRandom([5, 3, 4, 15, 6, 2, 2])

    turn = resolve_turn(rng, SAVE_THEN_ATTACK, 14, ONE_EACH)

    assert [s.total_damage for s in turn.saves] == [7]
    assert [a.total_damage for a in turn.attacks] == [13]
    assert SNEAK_ATTACK_SOURCE in {
        c.source for c in turn.attacks[0].damage_result.contributions
    }
    assert turn.total_damage == 20
    assert rng.remaining == 0


def test_conditions_see_saves_but_a_failed_save_is_not_a_hit() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, save=FIRE_SAVE),
            TurnStep(cost=BONUS_ACTION, attack=SNEAKY, condition=HadHit()),
        ]
    )
    rng = ScriptedRandom([5, 3, 4])

    turn = resolve_turn(rng, plan, 14, ONE_EACH)

    assert turn.attacks == ()
    assert turn.total_damage == 7
    assert rng.remaining == 0


@pytest.mark.parametrize(
    ('bonuses', 'succeeded'),
    [
        (SaveBonuses(dexterity=5), True),  # 10 + 5 meets DC 15
        (SaveBonuses(wisdom=5), False),  # a DEX save: +0
        (SaveBonuses(), False),
    ],
)
def test_the_target_adds_its_bonus_for_the_saves_ability(
    bonuses: SaveBonuses, succeeded: bool
) -> None:
    plan = TurnPlan(steps=[TurnStep(cost=ACTION, save=FIRE_SAVE)])

    turn = resolve_turn(
        ScriptedRandom([10, 3, 4]), plan, 14, ONE_EACH, save_bonuses=bonuses
    )

    assert turn.saves[0].succeeded is succeeded
    assert turn.total_damage == (3 if succeeded else 7)


def test_a_save_step_pays_its_cost() -> None:
    plan = TurnPlan(steps=[TurnStep(cost=ACTION, save=FIRE_SAVE)] * 2)

    with pytest.raises(TurnPlanValidationError, match='requires 2 actions'):
        resolve_turn(RNG(seed=1), plan, 14, ONE_EACH)


def test_runs_and_sweeps_pass_the_save_bonuses_on() -> None:
    # +30 to DEX saves: every save succeeds, so every one is halved.
    always = SaveBonuses(dexterity=30)

    run = simulate_turns(
        RNG(seed=3), SAVE_THEN_ATTACK, 14, 200, ONE_EACH, save_bonuses=always
    )
    plain = simulate_turns(RNG(seed=3), SAVE_THEN_ATTACK, 14, 200, ONE_EACH)

    assert all(s.succeeded for s in run.all_saves)
    assert len(run.all_saves) == 200
    assert not all(s.succeeded for s in plain.all_saves)
    for sweep_row in sweep_ac(
        RNG(seed=4), SAVE_THEN_ATTACK, [10, 20], 50, ONE_EACH, save_bonuses=always
    ):
        assert all(s.succeeded for s in sweep_row.result.all_saves)
    seeded = sweep_ac_seeded(
        5, SAVE_THEN_ATTACK, [10, 20], 300, ONE_EACH, save_bonuses=always
    )
    for row in seeded:
        expected = simulate_turns(
            RNG(seed=5), SAVE_THEN_ATTACK, row.ac, 300, ONE_EACH, save_bonuses=always
        )
        assert row.metrics == TurnStats.of(expected.turns).metrics()
    assert seeded != sweep_ac_seeded(5, SAVE_THEN_ATTACK, [10, 20], 300, ONE_EACH)


def _saved(damage: int, halved_by: int = 0) -> SaveResult:
    """A DC 15 save: failed for full ``damage``, or made and halved."""
    contributions = [DamageContribution(source=SPELL, damage_type=FIRE, amount=damage)]
    if halved_by:
        contributions.append(
            DamageContribution(
                source=SAVE_SOURCES[FIRE], damage_type=FIRE, amount=-halved_by
            )
        )
    return SaveResult(
        natural_roll=15 if halved_by else 10,
        bonus=0,
        dc=15,
        damage_result=DamageResult(contributions=contributions),
    )


TURNS = [
    TurnResult(attacks=[attack_result(9)], saves=[_saved(12, halved_by=6)]),
    TurnResult(attacks=[attack_result(0, outcome=HitOutcome.MISS)], saves=[_saved(8)]),
]


def test_statistics_count_save_damage_but_rates_count_attack_rolls() -> None:
    stats = TurnStats.of(TURNS)
    metrics = stats.metrics()

    assert metrics.total_damage == 9 + 6 + 8
    assert metrics.mean_damage == 23 / 2
    assert metrics.max_damage == 15
    assert (metrics.hit_rate, metrics.miss_rate) == (0.5, 0.5)
    # One save made (halved to 6), one failed (8).
    assert metrics.failed_save_rate == 0.5
    assert metrics.mean_damage_per_save == (6 + 8) / 2
    assert stats.mean_damage_by_source() == {
        source('Weapon', SourceKind.WEAPON): 4.5,
        SPELL: 10.0,
        SAVE_SOURCES[FIRE]: -3.0,
    }


def test_aggregates_count_save_damage() -> None:
    sim = TurnsSimResult(turns=TURNS)

    assert total_damage_by_source(sim) == {
        source('Weapon', SourceKind.WEAPON): 9,
        SPELL: 20,
        SAVE_SOURCES[FIRE]: -6,
    }
    assert max_single_turn_damage_by_source(sim)[SPELL] == 12
    assert total_damage_by_type(sim) == {DamageType.SLASHING: 9, FIRE: 14}


def test_a_run_of_only_saves_has_save_statistics_and_no_attack_rates() -> None:
    metrics = TurnStats.of(
        [TurnResult(saves=[_saved(8), _saved(10, halved_by=5)]), TurnResult()]
    ).metrics()

    assert (metrics.hit_rate, metrics.crit_rate) == (None, None)
    assert (metrics.miss_rate, metrics.nat1_rate) == (None, None)
    assert metrics.failed_save_rate == 0.5
    assert metrics.mean_damage_per_save == (8 + 5) / 2
    assert metrics.mean_damage == 13 / 2
    assert metrics.zero_damage_rate == 0.5
    summary = metrics.summary.splitlines()
    assert summary[7].startswith('Hit rate') and summary[7].endswith('n/a')
    assert summary[11].startswith('Failed save rate') and summary[11].endswith('50.00%')
    assert summary[12].startswith('Mean damage per save') and summary[12].endswith(
        '6.50'
    )


def test_a_run_without_saves_has_no_save_statistics() -> None:
    metrics = TurnStats.of([TurnResult(attacks=[attack_result(4)])]).metrics()

    assert (metrics.failed_save_rate, metrics.mean_damage_per_save) == (None, None)
    assert metrics.summary.splitlines()[12].endswith('n/a')


def test_the_failed_save_rate_converges_on_the_exact_odds() -> None:
    # DC 15 against +2 fails on a natural 1-12: 60%.
    plan = TurnPlan(steps=[TurnStep(cost=ACTION, save=FIRE_SAVE)])

    run = simulate_turns(
        RNG(seed=9), plan, 14, 20_000, ONE_EACH, save_bonuses=SaveBonuses(dexterity=2)
    )
    metrics = TurnStats.of(run.turns).metrics()

    assert metrics.failed_save_rate == pytest.approx(0.60, abs=0.01)
    # 2d6: 0.6 * 7 + 0.4 * 13/4 = 5.5 per save (exact odds in test_saves.py).
    assert metrics.mean_damage_per_save == pytest.approx(5.5, abs=0.06)
