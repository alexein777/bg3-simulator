from typing import Any

import pytest
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app
from bg3sim.api.dependencies import get_simulation_service
from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    AcSweepRowResult,
    TurnSimulationResult,
)
from bg3sim.application.exceptions import UseCaseExecutionError, UseCaseValidationError
from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.dice import AppliedPoolModifier, DicePool
from bg3sim.domain.exceptions import (
    InvalidInputError,
    TurnPlanValidationError,
    ValidationError,
)
from bg3sim.domain.saves import SaveBonuses, SaveOnSuccess, SaveProfile
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import Ability, DamageType, RollMode
from bg3sim.engine.dice_modifiers import RerollOnceIfIn, RollEachDieTwiceKeepHigher
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.presets import default_turn_plan

TURNS_URL = '/api/v1/simulations/turns'
SWEEP_URL = '/api/v1/simulations/sweep/ac'

METRICS = TurnSimulationMetrics(
    total_damage=18_500,
    max_damage=42,
    mean_damage=18.5,
    stddev_damage=4.2,
    median_damage=17.0,
    p90_damage=30.0,
    p95_damage=35.0,
    zero_damage_rate=0.12,
    hit_rate=0.76,
    crit_rate=0.08,
    miss_rate=0.24,
    nat1_rate=0.05,
    failed_save_rate=0.6,
    mean_damage_per_save=22.3,
)
METRICS_JSON = {
    'mean_damage': 18.5,
    'stddev_damage': 4.2,
    'median_damage': 17.0,
    'p90_damage': 30.0,
    'p95_damage': 35.0,
    'max_damage': 42,
    'total_damage': 18500,
    'zero_damage_rate': 0.12,
    'hit_rate': 0.76,
    'crit_rate': 0.08,
    'miss_rate': 0.24,
    'nat1_rate': 0.05,
    'failed_save_rate': 0.6,
    'mean_damage_per_save': 22.3,
}


class RecordingSimulationService:
    """Returns canned results and remembers the last request it received."""

    def __init__(self) -> None:
        self.turn_request: TurnSimulationRequest | None = None
        self.sweep_request: AcSweepRequest | None = None

    def simulate_turns(self, request: TurnSimulationRequest) -> TurnSimulationResult:
        self.turn_request = request
        return TurnSimulationResult(
            metrics=METRICS, sample_size=request.n_turns, seed=request.seed
        )

    def sweep_ac(self, request: AcSweepRequest) -> AcSweepResult:
        self.sweep_request = request
        return AcSweepResult(
            rows=[
                AcSweepRowResult(ac=ac, metrics=METRICS, sample_size=request.n_turns)
                for ac in sorted(request.ac_values)
            ],
            seed=request.seed,
        )


class FailingSimulationService:
    def __init__(self, error: Exception) -> None:
        self.error = error

    def simulate_turns(self, request: TurnSimulationRequest) -> TurnSimulationResult:
        raise self.error

    def sweep_ac(self, request: AcSweepRequest) -> AcSweepResult:
        raise self.error


def _client(service: object | None = None) -> TestClient:
    """A client for the app, optionally with the simulation service replaced."""
    app = create_app()
    if service is not None:
        app.dependency_overrides[get_simulation_service] = lambda: service
    return TestClient(app)


def _ui_step(
    name: str, kind: str, attack_flat: int, damage_flat: int, **damage: Any
) -> dict[str, Any]:
    """One turn step in the JSON shape the frontend form sends."""
    return {
        'name': name,
        'cost': {'kind': kind, 'amount': 1},
        'attack': {
            'name': f'{name} dagger',
            'crit_min': 20,
            'spec': {'mode': 'advantage', 'halfling_luck': True},
            'attack_bonus': {
                'components': [
                    {
                        'source': {'kind': 'attribute', 'name': 'DEX'},
                        'flat': attack_flat,
                    },
                    {
                        'source': {'kind': 'spell', 'name': 'Bless'},
                        'flat': 0,
                        'pool_label': '1d4',
                    },
                ]
            },
            'damage': {
                'components': [
                    {
                        'source': {
                            'kind': 'weapon',
                            'name': 'Dagger +1',
                            'tags': ['light'],
                        },
                        'pool_label': '1d4',
                        'flat_bonus': damage_flat,
                        'damage_type': 'piercing',
                        **damage,
                    }
                ]
            },
        },
    }


