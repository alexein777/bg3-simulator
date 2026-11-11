from enum import Enum


class RollMode(Enum):
    NORMAL = 'normal'
    ADVANTAGE = 'advantage'
    DISADVANTAGE = 'disadvantage'


class HitOutcome(Enum):
    HIT = 'hit'
    CRIT = 'crit'
    MISS = 'miss'


class DamageType(Enum):
    UNTYPED = 'untyped'
    SLASHING = 'slashing'
    PIERCING = 'piercing'
    BLUDGEONING = 'bludgeoning'
    FIRE = 'fire'
    COLD = 'cold'
    LIGHTNING = 'lightning'
    THUNDER = 'thunder'
    POISON = 'poison'
    ACID = 'acid'
    FORCE = 'force'
    NECROTIC = 'necrotic'
    RADIANT = 'radiant'
    PSYCHIC = 'psychic'


class Ability(Enum):
    STRENGTH = 'strength'
    DEXTERITY = 'dexterity'
    CONSTITUTION = 'constitution'
    INTELLIGENCE = 'intelligence'
    WISDOM = 'wisdom'
    CHARISMA = 'charisma'
