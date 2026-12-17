import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import toast from 'react-hot-toast';
import {
  checkMonitorNow,
  deleteMonitor,
  getMonitor,
  getMonitorStats,
  pauseMonitor,
  resumeMonitor,
} from '../api/monitors.js';
import { listIncidents } from '../api/incidents.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import StatCard from '../components/ui/StatCard.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import SegmentedControl from '../components/ui/SegmentedControl.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { Button, ButtonLink } from '../components/ui/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import ResponseTimeChart from '../components/monitors/ResponseTimeChart.jsx';
import UptimeBars from '../components/monitors/UptimeBars.jsx';
import ChecksTable from '../components/monitors/ChecksTable.jsx';
import IncidentList from '../components/incidents/IncidentList.jsx';
import { formatPercent, formatRelativeTime, formatResponseTime } from '../utils/format.js';
import { formatInterval, getDisplayStatus, uptimeTone } from '../utils/monitor.js';
import { buildTimeline } from '../utils/stats.js';

const RANGE_OPTIONS = [
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

function MonitorMeta({ monitor }) {
  const expects = monitor.expectedStatus ? `HTTP ${monitor.expectedStatus}` : 'any 2xx/3xx';
  return (
    <div className="mt-2 space-y-1 text-sm text-slate-500">
      <p>
        <a
          href={monitor.url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-teal-700 hover:underline"
        >
          {monitor.url}
        </a>
      </p>
      <p>
        {monitor.method} · {formatInterval(monitor.intervalMinutes)} · Timeout{' '}
        {monitor.timeoutMs / 1000}s · Expects {expects}
      </p>
      <p>
        Last checked {formatRelativeTime(monitor.lastCheckedAt)}
        {monitor.isActive && ` · Next check ${formatRelativeTime(monitor.nextCheckAt)}`}
      </p>
      {monitor.isActive && monitor.status === 'down' && monitor.lastError && (
        <p className="font-medium text-red-700">Last error: {monitor.lastError}</p>
      )}
    </div>
  );
}

function StatsSection({ stats }) {
  if (stats.isLoading) return <LoadingState label="Loading statistics…" />;
  if (stats.error) {
    return (
      <ErrorState title="Could not load statistics" error={stats.error} onRetry={stats.refetch} />
    );
  }

  const data = stats.data;
  const tone = uptimeTone(data.uptime);
  const timeline = buildTimeline(data.series, data);

  return (
    <div className="space-y-6 p-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Uptime"
          value={formatPercent(data.uptime)}
          tone={tone === 'warn' ? 'default' : tone}
        />
        <StatCard
          label="Avg response"
          value={formatResponseTime(data.avgResponseMs)}
          hint="Successful checks only"
        />
        <StatCard label="Checks" value={data.totalChecks} />
        <StatCard
          label="Failed checks"
          value={data.failedChecks}
          tone={data.failedChecks ? 'bad' : 'default'}
        />
      </div>
      {data.series.length === 0 ? (
        <EmptyState title="No checks in this period yet" />
      ) : (
        <>
          <ResponseTimeChart
            series={data.series}
            range={data.range}
            domain={[timeline.windowStart, timeline.windowEnd]}
          />
          <UptimeBars slots={timeline.slots} />
        </>
      )}
    </div>
  );
}

export default function MonitorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState('24h');
  const [checksRefreshToken, setChecksRefreshToken] = useState(0);
  const [busyAction, setBusyAction] = useState(null); // 'check' | 'pause' | 'resume' | 'delete'
  const [confirmDelete, setConfirmDelete] = useState(false);

  const monitor = useApiQuery((signal) => getMonitor(id, { signal }), [id], { refreshMs: 30_000 });
  const stats = useApiQuery((signal) => getMonitorStats(id, range, { signal }), [id, range], {
    refreshMs: 60_000,
  });
  const incidents = useApiQuery(
    (signal) => listIncidents({ monitorId: id, limit: 5, signal }),
    [id],
    { refreshMs: 60_000 },
  );

  function refreshAll() {
    monitor.refetch();
    stats.refetch();
    incidents.refetch();
    setChecksRefreshToken((token) => token + 1);
  }

  // Runs an action with a busy flag and shows any error as a toast.
  async function runAction(name, action) {
    setBusyAction(name);
    try {
      await action();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction(null);
    }
  }

  const handleCheckNow = () =>
    runAction('check', async () => {
      const { check } = await checkMonitorNow(id);
      if (check.ok) {
        toast.success(
          `Up · HTTP ${check.statusCode} in ${formatResponseTime(check.responseTimeMs)}`,
        );
      } else {
        toast.error(`Check failed: ${check.error}`);
      }
      refreshAll();
    });

  const handlePauseResume = () => {
    const pausing = monitor.data.isActive;
    return runAction(pausing ? 'pause' : 'resume', async () => {
      await (pausing ? pauseMonitor(id) : resumeMonitor(id));
      toast.success(pausing ? 'Monitor paused' : 'Monitor resumed. Checking it shortly.');
      refreshAll();
    });
  };

  const handleDelete = () =>
    runAction('delete', async () => {
      await deleteMonitor(id);
      toast.success(`"${monitor.data.name}" deleted`);
      navigate('/', { replace: true });
    });

  if (monitor.isLoading) return <LoadingState label="Loading monitor…" />;
  if (monitor.error && !monitor.data) {
    const notFound = monitor.error.status === 404 || monitor.error.code === 'INVALID_ID';
    return (
      <Card>
        <ErrorState
          title={notFound ? 'Monitor not found' : 'Could not load this monitor'}
          error={notFound ? { message: 'It may have been deleted.' } : monitor.error}
          onRetry={notFound ? undefined : monitor.refetch}
        />
        <p className="pb-8 text-center">
          <Link to="/" className="text-sm font-medium text-teal-700 hover:underline">
            Back to dashboard
          </Link>
        </p>
      </Card>
    );
  }

  const data = monitor.data;
  const isBusy = busyAction !== null;

  return (
    <>
      <Link to="/" className="mb-4 inline-block text-sm text-slate-500 hover:text-slate-900">
        ← All monitors
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {data.name} <StatusBadge status={getDisplayStatus(data)} />
          </span>
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={handleCheckNow}
              isLoading={busyAction === 'check'}
              disabled={isBusy || !data.isActive}
              title={data.isActive ? undefined : 'Resume the monitor to run checks'}
            >
              Check now
            </Button>
            <Button
              variant="secondary"
              onClick={handlePauseResume}
              isLoading={busyAction === 'pause' || busyAction === 'resume'}
              disabled={isBusy}
            >
              {data.isActive ? 'Pause' : 'Resume'}
            </Button>
            <ButtonLink variant="secondary" to={`/monitors/${id}/edit`}>
              Edit
            </ButtonLink>
            <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={isBusy}>
              Delete
            </Button>
          </>
        }
      >
        <MonitorMeta monitor={data} />
      </PageHeader>

      <div className="space-y-6">
        <Card
          title="Performance"
          actions={
            <SegmentedControl
              label="Time range"
              options={RANGE_OPTIONS}
              value={range}
              onChange={setRange}
            />
          }
        >
          <StatsSection stats={stats} />
        </Card>

        <Card
          title="Recent incidents"
          actions={
            <Link to="/incidents" className="text-sm font-medium text-teal-700 hover:underline">
              View all
            </Link>
          }
        >
          {incidents.isLoading && <LoadingState label="Loading incidents…" />}
          {incidents.error && !incidents.data && (
            <ErrorState
              title="Could not load incidents"
              error={incidents.error}
              onRetry={incidents.refetch}
            />
          )}
          {incidents.data?.items.length === 0 && (
            <EmptyState title="No incidents" description="This monitor has not had an outage." />
          )}
          {incidents.data?.items.length > 0 && <IncidentList incidents={incidents.data.items} />}
        </Card>

        <Card
          title="Check history"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setChecksRefreshToken((t) => t + 1)}>
              Refresh
            </Button>
          }
        >
          <ChecksTable monitorId={id} refreshToken={checksRefreshToken} />
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${data.name}"?`}
        message="This permanently deletes the monitor with all its checks and incidents. This cannot be undone."
        confirmLabel="Delete monitor"
        isLoading={busyAction === 'delete'}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
