// The Guide (roadmap L4b): how to use the simulator, and a worked example.
// Every result it quotes comes from showcase.json (the engine's answer, which
// tests/api/test_showcase.py checks), shown with the simulator's own formatters.
import type { ReactNode } from 'react';

import { CHART_MIN_AC, CHART_STAT_LIST } from '../../features/build/acChart';
import {
    DamageBreakdown,
    Headline,
    StatGrid,
    formatPercent,
    formatTurnDamage,
} from '../../features/build/components/ResultsPanel';
import { ITERATION_PRESETS } from '../../features/build/model';
import { MAX_TARGET_AC, MIN_TARGET_AC } from '../../features/build/rules';
import { meanMargin } from '../../features/build/runs';
import { RULES_SOURCE_URL } from '../config';
import { exampleHref } from '../examples';
import { Link } from '../router';
import { GUIDE_EXAMPLE, SHOWCASE, type GuideExample } from '../showcase';

/** The sections, in order. The table of contents and the headings both use these. */
export const GUIDE_SECTIONS = {
    build: 'Set up a build',
    turn: 'Plan your turn',
    target: 'Choose the target',
    run: 'Run the simulation',
    results: 'Read the results',
    compare: 'Compare builds',
    example: 'Example: a Thief Rogue against a goblin warrior',
    limits: "What's modeled, and what isn't",
} as const;

type SectionId = keyof typeof GUIDE_SECTIONS;

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
    return (
        <section id={id} className="guide-section">
            <h2>{GUIDE_SECTIONS[id]}</h2>
            {children}
        </section>
    );
}