def _ui_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        'iterations': 500,
        'seed': 123,
        'target_ac': 16,
        'budget_spec': {'actions': 1, 'bonus_actions': 2},
        'plan': {
            'steps': [
                _ui_step('Main-hand', 'action', attack_flat=6, damage_flat=5),
                _ui_step('Off-hand', 'bonus_action', attack_flat=6, damage_flat=1),
            ]
        },
    }
    payload.update(overrides)
    return payload


def _expected_ui_attack(name: str, damage_flat: int) -> AttackProfile:
    return AttackProfile(
        name=f'{name} dagger',
        attack_bonus=AttackBonus(
            components=[
                AttackBonusComponent(SourceRef(SourceKind.ATTRIBUTE, 'DEX'), flat=6),
                AttackBonusComponent(
                    SourceRef(SourceKind.SPELL, 'Bless'),
                    pool=DicePool.from_label('1d4'),
                ),
            ]
        ),
        damage=DamageProfile(
            components=[
                DamageComponent(
                    source=SourceRef(SourceKind.WEAPON, 'Dagger +1', tags=['light']),
                    pool=DicePool.from_label('1d4'),
                    flat_bonus=damage_flat,
                    damage_type=DamageType.PIERCING,
                )
            ]
        ),
        spec=D20TestSpec(mode=RollMode.ADVANTAGE, halfling_luck=True),
        crit_min=20,
    )


# ---------------------------------------------------------------------------
# Transport: request mapping and response shape (service replaced)
# ---------------------------------------------------------------------------


def test_simulate_turns_returns_payload() -> None:
    response = _client(RecordingSimulationService()).post(
        TURNS_URL, json={'iterations': 1000, 'seed': 123, 'target_ac': 16}
    )

    assert response.status_code == 200
    assert response.json() == {
        'sample_size': 1000,
        'seed': 123,
        'metrics': METRICS_JSON,
        'damage_by_source': [],
    }


def test_damage_by_source_is_sorted_by_damage_then_kind_and_name() -> None:
    class BreakdownService(RecordingSimulationService):
        def simulate_turns(
            self, request: TurnSimulationRequest
        ) -> TurnSimulationResult:
            return TurnSimulationResult(
                metrics=METRICS,
                sample_size=request.n_turns,
                damage_by_source={
                    SourceRef(SourceKind.WEAPON, 'Dagger'): 2.5,
                    SourceRef(SourceKind.CLASS_FEATURE, 'Sneak Attack'): 4.0,
                    SourceRef(SourceKind.ATTRIBUTE, 'Dexterity'): 2.5,
                },
            )

    response = _client(BreakdownService()).post(TURNS_URL, json={'target_ac': 16})

    assert response.json()['damage_by_source'] == [
        {'kind': 'class_feature', 'name': 'Sneak Attack', 'mean_damage': 4.0},
        {'kind': 'attribute', 'name': 'Dexterity', 'mean_damage': 2.5},
        {'kind': 'weapon', 'name': 'Dagger', 'mean_damage': 2.5},
    ]


def test_simulate_turns_without_plan_uses_default_plan_and_budget() -> None:
    service = RecordingSimulationService()

    _client(service).post(TURNS_URL, json={'target_ac': 14})

    assert service.turn_request == TurnSimulationRequest(
        plan=default_turn_plan(),
        target_ac=14,
        n_turns=10_000,
        seed=None,
        budget_spec=TurnBudgetSpec(),
    )


