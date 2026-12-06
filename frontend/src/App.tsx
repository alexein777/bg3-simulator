import { useEffect, useState, type ReactNode } from 'react';

import { BuildSimulator, type ExampleToOpen } from './features/build/components/BuildSimulator';
import { PRESETS } from './features/build/presets';
import { SITE, type SiteConfig } from './site/config';
import { DonatePage } from './site/pages/DonatePage';
import { NotFoundPage } from './site/pages/NotFoundPage';
import { PrivacyPage } from './site/pages/PrivacyPage';
import { WelcomePage } from './site/pages/WelcomePage';
import { navigate, useLocation } from './site/router';
import { SiteLayout } from './site/SiteLayout';

export const SIMULATOR_PATH = '/simulator';

type Page = { title: string; render: (site: SiteConfig) => ReactNode };

/** Every page but the simulator, which App keeps mounted (see below). */
const PAGES: Record<string, Page> = {
    '/': { title: "Damage per turn for Baldur's Gate 3 builds", render: () => <WelcomePage /> },
    '/donate': { title: 'Donate', render: (site) => <DonatePage site={site} /> },
    '/privacy': { title: 'Privacy', render: (site) => <PrivacyPage site={site} /> },
};
const NOT_FOUND: Page = { title: 'Page not found', render: () => <NotFoundPage /> };

export default function App({ site = SITE }: { site?: SiteConfig }) {
    const location = useLocation();
    const onSimulator = location.path === SIMULATOR_PATH;
    const page = onSimulator ? null : (PAGES[location.path] ?? NOT_FOUND);

    // Once opened, the simulator stays mounted (hidden on other pages), so its
    // results are still there after a visit to another page.
    const [simulatorOpened, setSimulatorOpened] = useState(onSimulator);
    useEffect(() => {
        if (onSimulator) {
            setSimulatorOpened(true);
        }
    }, [onSimulator]);

    // `/simulator?example=<preset id>` opens that example once; the address
    // then drops the query, so a reload keeps the player's own edits.
    const exampleId = onSimulator ? location.params.get('example') : null;
    const examplePreset = PRESETS.find((preset) => preset.id === exampleId);
    const example: ExampleToOpen | null =
        examplePreset === undefined ? null : { preset: examplePreset, key: location.key };
    useEffect(() => {
        if (exampleId !== null) {
            navigate(SIMULATOR_PATH, { replace: true });
        }
    }, [exampleId]);

    const title = onSimulator ? 'Simulator' : (page?.title ?? NOT_FOUND.title);
    useEffect(() => {
        document.title = `${title} · ${site.name}`;
    }, [title, site.name]);

    return (
        <SiteLayout site={site} path={location.path}>
            {page?.render(site)}
            {onSimulator || simulatorOpened ? (
                <div hidden={!onSimulator}>
                    <BuildSimulator example={example} />
                </div>
            ) : null}
        </SiteLayout>
    );
}
