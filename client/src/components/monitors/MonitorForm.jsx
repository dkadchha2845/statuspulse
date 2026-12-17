import { useState } from 'react';
import { SelectField, TextField } from '../ui/FormField.jsx';
import { Button, ButtonLink } from '../ui/Button.jsx';
import Alert from '../ui/Alert.jsx';
import {
  HTTP_METHODS,
  INTERVAL_OPTIONS,
  formatInterval,
  mapServerFieldErrors,
  toMonitorPayload,
  validateMonitorForm,
} from '../../utils/monitor.js';

const methodOptions = HTTP_METHODS.map((method) => ({ value: method, label: method }));
const intervalOptions = INTERVAL_OPTIONS.map((minutes) => ({
  value: String(minutes),
  label: formatInterval(minutes),
}));

/**
 * Create/edit form for a monitor. Validates in the browser first (same rules as
 * the server), then calls `onSubmit(payload)`. If the server still rejects a
 * field, its message is shown next to that field.
 */
export default function MonitorForm({ initialValues, submitLabel, cancelTo, onSubmit }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const update = (field) => (event) => {
    setValues({ ...values, [field]: event.target.value });
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    const clientErrors = validateMonitorForm(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await onSubmit(toMonitorPayload(values));
    } catch (err) {
      const fieldErrors = mapServerFieldErrors(err.details);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) setFormError(err.message);
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 p-5">
      <Alert>{formError}</Alert>

      <TextField
        label="Name"
        placeholder="My portfolio"
        maxLength={60}
        value={values.name}
        onChange={update('name')}
        error={errors.name}
      />
      <TextField
        label="URL"
        type="url"
        placeholder="https://example.com/health"
        inputMode="url"
        value={values.url}
        onChange={update('url')}
        error={errors.url}
        hint="The page or API endpoint to check. Must start with http:// or https://"
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Method"
          options={methodOptions}
          value={values.method}
          onChange={update('method')}
          error={errors.method}
          hint="HEAD is lighter: it skips downloading the page"
        />
        <SelectField
          label="Check interval"
          options={intervalOptions}
          value={values.intervalMinutes}
          onChange={update('intervalMinutes')}
          error={errors.intervalMinutes}
        />
        <TextField
          label="Timeout (seconds)"
          type="number"
          min={1}
          max={30}
          value={values.timeoutSeconds}
          onChange={update('timeoutSeconds')}
          error={errors.timeoutSeconds}
          hint="Slower responses count as down (1–30)"
        />
        <TextField
          label="Expected status code (optional)"
          type="number"
          min={100}
          max={599}
          placeholder="Any 2xx or 3xx"
          value={values.expectedStatus}
          onChange={update('expectedStatus')}
          error={errors.expectedStatus}
          hint="Leave empty to accept any 2xx or 3xx response"
        />
      </div>

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
        <ButtonLink to={cancelTo} variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