def test_simulate_turns_maps_custom_plan_to_domain_objects() -> None:
    service = RecordingSimulationService()

    response = _client(service).post(TURNS_URL, json=_ui_payload())

    assert response.status_code == 200
    assert service.turn_request is not None
    assert service.turn_request.budget_spec == TurnBudgetSpec(
        actions=1, bonus_actions=2
    )
    assert service.turn_request.plan == TurnPlan(
        steps=[
            TurnStep(
                name='Main-hand',
                cost=ActionCost(ActionType.ACTION),
                attack=_expected_ui_attack('Main-hand', damage_flat=5),
            ),
            TurnStep(
                name='Off-hand',
                cost=ActionCost(ActionType.BONUS_ACTION),
                attack=_expected_ui_attack('Off-hand', damage_flat=1),
            ),
        ]
    )


SNEAK_ATTACK_JSON = {
    'source': {'kind': 'class_feature', 'name': 'Sneak Attack'},
    'pool_label': '2d6',
    'damage_type': 'piercing',
}
GWF = AppliedPoolModifier(
    source=SourceRef(SourceKind.CLASS_FEATURE, 'Great Weapon Fighting'),
    modifier=RerollOnceIfIn(values={1, 2}),
)
SAVAGE_ATTACKER = AppliedPoolModifier(
    source=SourceRef(SourceKind.FEAT, 'Savage Attacker'),
    modifier=RollEachDieTwiceKeepHigher(),
)


def _with_rider_and_modifiers(modifiers: list[str]) -> dict[str, Any]:
    payload = _ui_payload()
    attack = payload['plan']['steps'][0]['attack']
    attack['once_per_turn_damage'] = [
        {**SNEAK_ATTACK_JSON, 'dice_modifiers': modifiers}
    ]
    attack['damage']['components'][0]['dice_modifiers'] = modifiers
    return payload


@pytest.mark.parametrize(
    'modifiers',
    [
        ['great_weapon_fighting', 'savage_attacker'],
        ['savage_attacker', 'great_weapon_fighting'],
    ],
)
def test_riders_and_dice_modifiers_map_to_domain_objects_in_bg3_order(
    modifiers: list[str],
) -> None:
    service = RecordingSimulationService()

    response = _client(service).post(
        TURNS_URL, json=_with_rider_and_modifiers(modifiers)
    )

    assert response.status_code == 200
    assert service.turn_request is not None
    attack = service.turn_request.plan.steps[0].attack
    assert attack is not None
    bg3_order = (GWF, SAVAGE_ATTACKER)
    assert attack.damage.components[0].applied_modifiers == bg3_order
    assert attack.once_per_turn_damage == (
        DamageComponent(
            source=SourceRef(SourceKind.CLASS_FEATURE, 'Sneak Attack'),
            pool=DicePool.from_label('2d6'),
            damage_type=DamageType.PIERCING,
            applied_modifiers=bg3_order,
        ),
    )


def test_repeated_dice_modifier_is_rejected() -> None:
    payload = _with_rider_and_modifiers(['savage_attacker', 'savage_attacker'])

    response = _client(RecordingSimulationService()).post(TURNS_URL, json=payload)

    assert response.status_code == 422
    assert 'dice_modifiers must not repeat a modifier' in response.text


def test_unknown_dice_modifier_is_rejected() -> None:
    payload = _with_rider_and_modifiers(['elven_accuracy'])

    response = _client(RecordingSimulationService()).post(TURNS_URL, json=payload)

    assert response.status_code == 422


def test_simulate_turns_rejects_unknown_fields() -> None:
    response = _client(RecordingSimulationService()).post(
        TURNS_URL, json={'target_ac': 16, 'unexpected': True}
    )

    assert response.status_code == 422


