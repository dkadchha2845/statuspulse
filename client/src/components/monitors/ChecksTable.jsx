import { useState } from 'react';
import toast from 'react-hot-toast';
import { listChecks } from '../../api/monitors.js';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { Button } from '../ui/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../ui/States.jsx';
import { formatDateTime, formatResponseTime, EMPTY } from '../../utils/format.js';

const PAGE_SIZE = 10;

/**
 * Recent checks, newest first, with "Load older checks" (cursor pagination).
 * `refreshToken` changes when the parent wants a fresh list (e.g. after "Check
 * now"); older pages are then dropped because they belong to the old list.
 */
export default function ChecksTable({ monitorId, refreshToken }) {
  const listKey = `${monitorId}:${refreshToken}`;
  const firstPage = useApiQuery(
    (signal) => listChecks(monitorId, { limit: PAGE_SIZE, signal }),
    [monitorId, refreshToken],
  );
  // Older pages are remembered together with the list they were loaded for.
  const [older, setOlder] = useState({ listKey: null, items: [], cursor: null });
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  if (firstPage.isLoading) return <LoadingState label="Loading checks…" />;
  if (firstPage.error) {
    return (
      <ErrorState
        title="Could not load checks"
        error={firstPage.error}
        onRetry={firstPage.refetch}
      />
    );
  }

  const olderPages = older.listKey === listKey ? older : { items: [], cursor: undefined };
  const checks = [...firstPage.data.items, ...olderPages.items];
  const cursor = olderPages.cursor === undefined ? firstPage.data.nextCursor : olderPages.cursor;

  if (checks.length === 0) {
    return (
      <EmptyState title="No checks yet" description="The first check runs within a few seconds." />
    );
  }

  async function loadOlder() {
    setIsLoadingMore(true);
    try {
      const page = await listChecks(monitorId, { limit: PAGE_SIZE, before: cursor });
      setOlder({ listKey, items: [...olderPages.items, ...page.items], cursor: page.nextCursor });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLoadingMore(false);
    }
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th scope="col" className="px-5 py-2.5 font-medium">
                Result
              </th>
              <th scope="col" className="px-5 py-2.5 font-medium">
                Time
              </th>
              <th scope="col" className="px-5 py-2.5 font-medium">
                Status code
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-medium">
                Response time
              </th>
              <th scope="col" className="px-5 py-2.5 font-medium">
                Error
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {checks.map((check) => (
              <tr key={check.id}>
                <td className="px-5 py-2.5">
                  <span className={`font-medium ${check.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                    {check.ok ? 'OK' : 'Failed'}
                  </span>
                </td>
                <td className="px-5 py-2.5 whitespace-nowrap text-slate-600">
                  {formatDateTime(check.checkedAt)}
                </td>
                <td className="px-5 py-2.5 text-slate-700 tabular-nums">
                  {check.statusCode ?? EMPTY}
                </td>
                <td className="px-5 py-2.5 text-right text-slate-700 tabular-nums">
                  {formatResponseTime(check.responseTimeMs)}
                </td>
                <td
                  className="max-w-xs truncate px-5 py-2.5 text-slate-500"
                  title={check.error ?? ''}
                >
                  {check.error ?? ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cursor && (
        <div className="border-t border-slate-200 px-5 py-3 text-center">
          <Button variant="ghost" size="sm" onClick={loadOlder} isLoading={isLoadingMore}>
            Load older checks
          </Button>
        </div>
      )}
    </>
  );
}
