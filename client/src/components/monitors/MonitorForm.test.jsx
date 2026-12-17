import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MonitorForm from './MonitorForm.jsx';
import { ApiRequestError } from '../../api/client.js';
import { EMPTY_MONITOR_FORM } from '../../utils/monitor.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';

function renderForm(onSubmit) {
  return renderWithProviders(
    <MonitorForm
      initialValues={EMPTY_MONITOR_FORM}
      submitLabel="Add monitor"
      cancelTo="/"
      onSubmit={onSubmit}
    />,
  );
}

describe('MonitorForm', () => {
  it('shows field errors and does not submit an invalid form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderForm(onSubmit);

    await user.type(screen.getByLabelText('URL'), 'example.com');
    await user.click(screen.getByRole('button', { name: 'Add monitor' }));

    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid http:// or https:// URL')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the values converted for the API (timeout in ms)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue();
    renderForm(onSubmit);

    await user.type(screen.getByLabelText('Name'), 'Status page');
    await user.type(screen.getByLabelText('URL'), 'https://status.example.com');
    await user.selectOptions(screen.getByLabelText('Method'), 'HEAD');
    await user.selectOptions(screen.getByLabelText('Check interval'), 'Every minute');
    await user.clear(screen.getByLabelText('Timeout (seconds)'));
    await user.type(screen.getByLabelText('Timeout (seconds)'), '5');
    await user.click(screen.getByRole('button', { name: 'Add monitor' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Status page',
      url: 'https://status.example.com',
      method: 'HEAD',
      intervalMinutes: 1,
      timeoutMs: 5000,
      expectedStatus: null,
    });
  });

  it('shows a server validation error next to the right field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiRequestError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        details: [{ field: 'url', message: 'Private or local addresses cannot be monitored' }],
      }),
    );
    renderForm(onSubmit);

    await user.type(screen.getByLabelText('Name'), 'Router');
    await user.type(screen.getByLabelText('URL'), 'http://192.168.1.1');
    await user.click(screen.getByRole('button', { name: 'Add monitor' }));

    expect(
      await screen.findByText('Private or local addresses cannot be monitored'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('URL')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Add monitor' })).toBeEnabled();
  });

  it('shows other server errors above the form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiRequestError({
        status: 403,
        code: 'MONITOR_LIMIT_REACHED',
        message: 'You can have at most 20 monitors',
      }),
    );
    renderForm(onSubmit);

    await user.type(screen.getByLabelText('Name'), 'One too many');
    await user.type(screen.getByLabelText('URL'), 'https://example.com');
    await user.click(screen.getByRole('button', { name: 'Add monitor' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You can have at most 20 monitors');
  });
});