def test_target_defenses_map_to_domain_defenses_for_runs_and_sweeps() -> None:
    service = RecordingSimulationService()
    client = _client(service)
    defenses_json = {'resistances': ['slashing'], 'vulnerabilities': ['fire']}
    sweep_payload = {**_ui_payload(), 'ac_values': [12, 16]}
    del sweep_payload['target_ac']

    assert client.post(SWEEP_URL, json=sweep_payload).status_code == 200
    assert service.sweep_request is not None
    assert service.sweep_request.defenses == DamageDefenses()

    sweep_payload['target_defenses'] = defenses_json
    turns_payload = _ui_payload(target_defenses=defenses_json)
    assert client.post(SWEEP_URL, json=sweep_payload).status_code == 200
    assert client.post(TURNS_URL, json=turns_payload).status_code == 200

    expected = DamageDefenses(
        resistances={DamageType.SLASHING}, vulnerabilities={DamageType.FIRE}
    )
    assert service.sweep_request.defenses == expected
    assert service.turn_request is not None
    assert service.turn_request.defenses == expected


@pytest.mark.parametrize(
    ('target_defenses', 'message'),
    [
        ({'immunities': ['fire', 'fire']}, 'must not repeat within a list'),
        ({'resistances': ['sonic']}, 'resistances'),
        ({'vulnerabilities': 'fire'}, 'vulnerabilities'),
        ({'resistant': ['fire']}, 'resistant'),
    ],
)
def test_malformed_target_defenses_are_rejected(
    target_defenses: dict[str, Any], message: str
) -> None:
    response = _client(RecordingSimulationService()).post(
        TURNS_URL, json=_ui_payload(target_defenses=target_defenses)
    )

    assert response.status_code == 422
    assert message in response.text


def test_untyped_damage_defenses_are_invalid_input() -> None:
    response = _client(RecordingSimulationService()).post(
        TURNS_URL, json=_ui_payload(target_defenses={'resistances': ['untyped']})
    )

    assert response.status_code == 422
    assert response.json() == {
        'error': {
            'code': 'invalid_input',
            'message': 'resistances cannot include untyped damage',
        }
    }


def test_attack_count_maps_to_the_step_and_defaults_to_one() -> None:
    service = RecordingSimulationService()
    payload = _ui_payload()
    payload['plan']['steps'][0]['attack_count'] = 3

    response = _client(service).post(TURNS_URL, json=payload)

    assert response.status_code == 200
    assert service.turn_request is not None
    assert [step.attack_count for step in service.turn_request.plan.steps] == [3, 1]


@pytest.mark.parametrize('attack_count', [0, -1, 21, 2.5, 'three', None])
def test_bad_attack_counts_are_rejected(attack_count: object) -> None:
    payload = _ui_payload()
    payload['plan']['steps'][0]['attack_count'] = attack_count

    response = _client(RecordingSimulationService()).post(TURNS_URL, json=payload)

    assert response.status_code == 422
    assert 'attack_count' in response.text


def _three_rolls_payload(*, as_one_step: bool) -> dict[str, Any]:
    step = _ui_step('Beam', 'action', attack_flat=5, damage_flat=0)
    if as_one_step:
        steps, actions = [{**step, 'attack_count': 3}], 1
    else:
        steps, actions = [step, step, step], 3
    return _ui_payload(
        iterations=2_000,
        seed=31,
        plan={'steps': steps},
        budget_spec={'actions': actions, 'bonus_actions': 0},
    )


def test_three_rolls_for_one_action_equal_three_single_attacks_end_to_end() -> None:
    client = _client()

    beams = client.post(TURNS_URL, json=_three_rolls_payload(as_one_step=True))
    singles = client.post(TURNS_URL, json=_three_rolls_payload(as_one_step=False))

    assert beams.status_code == 200, beams.text
    assert beams.json() == singles.json()


def test_sweeps_take_multi_roll_steps_too() -> None:
    client = _client()
    sweep = {**_three_rolls_payload(as_one_step=True), 'ac_values': [16]}
    del sweep['target_ac']

    row = client.post(SWEEP_URL, json=sweep).json()['rows'][0]
    single = client.post(TURNS_URL, json=_three_rolls_payload(as_one_step=False))

    assert row['metrics'] == single.json()['metrics']


