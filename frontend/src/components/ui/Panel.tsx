import type { ReactNode } from 'react';

type PanelProps = {
    title: string;
    subtitle?: string;
    /** Buttons shown on the right of the title. */
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
};

export function Panel({ title, subtitle, actions, children, className }: PanelProps) {
    return (
        <section className={className ? `panel ${className}` : 'panel'} aria-label={title}>
            <header className="panel-header">
                <div>
                    <h2>{title}</h2>
                    {subtitle ? <p className="panel-subtitle">{subtitle}</p> : null}
                </div>
                {actions ? <div className="panel-actions">{actions}</div> : null}
            </header>
            {children}
        </section>
    );
}
