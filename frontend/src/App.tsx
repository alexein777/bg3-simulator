import { HealthPanel } from './features/simulations/components/HealthPanel';
import { TurnSimulationForm } from './features/simulations/components/TurnSimulationForm';

export default function App() {
    return (
        <main className="page-shell">
            <section className="hero-panel">
                <p className="eyebrow">BG3 SIMULATOR</p>
                <h1>Combat Sandbox</h1>
                <p className="subtitle">
                    Fast checks for turn damage and stability while your simulation engine stays in Python.
                </p>
            </section>

            <section className="content-grid">
                <HealthPanel />
                <TurnSimulationForm />
            </section>
        </main>
    );
}
