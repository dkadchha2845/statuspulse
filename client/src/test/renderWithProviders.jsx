import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { AuthContext } from '../context/AuthContext.js';

export const testUser = { id: 'user-1', name: 'Test User', email: 'test@example.com' };

/**
 * Renders UI inside a router (starting at `route`) and a fake auth context, so
 * pages can be tested without a real API or a real login.
 */
export function renderWithProviders(ui, { route = '/', auth = {} } = {}) {
  const authValue = {
    status: 'authenticated',
    user: testUser,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    ...auth,
  };

  const result = render(
    <AuthContext value={authValue}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </AuthContext>,
  );
  return { ...result, auth: authValue };
}
