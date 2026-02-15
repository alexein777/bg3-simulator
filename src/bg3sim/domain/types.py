from enum import Enum


class RollMode(Enum):
    NORMAL = 'normal'
    ADVANTAGE = 'advantage'
    DISADVANTAGE = 'disadvantage'


class HitOutcome(Enum):
    HIT = 'hit'
    CRIT = 'crit'
    MISS = 'miss'