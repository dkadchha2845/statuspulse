import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBadge from './StatusBadge.jsx';

describe('StatusBadge', () => {
  it.each([
    ['up', 'Up'],
    ['down', 'Down'],
    ['pending', 'Pending'],
    ['paused', 'Paused'],
  ])('shows "%s" as "%s"', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('falls back to Pending for an unknown status', () => {
    render(<StatusBadge status="weird" />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
});
