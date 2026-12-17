import Spinner from './Spinner.jsx';
import { Button } from './Button.jsx';

/** The three non-happy states every data view needs: loading, error, empty. */

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"
    >
      <Spinner />
      {label}
    </div>
  );
}

export function ErrorState({ title = 'Could not load this', error, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <p className="font-medium text-slate-900">{title}</p>
      {error?.message && <p className="text-sm text-slate-500">{error.message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-2" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <p className="font-medium text-slate-900">{title}</p>
      {description && <p className="max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
