import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import HomePage from './HomePage.jsx';
import { getHealth } from '../api/health.js';

vi.mock('../api/health.js', () => ({ getHealth: vi.fn() }));

describe('HomePage', () => {
  it('shows API and database status when the API responds', async () => {
    getHealth.mockResolvedValue({ status: 'ok', db: 'connected', uptimeSeconds: 5 });

    render(<HomePage />);

    expect(screen.getByText('Checking…')).toBeInTheDocument();
    expect(await screen.findByText('ok')).toBeInTheDocument();
    expect(screen.getByText('connected')).toBeInTheDocument();
  });

  it('shows an error when the API is unreachable', async () => {
    getHealth.mockRejectedValue(new Error('Cannot reach the server'));

    render(<HomePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });
});