/** "a, b or c". */
function orList(items: readonly string[]): string {
    return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

/** What each tile under the average means, in the order the results show them. */
export const RESULT_TERMS: readonly [term: string, meaning: string][] = [
    ['Typical turn', 'The median: half of all turns deal at least this.'],
    ['Good turn', '1 turn in 10 deals at least this.'],
    ['Best turn', 'The highest single turn in the run.'],
    ['Whiffed turns', 'Turns that deal no damage at all.'],
    ['Hit chance', 'The chance that one attack roll hits. It counts attacks, not turns.'],
    ['Crit chance', 'The chance that one attack roll crits.'],
];

export function GuidePage() {
    return (
        <div className="page prose guide">
            <h1>Guide</h1>
            <p className="lead">
                How to describe a turn, read the results, and compare builds. A worked example comes at the end.
            </p>

            <nav className="guide-toc" aria-label="On this page">
                <p className="eyebrow">On this page</p>
                <ol>
                    {Object.entries(GUIDE_SECTIONS).map(([id, title]) => (
                        <li key={id}>
                            <a href={`#${id}`}>{title}</a>
                        </li>
                    ))}
                </ol>
            </nav>

            <Section id="build">
                <p>
                    Start from an example build above the editor, or from one of your saved builds. Then change
                    what you like.
                </p>
                <p>
                    <strong>Character:</strong> the level, the six ability scores, and class features: Sneak Attack
                    dice, attacks per Attack action (Extra Attack), the critical hit range, a fighting style, Fast
                    Hands and Halfling Luck. Below them, the spellcasting ability and feats.
                </p>
                <p>
                    <strong>Equipment:</strong> the weapon in each hand (or a shield in the off hand), its
                    enchantment, and any extra damage it deals on a hit, such as 1d4 fire or a flat 2 radiant. You
                    can name each extra damage, such as Flame Tongue. The simulator assumes you're proficient with
                    your weapons.
                </p>
                <p>
                    <strong>Other bonuses:</strong> what your gear and effects add to every weapon attack, or to
                    every spell: bonuses to the attack roll, and extra damage on a hit. Spells can also get a higher
                    spell save DC. Each bonus is dice (d4 to d20) plus a flat amount, such as 2d6 + 3, and can have
                    a name, such as Arcane Acuity. Each attack card lists the bonuses it gets, in small print.
                </p>
                <p>
                    <strong>Saving:</strong> name the build and press Save build. Saved builds stay in this browser.
                </p>
            </Section>

            <Section id="turn">
                <p>
                    Each card in Your turn is one attack or spell. Main-hand attacks and spells cost an action.
                    Off-hand attacks cost a bonus action. The pips at the top count them, as in the game: green for
                    actions, orange for bonus actions. With Extra Attack, one action makes more than one main-hand
                    attack.
                </p>
                <p>
                    The cards happen from top to bottom. The order matters for once-per-turn damage: Sneak Attack
                    goes on the first eligible attack that hits.
                </p>
                <p>Fill turn adds main-hand attacks, then off-hand attacks, until nothing is left to spend.</p>
                <p>
                    Each attack rolls Normal, with Advantage, or with Disadvantage. Set it on each card, or for every
                    attack at once.
                </p>
                <p>
                    <strong>Action Surge</strong> gives one more action. <strong>Blessed</strong> adds 1d4 to attack
                    rolls. The <strong>mark</strong> is Hex or Hunter's Mark, already on the target: it was cast on
                    an earlier turn, so it costs nothing in this one.
                </p>
            </Section>

            <Section id="target">
                <ul>
                    <li>
                        <strong>Armour Class</strong>, from {MIN_TARGET_AC} to {MAX_TARGET_AC}.
                    </li>
                    <li>
                        <strong>An ally is next to the target:</strong> Sneak Attack can then trigger without
                        advantage.
                    </li>
                    <li>
                        <strong>The target is already hurt:</strong> Toll the Dead then rolls d12s instead of d8s.
                    </li>
                    <li>
                        <strong>Resistant, vulnerable or immune</strong>, per damage type. Resistance halves that
                        damage, vulnerability doubles it, and immunity stops it.
                    </li>
                    <li>
                        <strong>Saving throws:</strong> the target's bonus to each, for spells that make it save.
                        They start at +0.
                    </li>
                </ul>
            </Section>

            <Section id="run">
                <p>
                    The simulator plays your turn many times with random dice. Choose the precision:{' '}
                    {orList(ITERATION_PRESETS.map((preset) => preset.label))}. More turns take longer and give a
                    smaller margin.
                </p>
                <p>
                    Under Advanced, the seed fixes the dice. The same seed and build always give the same result.
                    Leave it blank for new dice on every run.
                </p>
                <p>Each run also charts your build against Armour Classes from {CHART_MIN_AC} to {MAX_TARGET_AC}.</p>
            </Section>

            <Section id="results">
                <p>
                    The large number is the average damage per turn. The ± after it is the margin from dice luck:
                    the true average is very likely (95%) within it. More turns make it smaller.
                </p>
                <dl className="guide-terms" aria-label="Result statistics">
                    {RESULT_TERMS.map(([term, meaning]) => (
                        <div key={term}>
                            <dt>{term}</dt>
                            <dd>{meaning}</dd>
                        </div>
                    ))}
                </dl>
                <p>
                    <strong>Saving throws:</strong> when the turn makes the target save, two more numbers show.
                    Failed saves is the chance that the target fails each save; its AC doesn't change it. Damage per
                    save is what each save costs the target, after halving and resistances.
                </p>
                <p>
                    <strong>Where the damage comes from</strong> splits the average by source: weapon dice, ability
                    modifier, enchantment, Sneak Attack, spells. A resistance or vulnerability gets its own line,
                    with the damage it took away or added.
                </p>
                <p>
                    <strong>The Damage vs AC chart</strong> shows how your damage falls as the target's AC rises.
                    Your target is marked. Tap or drag across the chart to read any AC, or open Show as a table. The
                    tabs above it switch what it shows:
                </p>
                <dl className="guide-terms" aria-label="Chart statistics">
                    {CHART_STAT_LIST.map((stat) => (
                        <div key={stat.id}>
                            <dt>{stat.tab}</dt>
                            <dd>{stat.description}.</dd>
                        </div>
                    ))}
                </dl>
            </Section>

            <Section id="compare">
                <p>
                    Press <strong>Pin as A</strong> to keep a result. Change one thing, such as a feat or the
                    target's AC, and run again. The results show the difference from A, and the chart draws A as a
                    dashed line. Without A, each run is compared with the one before.
                </p>
                <p>
                    <strong>Swap with A</strong> loads A into the editor and pins your current build in its place.{' '}
                    <strong>Unpin</strong> stops the comparison.
                </p>
                <p>
                    <strong>Download report</strong> saves the run, A's run if you pinned one, the build and the
                    charts as one HTML file. Open it in any browser, or print it to save a PDF.
                </p>
            </Section>

            <Section id="example">
                <WorkedExample example={GUIDE_EXAMPLE} />
            </Section>

            <Section id="limits">
                <p>
                    <strong>Modeled:</strong>
                </p>
                <ul>
                    <li>
                        Attack rolls. A natural 1 always misses; a natural 20, or your crit range, always hits and
                        crits. Critical hits double the damage dice.
                    </li>
                    <li>Advantage, disadvantage, Bless and Halfling Luck.</li>
                    <li>Extra Attack, Action Surge, off-hand attacks and Fast Hands.</li>
                    <li>Sneak Attack, Hex and Hunter's Mark.</li>
                    <li>
                        The fighting styles, and the feats Savage Attacker, Great Weapon Master, Sharpshooter, Dual
                        Wielder and Spell Sniper. Agonising Blast.
                    </li>
                    <li>Cantrips and leveled spells, with attack rolls or saving throws.</li>
                    <li>Bonuses from gear and effects, as you enter them.</li>
                    <li>Resistance, vulnerability and immunity.</li>
                </ul>
                <p>
                    <strong>Not modeled:</strong>
                </p>
                <ul>
                    <li>More than one target. Fireball hits one.</li>
                    <li>More than one turn, so no spell slots or other resources over a fight.</li>
                    <li>Positioning, height, surfaces, or being Wet.</li>
                    <li>Reactions.</li>
                    <li>
                        Several sources of advantage and disadvantage cancelling out. Pick the roll that applies.
                    </li>
                    <li>Targets that are immune to critical hits.</li>
                    <li>Resistance to non-magical damage only. Every resistance applies to all damage.</li>
                    <li>Effects that ignore resistance.</li>
                    <li>Guiding Bolt's advantage on the next attack.</li>
                    <li>Casting Hex or Hunter's Mark during the turn.</li>
                    <li>Extra damage on spells the target saves against, such as Empowered Evocation's.</li>
                </ul>
                <p>
                    The results are estimates from simulated dice. The rules come from{' '}
                    <a href={RULES_SOURCE_URL} target="_blank" rel="noopener noreferrer">
                        bg3.wiki
                    </a>
                    .
                </p>
            </Section>
        </div>
    );
}

/** The stored run of an example build, read the way the Guide teaches. */
function WorkedExample({ example }: { example: GuideExample }) {
    const { preset, targetAc, response } = example;
    const { metrics, sample_size: sampleSize, seed } = response;
    const turns = sampleSize.toLocaleString('en-US');
    const margin = meanMargin(response);
    const sneakAttack = response.damage_by_source.find((row) => row.name === 'Sneak Attack');
    const atDefaultTarget = SHOWCASE.find((other) => other.preset.id === preset.id);

    return (
        <>
            <p>
                A level 4 Thief Rogue with two +1 daggers, against one of the goblin warriors in the Shattered
                Sanctum. They have AC {targetAc} on Balanced.
            </p>
            <p>
                <Link className="button-primary" to={exampleHref(preset.id, targetAc)}>
                    Open this example
                </Link>
            </p>

            <h3>The build</h3>
            <ul>
                <li>
                    Dexterity 18 gives +4. With the +2 proficiency bonus at level 4 and the daggers' +1, every
                    attack is <strong>+7 to hit</strong>.
                </li>
                <li>
                    The main-hand dagger deals <strong>1d4 + 5</strong>: the die, Dexterity and the enchantment.
                </li>
                <li>
                    The off-hand dagger deals <strong>1d4 + 1</strong>. Off-hand attacks add no ability modifier
                    without the Two-Weapon Fighting style.
                </li>
                <li>
                    The Attack action makes one main-hand attack. Fast Hands gives the Thief a second bonus action,
                    so two off-hand attacks follow: three attacks in all.
                </li>
                <li>
                    Sneak Attack adds <strong>2d6</strong> once per turn, on the first hit. Daggers are finesse
                    weapons, and an ally next to the target lets it trigger without advantage.
                </li>
            </ul>
            <p>
                Against AC {targetAc}, each attack hits on a <strong>6 or more</strong> on the d20: 15 sides out of
                20, or 75%.
            </p>

            <h3>The results</h3>
            <figure className="guide-results">
                <Headline response={response} />
                <p className="hint">
                    {preset.label} vs AC {targetAc} · {turns} turns · {seed === null ? 'random seed' : `seed ${seed}`}
                </p>
                <StatGrid metrics={metrics} />
                <h4 className="section-title">Where the damage comes from</h4>
                <DamageBreakdown rows={response.damage_by_source} />
            </figure>
            <ul>
                <li>
                    On average the Rogue deals {metrics.mean_damage.toFixed(2)} damage per turn
                    {margin === null ? '' : `, give or take ${margin.toFixed(2)}`}.
                </li>
                <li>
                    A typical turn deals {formatTurnDamage(metrics.median_damage)}, and 1 turn in 10 deals{' '}
                    {formatTurnDamage(metrics.p90_damage)} or more. The best of the {turns} turns dealt{' '}
                    {metrics.max_damage}.
                </li>
                <li>
                    Only {formatPercent(metrics.zero_damage_rate)} of turns deal nothing: all three attacks must
                    miss.
                </li>
                <li>
                    The hit chance is {formatPercent(metrics.hit_rate)}, close to the 75% the dice promise. The crit
                    chance is {formatPercent(metrics.crit_rate)}, close to a natural 20's 5%. The gap is dice luck.
                </li>
                {sneakAttack === undefined ? null : (
                    <li>Sneak Attack adds {sneakAttack.mean_damage.toFixed(2)} of the average on its own.</li>
                )}
                {atDefaultTarget === undefined ? null : (
                    <li>
                        Against AC {atDefaultTarget.targetAc}, the simulator's default target, the same build
                        averages {atDefaultTarget.meanDamage.toFixed(2)}.
                    </li>
                )}
            </ul>
            <p>
                Try it: open the example, pin it as A, then raise the AC or give the Rogue advantage, and run again.
            </p>
        </>
    );
}
