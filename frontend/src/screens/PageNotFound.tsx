import { Link } from 'react-router';
import { EmptyState } from '../components/EmptyState';

/** An unknown address (SH4). */
export function PageNotFound() {
  return (
    <EmptyState title="Page not found" body="There's nothing at this address.">
      <Link to="/" className="link-button">
        Go to the Dashboard
      </Link>
    </EmptyState>
  );
}
