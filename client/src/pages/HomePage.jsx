import { useEffect, useState } from 'react';
import { getHealth } from '../api/health.js';

/**
 * Temporary start page for the project skeleton: shows whether the frontend can
 * reach the API and the API can reach MongoDB. Replaced by the dashboard later.
 */
export default function HomePage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getHealth({ signal: controller.signal })
      .then(setHealth)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err);
      });
    // Cancel the request if the component unmounts before it finishes.
    return () => controller.abort();
  }, []);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <h1 className="text-xl font-semibold">System status</h1>
      <p className="mt-1 text-sm text-slate-500">
        Checks the React → Express → MongoDB connection.
      </p>

      <div className="mt-4 text-sm">
        {!health && !error && <p>Checking…</p>}
        {error && (
          <p role="alert" className="text-red-700">
            API unreachable: {error.message}
          </p>
        )}
        {health && (
          <ul className="space-y-1">
            <li>
              API: <strong className="text-teal-700">{health.status}</strong>
            </li>
            <li>
              Database: <strong className="text-teal-700">{health.db}</strong>
            </li>
          </ul>
        )}
      </div>
    </section>
  );
}