def test_sweep_ac_returns_rows() -> None:
    service = RecordingSimulationService()

    response = _client(service).post(
        SWEEP_URL, json={'iterations': 1000, 'seed': 99, 'ac_values': [16, 14]}
    )

    assert response.status_code == 200
    assert response.json() == {
        'seed': 99,
        'rows': [
            {'ac': 14, 'sample_size': 1000, 'metrics': METRICS_JSON},
            {'ac': 16, 'sample_size': 1000, 'metrics': METRICS_JSON},
        ],
    }
    assert service.sweep_request is not None
    assert service.sweep_request.plan == default_turn_plan()
    assert service.sweep_request.budget_spec == TurnBudgetSpec()


def test_sweep_ac_maps_a_custom_plan_like_simulate_turns() -> None:
    service = RecordingSimulationService()
    client = _client(service)
    sweep_payload = {**_ui_payload(), 'ac_values': [12, 16]}
    del sweep_payload['target_ac']

    assert client.post(SWEEP_URL, json=sweep_payload).status_code == 200
    assert client.post(TURNS_URL, json=_ui_payload()).status_code == 200

    assert service.sweep_request is not None
    assert service.turn_request is not None
    assert service.sweep_request.plan == service.turn_request.plan
    assert service.sweep_request.budget_spec == TurnBudgetSpec(
        actions=1, bonus_actions=2
    )


@pytest.mark.parametrize(
    'ac_values',
    [[], [0], [41], list(range(1, 42))],
    ids=['empty', 'zero', 'above 40', 'more than 40 values'],
)
def test_sweep_ac_rejects_bad_ac_lists(ac_values: list[int]) -> None:
    response = _client(RecordingSimulationService()).post(
        SWEEP_URL, json={'ac_values': ac_values}
    )

    assert response.status_code == 422


@pytest.mark.parametrize(
    ('error', 'status', 'code'),
    [
        (InvalidInputError('bad input'), 422, 'invalid_input'),
        (ValidationError('bad combination'), 422, 'validation_error'),
        (TurnPlanValidationError('over budget'), 422, 'validation_error'),
        (UseCaseValidationError('bad request'), 422, 'use_case_validation_error'),
        (UseCaseExecutionError('upstream failure'), 500, 'use_case_execution_error'),
    ],
)
def test_errors_map_to_status_and_error_body(
    error: Exception, status: int, code: str
) -> None:
    client = _client(FailingSimulationService(error))

    for response in (
        client.post(TURNS_URL, json={'target_ac': 16}),
        client.post(SWEEP_URL, json={'ac_values': [16]}),
    ):
        assert response.status_code == status
        assert response.json() == {'error': {'code': code, 'message': str(error)}}


# ---------------------------------------------------------------------------
# End to end through the real service
# ---------------------------------------------------------------------------


def test_custom_plan_simulates_reproducibly_end_to_end() -> None:
    client = _client()

    first = client.post(TURNS_URL, json=_ui_payload())
    second = client.post(TURNS_URL, json=_ui_payload())

    assert first.status_code == 200
    assert first.json() == second.json()
    metrics = first.json()['metrics']
    assert first.json()['sample_size'] == 500
    assert 0.0 < metrics['hit_rate'] < 1.0
    assert metrics['mean_damage'] > 0


def test_sweep_row_equals_simulate_turns_at_that_ac_end_to_end() -> None:
    client = _client()
    sweep_payload = {**_ui_payload(), 'ac_values': [20, 12, 16]}
    del sweep_payload['target_ac']

    rows = client.post(SWEEP_URL, json=sweep_payload).json()['rows']
    single = client.post(TURNS_URL, json=_ui_payload(target_ac=16)).json()

    assert [row['ac'] for row in rows] == [12, 16, 20]
    assert rows[1]['metrics'] == single['metrics']


