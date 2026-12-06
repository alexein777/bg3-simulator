import { useEffect, useState, type ReactNode } from 'react';

import { BuildSimulator, type ExampleToOpen } from './features/build/components/BuildSimulator';
import { SITE, type SiteConfig } from './site/config';
import { exampleFromParams } from './site/examples';
import { DonatePage } from './site/pages/DonatePage';
import { GuidePage } from './site/pages/GuidePage';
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
    '/guide': { title: 'Guide', render: () => <GuidePage /> },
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

    // An example link (site/examples.ts) opens that example once; the address
    // then drops the query, so a reload keeps the player's own edits.
    const query = onSimulator ? location.params.toString() : '';
    const link = onSimulator ? exampleFromParams(location.params) : null;
    const example: ExampleToOpen | null = link === null ? null : { ...link, key: location.key };
    useEffect(() => {
        if (query !== '') {
            navigate(SIMULATOR_PATH, { replace: true });
        }
    }, [query]);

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
