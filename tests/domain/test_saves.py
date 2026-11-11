import pytest

from bg3sim.domain.damages import (
    DamageComponent,
    DamageContribution,
    DamageProfile,
    DamageResult,
)
from bg3sim.domain.dice import DicePool
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.saves import (
    SaveBonuses,
    SaveOnSuccess,
    SaveProfile,
    SaveResult,
    save_succeeds,
)
from bg3sim.domain.turns import ActionCost, ActionType, TurnResult, TurnStep
from bg3sim.domain.types import Ability, DamageType, HitOutcome
from tests.support import attack_profile, attack_result, source

FIRE_DAMAGE = DamageProfile(
    components=[
        DamageComponent(
            source=source('Fireball'),
            pool=DicePool.from_label('8d6'),
            damage_type=DamageType.FIRE,
        )
    ]
)


def fireball(dc: int = 15) -> SaveProfile:
    return SaveProfile(
        name='Fireball',
        dc=dc,
        ability=Ability.DEXTERITY,
        damage=FIRE_DAMAGE,
        on_success=SaveOnSuccess.HALF,
    )


def save_result(damage: int, natural_roll: int = 10) -> SaveResult:
    contributions = [
        DamageContribution(
            source=source('Fireball'), damage_type=DamageType.FIRE, amount=damage
        )
    ]
    return SaveResult(
        natural_roll=natural_roll,
        bonus=0,
        dc=15,
        damage_result=DamageResult(contributions=contributions),
    )


def test_save_bonuses_default_to_zero_and_look_up_by_ability() -> None:
    bonuses = SaveBonuses(dexterity=4, wisdom=-1)

    assert {a: bonuses.for_ability(a) for a in Ability} == {
        Ability.STRENGTH: 0,
        Ability.DEXTERITY: 4,
        Ability.CONSTITUTION: 0,
        Ability.INTELLIGENCE: 0,
        Ability.WISDOM: -1,
        Ability.CHARISMA: 0,
    }
    assert all(SaveBonuses().for_ability(a) == 0 for a in Ability)


@pytest.mark.parametrize(
    ('natural', 'bonus', 'dc', 'succeeded'),
    [
        (13, 2, 15, True),  # meets the DC
        (12, 2, 15, False),
        # Naturals aren't special: a 1 can succeed and a 20 can fail.
        (1, 14, 15, True),
        (20, -6, 15, False),
    ],
)
def test_a_save_succeeds_when_it_meets_the_dc(
    natural: int, bonus: int, dc: int, succeeded: bool
) -> None:
    assert save_succeeds(natural, bonus, dc) is succeeded
    result = SaveResult(
        natural_roll=natural, bonus=bonus, dc=dc, damage_result=DamageResult()
    )
    assert result.succeeded is succeeded
    assert result.total_damage == 0


def test_a_save_profile_needs_a_positive_dc() -> None:
    assert fireball(dc=1).dc == 1
    with pytest.raises(InvalidInputError, match='dc must be at least 1'):
        fireball(dc=0)


@pytest.mark.parametrize('natural', [0, 21])
def test_a_save_result_needs_a_d20_face(natural: int) -> None:
    with pytest.raises(InvalidInputError, match='natural_roll'):
        SaveResult(natural_roll=natural, bonus=0, dc=10, damage_result=DamageResult())


def test_a_step_makes_attack_rolls_or_forces_a_save_not_both() -> None:
    action = ActionCost(ActionType.ACTION)
    step = TurnStep(cost=action, save=fireball())

    assert step.save == fireball()
    assert not step.is_attack
    with pytest.raises(InvalidInputError, match='not both'):
        TurnStep(cost=action, attack=attack_profile(), save=fireball())
    with pytest.raises(InvalidInputError, match='attack_count above 1 needs an attack'):
        TurnStep(cost=action, save=fireball(), attack_count=2)


def test_a_turn_totals_its_saves_but_hits_are_about_attacks() -> None:
    turn = TurnResult(
        attacks=[attack_result(0, outcome=HitOutcome.MISS)],
        saves=[save_result(20), save_result(9)],
    )

    assert turn.saves == (save_result(20), save_result(9))
    assert turn.total_damage == 20 + 9
    assert not turn.had_hit
    assert not turn.had_crit
    assert TurnResult(saves=[save_result(5)]).last_attack is None
