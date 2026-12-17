import { useApiQuery } from '../hooks/useApiQuery.js';
import { listMonitors } from '../api/monitors.js';
import { getDashboardSummary } from '../api/dashboard.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import StatCard from '../components/ui/StatCard.jsx';
import { ButtonLink } from '../components/ui/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import MonitorTable from '../components/monitors/MonitorTable.jsx';
import { formatPercent, formatResponseTime, EMPTY } from '../utils/format.js';
import { uptimeTone } from '../utils/monitor.js';

const REFRESH_MS = 30_000;

function SummaryCards({ summary }) {
  const monitors = summary?.monitors;
  const tone = uptimeTone(summary?.uptime24h);
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
      <StatCard
        label="Monitors"
        value={monitors?.total ?? EMPTY}
        hint={monitors && `${monitors.paused} paused · ${monitors.pending} pending`}
      />
      <StatCard label="Up" value={monitors?.up ?? EMPTY} tone="good" />
      <StatCard
        label="Down"
        value={monitors?.down ?? EMPTY}
        tone={monitors?.down ? 'bad' : 'default'}
      />
      <StatCard
        label="Uptime 24h"
        value={formatPercent(summary?.uptime24h)}
        tone={tone === 'warn' ? 'default' : tone}
        hint={summary && `Avg response ${formatResponseTime(summary.avgResponseMs24h)}`}
      />
      <StatCard
        label="Open incidents"
        value={summary?.openIncidents ?? EMPTY}
        tone={summary?.openIncidents ? 'bad' : 'default'}
      />
    </div>
  );
}

export default function DashboardPage() {
  const monitors = useApiQuery((signal) => listMonitors({ signal }), [], {
    refreshMs: REFRESH_MS,
  });
  const summary = useApiQuery((signal) => getDashboardSummary({ signal }), [], {
    refreshMs: REFRESH_MS,
  });

  const addButton = <ButtonLink to="/monitors/new">Add monitor</ButtonLink>;

  let content;
  if (monitors.isLoading) {
    content = <LoadingState label="Loading monitors…" />;
  } else if (monitors.error && !monitors.data) {
    content = (
      <ErrorState
        title="Could not load your monitors"
        error={monitors.error}
        onRetry={monitors.refetch}
      />
    );
  } else if (monitors.data.length === 0) {
    content = (
      <EmptyState
        title="No monitors yet"
        description="Add a website or API endpoint and StatusPulse will check it on a schedule, track its uptime and record any outages."
        action={addButton}
      />
    );
  } else {
    content = <MonitorTable monitors={monitors.data} />;
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Live status of your monitors. Refreshes every 30 seconds."
        actions={addButton}
      />
      <SummaryCards summary={summary.data} />
      <Card title="Monitors">{content}</Card>
    </>
  );
}