def test_damage_by_source_adds_up_to_the_mean_end_to_end() -> None:
    payload = _with_rider_and_modifiers(['great_weapon_fighting'])

    body = _client().post(TURNS_URL, json=payload).json()

    rows = body['damage_by_source']
    assert [(row['kind'], row['name']) for row in rows] == [
        ('weapon', 'Dagger +1'),
        ('class_feature', 'Sneak Attack'),
    ]
    assert rows[0]['mean_damage'] > rows[1]['mean_damage'] > 0
    assert sum(row['mean_damage'] for row in rows) == pytest.approx(
        body['metrics']['mean_damage']
    )


def test_flat_only_damage_component_simulates_end_to_end() -> None:
    # Regression: a damage component without dice crashed the engine (HTTP 500).
    payload = _ui_payload()
    flat_only = {'source': {'kind': 'item', 'name': 'Ring'}, 'flat_bonus': 2}
    payload['plan']['steps'][0]['attack']['damage']['components'].append(flat_only)

    response = _client().post(TURNS_URL, json=payload)

    assert response.status_code == 200


def test_plan_exceeding_budget_is_a_client_error() -> None:
    # Regression: this used to return HTTP 500.
    response = _client().post(
        TURNS_URL, json=_ui_payload(budget_spec={'actions': 1, 'bonus_actions': 0})
    )

    assert response.status_code == 422
    assert response.json() == {
        'error': {
            'code': 'use_case_validation_error',
            'message': 'TurnPlan requires 1 bonus actions but budget has 0',
        }
    }


@pytest.mark.parametrize(
    ('path', 'value'),
    [
        (('cost', 'kind'), 'reaction'),
        (('attack', 'spec', 'mode'), 'lucky'),
        (('attack', 'damage', 'components', 0, 'damage_type'), 'sonic'),
        (('attack', 'attack_bonus', 'components', 0, 'source', 'kind'), 'bogus'),
    ],
)
def test_unknown_enum_values_are_rejected(path: tuple[Any, ...], value: str) -> None:
    # Regression: unknown enum strings used to raise ValueError (HTTP 500).
    payload = _ui_payload()
    target = payload['plan']['steps'][0]
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value

    response = _client().post(TURNS_URL, json=payload)

    assert response.status_code == 422


@pytest.mark.parametrize(
    ('mutate', 'message'),
    [
        (
            lambda step: step['attack']['damage']['components'][0].update(
                pool_label='1d7'
            ),
            'Unsupported die: d7',
        ),
        (
            lambda step: step['cost'].update(kind='free'),
            'Attack actions cannot be free',
        ),
        (
            lambda step: step['attack']['damage']['components'][0].update(
                pool_label=None, flat_bonus=-1
            ),
            'DamageComponent must have either a dice pool or a positive flat bonus',
        ),
        (
            lambda step: step['attack']['damage']['components'][0].update(
                pool_label=None, flat_bonus=3, dice_modifiers=['savage_attacker']
            ),
            'Dice modifiers require a dice pool',
        ),
        (
            lambda step: step['attack'].update(
                once_per_turn_damage=[SNEAK_ATTACK_JSON, SNEAK_ATTACK_JSON]
            ),
            'once_per_turn_damage sources must be unique',
        ),
    ],
)
def test_domain_rule_violations_are_invalid_input(mutate: Any, message: str) -> None:
    payload = _ui_payload()
    mutate(payload['plan']['steps'][0])

    response = _client().post(TURNS_URL, json=payload)

    assert response.status_code == 422
    assert response.json() == {'error': {'code': 'invalid_input', 'message': message}}


# --- Saving throws (S11a) ----------------------------------------------------


