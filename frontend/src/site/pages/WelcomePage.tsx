import { Carousel } from '../Carousel';
import { Link } from '../router';
import { SHOWCASE_SLIDES } from '../showcase';

export function WelcomePage() {
    return (
        <div className="page welcome">
            <section className="hero">
                <p className="eyebrow">A free damage calculator for Baldur's Gate 3 builds</p>
                <h1>How hard does your build really hit?</h1>
                <p className="lead">
                    Set up your character and the attacks and spells of one turn, pick a target, and the
                    simulator rolls the dice for thousands of turns. You see your average damage per turn, how
                    often a turn deals nothing, and how both change as the target's armour class rises.
                </p>
                <div className="hero-actions">
                    <Link className="button-primary" to="/simulator">
                        Open the simulator
                    </Link>
                    <Link className="button-secondary" to="/guide">
                        Read the guide
                    </Link>
                </div>
            </section>

            <aside className="notice" aria-label="Unofficial fan project">
                <p>
                    <strong>Unofficial fan project.</strong> Not made, endorsed or supported by Larian Studios or
                    Wizards of the Coast. The rules come from the community's bg3.wiki, and the results are
                    estimates from simulated dice: not every game mechanic is modeled.
                </p>
            </aside>

            <Carousel label="Example builds" slides={SHOWCASE_SLIDES} />

            <section className="features" aria-label="What you can do">
                <article className="feature">
                    <h2>Plan a turn</h2>
                    <p>
                        Weapon attacks, cantrips, leveled spells and spells with saving throws. Actions, bonus
                        actions and Action Surge. Sneak Attack, Hex, Hunter's Mark, and feats such as Great
                        Weapon Master and Sharpshooter.
                    </p>
                </article>
                <article className="feature">
                    <h2>Read the odds</h2>
                    <p>
                        Average damage with its margin of error, the typical and best turns, how often a turn
                        whiffs, and your chances to hit and to crit.
                    </p>
                </article>
                <article className="feature">
                    <h2>Compare builds</h2>
                    <p>
                        Pin a result as A and change one thing to see the difference. Chart damage against
                        every AC from 10 to 36, and download a report to keep.
                    </p>
                </article>
            </section>

            <p className="privacy-line">
                No account and no cookies: your builds stay in this browser. <Link to="/privacy">Privacy</Link>
            </p>
        </div>
    );
}
