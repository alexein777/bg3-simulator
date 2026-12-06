import { Link } from '../router';

export function NotFoundPage() {
    return (
        <div className="page prose">
            <h1>Page not found</h1>
            <p>There's no page at this address. It may have moved, or the link may be mistyped.</p>
            <p>
                <Link to="/">Go to the home page</Link> or <Link to="/simulator">open the simulator</Link>.
            </p>
        </div>
    );
}