def _save_step(**save: Any) -> dict[str, Any]:
    """A Fireball-like step: 8d6 fire, DC 15 DEX save, half on a success."""
    return {
        'name': 'Fireball',
        'cost': {'kind': 'action', 'amount': 1},
        'save': {
            'name': 'Fireball',
            'dc': 15,
            'ability': 'dexterity',
            'on_success': 'half',
            'damage': {
                'components': [
                    {
                        'source': {'kind': 'spell', 'name': 'Fireball'},
                        'pool_label': '8d6',
                        'damage_type': 'fire',
                    }
                ]
            },
            **save,
        },
    }


def _attack_and_save_payload(**overrides: Any) -> dict[str, Any]:
    """An off-hand attack (bonus action) and a Fireball (action)."""
    return _ui_payload(
        plan={
            'steps': [
                _ui_step('Off-hand', 'bonus_action', attack_flat=6, damage_flat=1),
                _save_step(),
            ]
        },
        **overrides,
    )


FIREBALL = SaveProfile(
    name='Fireball',
    dc=15,
    ability=Ability.DEXTERITY,
    damage=DamageProfile(
        components=[
            DamageComponent(
                source=SourceRef(SourceKind.SPELL, 'Fireball'),
                pool=DicePool.from_label('8d6'),
                damage_type=DamageType.FIRE,
            )
        ]
    ),
    on_success=SaveOnSuccess.HALF,
)


def test_save_steps_and_target_saves_map_to_domain_objects() -> None:
    service = RecordingSimulationService()
    client = _client(service)
    saves_json = {'dexterity': 3, 'wisdom': -1}
    sweep_payload = {**_attack_and_save_payload(), 'ac_values': [12, 16]}
    del sweep_payload['target_ac']

    assert client.post(TURNS_URL, json=_attack_and_save_payload()).status_code == 200
    assert service.turn_request is not None
    assert service.turn_request.save_bonuses == SaveBonuses()
    step = service.turn_request.plan.steps[1]
    assert (step.attack, step.save, step.cost) == (
        None,
        FIREBALL,
        ActionCost(ActionType.ACTION),
    )

    sweep_payload['target_saves'] = saves_json
    turns_payload = _attack_and_save_payload(target_saves=saves_json)
    assert client.post(SWEEP_URL, json=sweep_payload).status_code == 200
    assert client.post(TURNS_URL, json=turns_payload).status_code == 200

    expected = SaveBonuses(dexterity=3, wisdom=-1)
    assert service.turn_request.save_bonuses == expected
    assert service.sweep_request is not None
    assert service.sweep_request.save_bonuses == expected
    assert service.sweep_request.plan.steps[1].save == FIREBALL


def test_a_save_step_simulates_end_to_end_with_the_expected_damage() -> None:
    # 8d6 fire, DC 15 against DEX +2: the target fails on 1-12 (60%). Rolled,
    # it averages 28; a success takes away 28 - (28 - 1/2) / 2 = 14.25 (8d6
    # is odd half the time). So 28 - 0.4 * 14.25 = 22.30 per turn.
    payload = _attack_and_save_payload(
        iterations=100_000, seed=7, target_saves={'dexterity': 2}
    )

    response = _client().post(TURNS_URL, json=payload)

    assert response.status_code == 200
    rows = {
        (row['kind'], row['name']): row['mean_damage']
        for row in response.json()['damage_by_source']
    }
    fireball = rows['spell', 'Fireball']
    saved = rows['condition', 'Successful save: fire']
    assert fireball == pytest.approx(28.0, abs=0.1)
    assert saved == pytest.approx(-0.4 * 14.25, abs=0.1)
    assert fireball + saved == pytest.approx(22.30, abs=0.15)


def test_sweeps_take_save_steps_and_target_saves() -> None:
    payload = _attack_and_save_payload(iterations=300, target_saves={'dexterity': 30})
    sweep_payload = {**payload, 'ac_values': [14]}
    del sweep_payload['target_ac']
    client = _client()

    row = client.post(SWEEP_URL, json=sweep_payload).json()['rows'][0]
    turns = client.post(TURNS_URL, json={**payload, 'target_ac': 14}).json()

    assert row['metrics'] == turns['metrics']


