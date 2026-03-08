from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.types import HitOutcome


@dataclass(frozen=True, slots=True)
class TurnContext:
    attacks: Sequence[AttackResult]

    @property
    def last_attack(self) -> AttackResult | None:
        return self.attacks[-1] if self.attacks else None

    @property
    def had_hit(self) -> bool:
        outcomes = [a.hit_outcome for a in self.attacks]
        return any(o in (HitOutcome.HIT, HitOutcome.CRIT) for o in outcomes)

    @property
    def had_crit(self) -> bool:
        outcomes = [a.hit_outcome for a in self.attacks]
        return any(o == HitOutcome.CRIT for o in outcomes)
