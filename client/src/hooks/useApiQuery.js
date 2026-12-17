import { useCallback, useEffect, useEffectEvent, useState } from 'react';

/**
 * Loads data from the API and keeps it fresh.
 *
 *   const { data, error, isLoading, refetch } =
 *     useApiQuery((signal) => getMonitor(id, { signal }), [id], { refreshMs: 30_000 });
 *
 * - Re-runs when anything in `deps` changes; while the new data loads, `data` is
 *   undefined and `isLoading` is true.
 * - `refetch()` and the optional auto-refresh keep showing the old data until the
 *   new data arrives (no flicker).
 * - Requests are cancelled when the component unmounts or `deps` change, so a slow
 *   old response can never overwrite a newer one.
 */
export function useApiQuery(queryFn, deps, { refreshMs } = {}) {
  const key = JSON.stringify(deps);
  const [result, setResult] = useState({ key: null, data: undefined, error: null });
  const [reloadCount, setReloadCount] = useState(0);

  // Always calls the latest queryFn without making it an effect dependency.
  const runQuery = useEffectEvent((signal) => queryFn(signal));

  useEffect(() => {
    const controller = new AbortController();
    let timer;

    const load = () => {
      runQuery(controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setResult({ key, data, error: null });
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          // Keep showing the last good data only if it is for the same request;
          // data for other deps (e.g. another filter) would be wrong here.
          setResult((prev) => ({ key, data: prev.key === key ? prev.data : undefined, error }));
        })
        .finally(() => {
          if (refreshMs && !controller.signal.aborted) timer = setTimeout(load, refreshMs);
        });
    };
    load();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, reloadCount, refreshMs]);

  const refetch = useCallback(() => setReloadCount((count) => count + 1), []);
  const isCurrent = result.key === key;

  return {
    data: isCurrent ? result.data : undefined,
    error: isCurrent ? result.error : null,
    isLoading: !isCurrent,
    refetch,
  };
}