@pytest.mark.parametrize(
    ('step', 'message'),
    [
        (
            {**_ui_step('X', 'action', 6, 1), **_save_step()},
            'exactly one of attack and save',
        ),
        ({'name': 'X', 'cost': {'kind': 'action'}}, 'exactly one of attack and save'),
        ({**_save_step(), 'attack_count': 2}, 'attack_count above 1 needs an attack'),
        (_save_step(dc=0), 'dc'),
        (_save_step(dc=51), 'dc'),
        (_save_step(ability='luck'), 'ability'),
        (_save_step(on_success='quarter'), 'on_success'),
    ],
)
def test_malformed_save_steps_are_rejected(step: dict[str, Any], message: str) -> None:
    payload = _ui_payload(plan={'steps': [_ui_step('A', 'bonus_action', 6, 1), step]})

    response = _client(RecordingSimulationService()).post(TURNS_URL, json=payload)

    assert response.status_code == 422
    assert message in response.text


@pytest.mark.parametrize(
    ('target_saves', 'message'),
    [
        ({'dexterity': 31}, 'dexterity'),
        ({'wisdom': -11}, 'wisdom'),
        ({'perception': 2}, 'perception'),
    ],
)
def test_malformed_target_saves_are_rejected(
    target_saves: dict[str, Any], message: str
) -> None:
    response = _client(RecordingSimulationService()).post(
        TURNS_URL, json=_attack_and_save_payload(target_saves=target_saves)
    )

    assert response.status_code == 422
    assert message in response.text


ATTACK_RATES = ('hit_rate', 'crit_rate', 'miss_rate', 'nat1_rate')
SAVE_STATISTICS = ('failed_save_rate', 'mean_damage_per_save')


def test_a_plan_of_only_saves_reports_save_statistics_and_no_attack_rates() -> None:
    # 8d6 fire, DC 15 against DEX +2: failed 60% of the time, 22.30 per save
    # (see test_a_save_step_simulates_end_to_end_with_the_expected_damage).
    payload = _ui_payload(
        plan={'steps': [_save_step()]},
        iterations=50_000,
        seed=11,
        target_saves={'dexterity': 2},
    )

    response = _client().post(TURNS_URL, json=payload)

    assert response.status_code == 200
    metrics = response.json()['metrics']
    assert all(metrics[rate] is None for rate in ATTACK_RATES)
    assert metrics['failed_save_rate'] == pytest.approx(0.60, abs=0.01)
    assert metrics['mean_damage_per_save'] == pytest.approx(22.30, abs=0.15)
    # One save per turn: the damage per save is the damage per turn.
    assert metrics['mean_damage_per_save'] == pytest.approx(metrics['mean_damage'])


def test_a_save_only_sweep_is_the_same_at_every_ac() -> None:
    payload = {
        **_ui_payload(plan={'steps': [_save_step()]}, iterations=2_000, seed=5),
        'ac_values': [5, 20, 35],
    }
    del payload['target_ac']

    response = _client().post(SWEEP_URL, json=payload)

    assert response.status_code == 200
    rows = response.json()['rows']
    assert rows[0]['metrics'] == rows[1]['metrics'] == rows[2]['metrics']
    assert rows[0]['metrics']['hit_rate'] is None
    assert rows[0]['metrics']['failed_save_rate'] is not None


def test_a_plan_without_saves_has_no_save_statistics() -> None:
    metrics = _client().post(TURNS_URL, json=_ui_payload()).json()['metrics']

    assert all(metrics[name] is None for name in SAVE_STATISTICS)
    assert all(metrics[rate] is not None for rate in ATTACK_RATES)


def test_a_plan_with_attacks_and_saves_reports_both() -> None:
    payload = _attack_and_save_payload(target_saves={'dexterity': 2})

    metrics = _client().post(TURNS_URL, json=payload).json()['metrics']

    assert all(metrics[name] is not None for name in (*ATTACK_RATES, *SAVE_STATISTICS))
