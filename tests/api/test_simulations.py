from types import SimpleNamespace

from fastapi.testclient import TestClient

from bg3sim.api.app import create_app
from bg3sim.api.dependencies import get_default_turn_plan, get_simulation_service
from bg3sim.application.exceptions import UseCaseExecutionError, UseCaseValidationError
from bg3sim.domain.attacks import AttackBonus, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import ActionCost, ActionType, TurnPlan, TurnStep
from bg3sim.domain.types import DamageType, RollMode


def _build_plan() -> TurnPlan:
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Rapier')
    damage_profile = DamageProfile(
        components=[
            DamageComponent(
                source=source,
                pool=DicePool.from_label('1d8'),
                flat_bonus=4,
                damage_type=DamageType.PIERCING,
            )
        ]
    )
    attack_bonus = AttackBonus.flat(
        8,
        source=SourceRef(kind=SourceKind.OTHER, name='Dex + Proficiency'),
    )
    profile = AttackProfile(
        name='rapier_attack',
        attack_bonus=attack_bonus,
        damage=damage_profile,
        spec=D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False),
        crit_min=20,
    )
    return TurnPlan(
        steps=(TurnStep(cost=ActionCost(ActionType.ACTION), attack=profile),)
    )


class DummySimulationService:
    def simulate_turns(self, request: object) -> object:
        req = request
        return SimpleNamespace(
            sample_size=req.n_turns,
            seed=req.seed,
            metrics=SimpleNamespace(
                mean_damage=18.5,
                stddev_damage=4.2,
                median_damage=17.0,
                p90_damage=30.0,
                p95_damage=35.0,
                max_damage=42,
                total_damage=18_500,
                zero_damage_rate=0.12,
                hit_rate=0.76,
                crit_rate=0.08,
                miss_rate=0.24,
                nat1_rate=0.05,
            ),
        )

    def sweep_ac(self, request: object) -> object:
        req = request
        row_14 = SimpleNamespace(
            ac=14,
            sample_size=req.n_turns,
            metrics=SimpleNamespace(
                mean_damage=22.0,
                stddev_damage=3.8,
                median_damage=21.0,
                p90_damage=34.0,
                p95_damage=37.0,
                max_damage=44,
                total_damage=22_000,
                zero_damage_rate=0.08,
                hit_rate=0.82,
                crit_rate=0.09,
                miss_rate=0.18,
                nat1_rate=0.05,
            ),
        )
        row_16 = SimpleNamespace(
            ac=16,
            sample_size=req.n_turns,
            metrics=SimpleNamespace(
                mean_damage=18.5,
                stddev_damage=4.2,
                median_damage=17.0,
                p90_damage=30.0,
                p95_damage=35.0,
                max_damage=42,
                total_damage=18_500,
                zero_damage_rate=0.12,
                hit_rate=0.76,
                crit_rate=0.08,
                miss_rate=0.24,
                nat1_rate=0.05,
            ),
        )

        return SimpleNamespace(rows=[row_14, row_16], seed=req.seed)


class FailingSimulationService:
    def simulate_turns(self, request: object) -> object:
        _ = request
        raise UseCaseValidationError('Invalid turn plan for selected scenario')

    def sweep_ac(self, request: object) -> object:
        _ = request
        raise UseCaseValidationError('Invalid AC sweep inputs')


class ExecutionFailingSimulationService:
    def simulate_turns(self, request: object) -> object:
        _ = request
        raise UseCaseExecutionError('Failed to simulate turns: upstream failure')

    def sweep_ac(self, request: object) -> object:
        _ = request
        raise UseCaseExecutionError('Failed to sweep AC: upstream failure')


def test_simulate_turns_returns_payload() -> None:
    app = create_app()
    app.dependency_overrides[get_simulation_service] = lambda: DummySimulationService()
    app.dependency_overrides[get_default_turn_plan] = _build_plan

    client = TestClient(app)
    response = client.post(
        '/api/v1/simulations/turns',
        json={'iterations': 1000, 'seed': 123, 'target_ac': 16},
    )

    assert response.status_code == 200
    assert response.json() == {
        'sample_size': 1000,
        'seed': 123,
        'metrics': {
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
        },
    }


def test_simulate_turns_rejects_unknown_fields() -> None:
    app = create_app()
    app.dependency_overrides[get_simulation_service] = lambda: DummySimulationService()
    app.dependency_overrides[get_default_turn_plan] = _build_plan

    client = TestClient(app)
    response = client.post(
        '/api/v1/simulations/turns',
        json={
            'iterations': 1000,
            'seed': 123,
            'target_ac': 16,
            'unexpected': True,
        },
    )

    assert response.status_code == 422


def test_simulate_turns_maps_use_case_validation_error_to_422() -> None:
    app = create_app()
    app.dependency_overrides[get_simulation_service] = (
        lambda: FailingSimulationService()
    )
    app.dependency_overrides[get_default_turn_plan] = _build_plan

    client = TestClient(app)
    response = client.post(
        '/api/v1/simulations/turns',
        json={'iterations': 1000, 'seed': 123, 'target_ac': 16},
    )

    assert response.status_code == 422
    assert response.json() == {
        'error': {
            'code': 'use_case_validation_error',
            'message': 'Invalid turn plan for selected scenario',
        }
    }


def test_simulate_turns_maps_use_case_execution_error_to_500() -> None:
    app = create_app()
    app.dependency_overrides[get_simulation_service] = (
        lambda: ExecutionFailingSimulationService()
    )
    app.dependency_overrides[get_default_turn_plan] = _build_plan

    client = TestClient(app)
    response = client.post(
        '/api/v1/simulations/turns',
        json={'iterations': 1000, 'seed': 123, 'target_ac': 16},
    )

    assert response.status_code == 500
    assert response.json() == {
        'error': {
            'code': 'use_case_execution_error',
            'message': 'Failed to simulate turns: upstream failure',
        }
    }


def test_sweep_ac_returns_rows() -> None:
    app = create_app()
    app.dependency_overrides[get_simulation_service] = lambda: DummySimulationService()
    app.dependency_overrides[get_default_turn_plan] = _build_plan

    client = TestClient(app)
    response = client.post(
        '/api/v1/simulations/sweep/ac',
        json={'iterations': 1000, 'seed': 99, 'ac_values': [14, 16]},
    )

    assert response.status_code == 200
    assert response.json() == {
        'seed': 99,
        'rows': [
            {
                'ac': 14,
                'sample_size': 1000,
                'metrics': {
                    'mean_damage': 22.0,
                    'stddev_damage': 3.8,
                    'median_damage': 21.0,
                    'p90_damage': 34.0,
                    'p95_damage': 37.0,
                    'max_damage': 44,
                    'total_damage': 22000,
                    'zero_damage_rate': 0.08,
                    'hit_rate': 0.82,
                    'crit_rate': 0.09,
                    'miss_rate': 0.18,
                    'nat1_rate': 0.05,
                },
            },
            {
                'ac': 16,
                'sample_size': 1000,
                'metrics': {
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
                },
            },
        ],
    }


def test_sweep_ac_rejects_empty_list() -> None:
    app = create_app()
    app.dependency_overrides[get_simulation_service] = lambda: DummySimulationService()
    app.dependency_overrides[get_default_turn_plan] = _build_plan

    client = TestClient(app)
    response = client.post(
        '/api/v1/simulations/sweep/ac',
        json={'iterations': 1000, 'seed': 99, 'ac_values': []},
    )

    assert response.status_code == 422
