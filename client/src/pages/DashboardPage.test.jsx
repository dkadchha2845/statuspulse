import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DashboardPage from './DashboardPage.jsx';
import { listMonitors } from '../api/monitors.js';
import { getDashboardSummary } from '../api/dashboard.js';
import { ApiRequestError } from '../api/client.js';
import { renderWithProviders } from '../test/renderWithProviders.jsx';

vi.mock('../api/monitors.js', () => ({ listMonitors: vi.fn() }));
vi.mock('../api/dashboard.js', () => ({ getDashboardSummary: vi.fn() }));

const summary = {
  monitors: { total: 2, up: 1, down: 1, pending: 0, paused: 0 },
  openIncidents: 1,
  uptime24h: 97.5,
  avgResponseMs24h: 320,
};

const monitors = [
  {
    id: 'm1',
    name: 'Marketing site',
    url: 'https://example.com',
    method: 'GET',
    intervalMinutes: 5,
    isActive: true,
    status: 'up',
    uptime24h: 100,
    avgResponseMs24h: 210,
    lastCheckedAt: new Date().toISOString(),
    lastError: null,
  },
  {
    id: 'm2',
    name: 'Payments API',
    url: 'https://api.example.com/health',
    method: 'HEAD',
    intervalMinutes: 1,
    isActive: true,
    status: 'down',
    uptime24h: 95,
    avgResponseMs24h: 430,
    lastCheckedAt: new Date().toISOString(),
    lastError: 'Connection refused',
  },
];

beforeEach(() => {
  vi.mocked(listMonitors).mockReset();
  vi.mocked(getDashboardSummary).mockReset().mockResolvedValue(summary);
});

describe('DashboardPage', () => {
  it('lists monitors with their status, uptime and a link to details', async () => {
    vi.mocked(listMonitors).mockResolvedValue(monitors);
    renderWithProviders(<DashboardPage />);

    const row = (await screen.findByRole('link', { name: 'Payments API' })).closest('tr');
    expect(row).toHaveTextContent('Down');
    expect(row).toHaveTextContent('95%');
    expect(row).toHaveTextContent('Connection refused');
    expect(within(row).getByRole('link')).toHaveAttribute('href', '/monitors/m2');
  });

  it('shows the summary numbers', async () => {
    vi.mocked(listMonitors).mockResolvedValue(monitors);
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByText('97.5%')).toBeInTheDocument();
    expect(screen.getByText('Avg response 320 ms')).toBeInTheDocument();
  });

  it('shows a helpful empty state for new users', async () => {
    vi.mocked(listMonitors).mockResolvedValue([]);
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByText('No monitors yet')).toBeInTheDocument();
    // One "Add monitor" in the header and one in the empty state.
    expect(screen.getAllByRole('link', { name: 'Add monitor' })).toHaveLength(2);
  });

  it('shows an error with a retry button when monitors cannot load', async () => {
    const user = userEvent.setup();
    vi.mocked(listMonitors)
      .mockRejectedValueOnce(
        new ApiRequestError({
          status: 0,
          code: 'NETWORK_ERROR',
          message: 'Cannot reach the server.',
        }),
      )
      .mockResolvedValueOnce(monitors);
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByText('Could not load your monitors')).toBeInTheDocument();
    expect(screen.getByText('Cannot reach the server.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Marketing site' })).toBeInTheDocument();
  });

  it('still shows the monitor list when the summary request fails', async () => {
    vi.mocked(listMonitors).mockResolvedValue(monitors);
    vi.mocked(getDashboardSummary).mockRejectedValue(
      new ApiRequestError({ status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' }),
    );
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByRole('link', { name: 'Marketing site' })).toBeInTheDocument();
  });
});
