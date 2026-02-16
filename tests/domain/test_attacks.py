import pytest

from bg3sim.domain.attacks import AttackProfile
from bg3sim.domain.dice import DicePool


def test_attack_profile_crit_min_validation() -> None:
    pool = DicePool.from_label('1d6')
    with pytest.raises(ValueError, match='crit_min must be in \\[1, 20\\]'):
        AttackProfile(
            name='Invalid Crit Min',
            attack_bonus=5,
            damage=pool,
            crit_min=0,  # Invalid crit_min
        )

    with pytest.raises(ValueError, match='crit_min must be in \\[1, 20\\]'):
        AttackProfile(
            name='Invalid Crit Min',
            attack_bonus=5,
            damage=pool,
            crit_min=21,  # Invalid crit_min
        )
