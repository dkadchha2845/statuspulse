import { useState } from 'react';
import { useSearchParams } from 'react-router';
import toast from 'react-hot-toast';
import { listIncidents } from '../api/incidents.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import SegmentedControl from '../components/ui/SegmentedControl.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import IncidentList from '../components/incidents/IncidentList.jsx';

const PAGE_SIZE = 20;
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Ongoing' },
  { value: 'resolved', label: 'Resolved' },
];
const EMPTY_TEXT = {
  all: 'No incidents yet. When a monitor goes down, the outage is recorded here.',
  open: 'Nothing is down right now.',
  resolved: 'No resolved incidents yet.',
};

export default function IncidentsPage() {
  // The filter lives in the URL (?status=open) so it survives a reload and can be shared.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('status');
  const status = FILTERS.some((f) => f.value === requested) ? requested : 'all';

  const firstPage = useApiQuery(
    (signal) => listIncidents({ status, limit: PAGE_SIZE, signal }),
    [status],
    {
      refreshMs: 60_000,
    },
  );
  // Older pages, remembered with the filter they were loaded for.
  const [older, setOlder] = useState({ status: null, items: [], cursor: undefined });
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const olderPages = older.status === status ? older : { items: [], cursor: undefined };
  const incidents = firstPage.data ? [...firstPage.data.items, ...olderPages.items] : [];
  const cursor = olderPages.cursor === undefined ? firstPage.data?.nextCursor : olderPages.cursor;

  function changeFilter(value) {
    setSearchParams(value === 'all' ? {} : { status: value });
  }

  async function loadOlder() {
    setIsLoadingMore(true);
    try {
      const page = await listIncidents({ status, limit: PAGE_SIZE, before: cursor });
      setOlder({ status, items: [...olderPages.items, ...page.items], cursor: page.nextCursor });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLoadingMore(false);
    }
  }

  let content;
  if (firstPage.isLoading) content = <LoadingState label="Loading incidents…" />;
  else if (firstPage.error && !firstPage.data) {
    content = (
      <ErrorState
        title="Could not load incidents"
        error={firstPage.error}
        onRetry={firstPage.refetch}
      />
    );
  } else if (incidents.length === 0) {
    content = <EmptyState title="No incidents" description={EMPTY_TEXT[status]} />;
  } else {
    content = (
      <>
        <IncidentList incidents={incidents} showMonitor />
        {cursor && (
          <div className="border-t border-slate-200 px-5 py-3 text-center">
            <Button variant="ghost" size="sm" onClick={loadOlder} isLoading={isLoadingMore}>
              Load older incidents
            </Button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Incidents"
        description="An incident starts when a monitor is confirmed down and ends when it recovers."
      />
      <Card
        title="Outage history"
        actions={
          <SegmentedControl
            label="Filter incidents"
            options={FILTERS}
            value={status}
            onChange={changeFilter}
          />
        }
      >
        {content}
      </Card>
    </>
  );
}
