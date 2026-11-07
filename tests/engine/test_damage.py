from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import AppliedPoolModifier, DicePool
from bg3sim.domain.sources import SourceKind
from bg3sim.domain.types import DamageType, HitOutcome
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.dice_modifiers import RerollOnceIfIn
from tests.support import ScriptedRandom, sneak_attack, source

FIRE_BOLT = source('Fire Bolt', SourceKind.SPELL)
FROST = source('Ray of Frost', SourceKind.SPELL)
RING = source('Ring of Flat Damage', SourceKind.ITEM)

TWO_COMPONENTS = DamageProfile(
    components=[
        DamageComponent(
            source=FIRE_BOLT,
            pool=DicePool.from_label('2d6'),
            flat_bonus=3,
            damage_type=DamageType.FIRE,
        ),
        DamageComponent(
            source=FROST, pool=DicePool.from_label('1d8'), damage_type=DamageType.COLD
        ),
    ]
)


def test_miss_deals_no_damage_and_rolls_no_dice() -> None:
    res = roll_damage(ScriptedRandom([]), TWO_COMPONENTS, HitOutcome.MISS)

    assert res.total == 0
    assert res.contributions == ()


def test_hit_rolls_each_component_once_and_adds_flat_bonus() -> None:
    rng = ScriptedRandom([4, 5, 7])

    res = roll_damage(rng, TWO_COMPONENTS, HitOutcome.HIT)

    assert [(c.source, c.damage_type, c.amount) for c in res.contributions] == [
        (FIRE_BOLT, DamageType.FIRE, 4 + 5 + 3),
        (FROST, DamageType.COLD, 7),
    ]
    assert res.total == 19
    assert rng.remaining == 0


def test_crit_doubles_dice_but_adds_flat_bonus_once() -> None:
    rng = ScriptedRandom([4, 5, 1, 2, 7, 8])

    res = roll_damage(rng, TWO_COMPONENTS, HitOutcome.CRIT)

    assert [c.amount for c in res.contributions] == [4 + 5 + 1 + 2 + 3, 7 + 8]
    assert rng.remaining == 0


def test_flat_only_component_deals_flat_damage_on_hit_and_crit() -> None:
    # Regression: a component without dice used to crash with AttributeError.
    profile = DamageProfile(
        components=[
            DamageComponent(source=RING, flat_bonus=3, damage_type=DamageType.FORCE)
        ]
    )

    hit = roll_damage(ScriptedRandom([]), profile, HitOutcome.HIT)
    crit = roll_damage(ScriptedRandom([]), profile, HitOutcome.CRIT)

    assert hit.total == 3
    assert crit.total == 3  # BG3: flat damage gets no extra on a crit


def test_dice_modifiers_apply_to_every_crit_roll() -> None:
    gwf = AppliedPoolModifier(
        source=source('Great Weapon Fighting', SourceKind.CLASS_FEATURE),
        modifier=RerollOnceIfIn(values={1, 2}),
    )
    profile = DamageProfile(
        components=[
            DamageComponent(
                source=source('Greataxe', SourceKind.WEAPON),
                pool=DicePool.from_label('1d12'),
                flat_bonus=4,
                applied_modifiers=[gwf],
            )
        ]
    )
    # First roll 1 -> rerolled to 9; second (crit) roll 2 -> rerolled to 1 (kept).
    rng = ScriptedRandom([1, 9, 2, 1])

    res = roll_damage(rng, profile, HitOutcome.CRIT)

    assert res.total == 9 + 1 + 4
    assert rng.remaining == 0


def test_riders_roll_after_the_profile_components() -> None:
    rng = ScriptedRandom([4, 5, 7, 6, 1])  # 2d6 fire, 1d8 cold, then 2d6 rider

    res = roll_damage(rng, TWO_COMPONENTS, HitOutcome.HIT, riders=[sneak_attack()])

    assert [c.amount for c in res.contributions] == [4 + 5 + 3, 7, 6 + 1]
    assert res.contributions[-1].source == sneak_attack().source
    assert rng.remaining == 0


def test_crit_doubles_rider_dice() -> None:
    profile = DamageProfile(components=[DamageComponent(source=RING, flat_bonus=2)])
    rng = ScriptedRandom([1, 2, 3, 4])

    res = roll_damage(rng, profile, HitOutcome.CRIT, riders=[sneak_attack()])

    assert [c.amount for c in res.contributions] == [2, 1 + 2 + 3 + 4]
    assert rng.remaining == 0


def test_miss_rolls_no_rider_dice() -> None:
    res = roll_damage(
        ScriptedRandom([]), TWO_COMPONENTS, HitOutcome.MISS, riders=[sneak_attack()]
    )

    assert res.total == 0
