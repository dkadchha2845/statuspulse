import { useNavigate, useParams } from 'react-router';
import toast from 'react-hot-toast';
import { createMonitor, getMonitor, updateMonitor } from '../api/monitors.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import { ErrorState, LoadingState } from '../components/ui/States.jsx';
import MonitorForm from '../components/monitors/MonitorForm.jsx';
import { EMPTY_MONITOR_FORM, toFormValues } from '../utils/monitor.js';

export function NewMonitorPage() {
  const navigate = useNavigate();

  async function handleCreate(payload) {
    const monitor = await createMonitor(payload);
    toast.success(`"${monitor.name}" added. Its first check runs within a few seconds.`);
    navigate(`/monitors/${monitor.id}`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Add monitor" description="Tell StatusPulse what to check and how often." />
      <Card>
        <MonitorForm
          initialValues={EMPTY_MONITOR_FORM}
          submitLabel="Add monitor"
          cancelTo="/"
          onSubmit={handleCreate}
        />
      </Card>
    </div>
  );
}

export function EditMonitorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const monitor = useApiQuery((signal) => getMonitor(id, { signal }), [id]);

  async function handleUpdate(payload) {
    await updateMonitor(id, payload);
    toast.success('Monitor updated');
    navigate(`/monitors/${id}`);
  }

  let content;
  if (monitor.isLoading) content = <LoadingState />;
  else if (monitor.error) {
    content = (
      <ErrorState
        title="Could not load this monitor"
        error={monitor.error}
        onRetry={monitor.refetch}
      />
    );
  } else {
    content = (
      <MonitorForm
        initialValues={toFormValues(monitor.data)}
        submitLabel="Save changes"
        cancelTo={`/monitors/${id}`}
        onSubmit={handleUpdate}
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Edit monitor"
        description="Changing the URL, method, timeout or expected status restarts its status from Pending."
      />
      <Card>{content}</Card>
    </div>
  );
}
