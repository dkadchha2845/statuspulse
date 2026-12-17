import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import LoginPage from './LoginPage.jsx';
import { ApiRequestError } from '../api/client.js';
import { AuthContext } from '../context/AuthContext.js';
import { GuestRoute, ProtectedRoute } from '../routes/RouteGuards.jsx';
import { renderWithProviders } from '../test/renderWithProviders.jsx';

function renderLogin(login, state) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<p>Dashboard</p>} />
      <Route path="/incidents" element={<p>Incidents</p>} />
    </Routes>,
    { route: { pathname: '/login', state }, auth: { status: 'anonymous', login } },
  );
}

async function fillAndSubmit(user) {
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), 'correct-horse');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('LoginPage', () => {
  it('logs in and goes to the dashboard', async () => {
    const user = userEvent.setup();
    const login = vi.fn().mockResolvedValue({ id: '1' });
    renderLogin(login);

    await fillAndSubmit(user);

    expect(login).toHaveBeenCalledWith({ email: 'ada@example.com', password: 'correct-horse' });
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });

  it('returns to the page the user originally asked for', async () => {
    const user = userEvent.setup();
    renderLogin(vi.fn().mockResolvedValue({ id: '1' }), { from: { pathname: '/incidents' } });

    await fillAndSubmit(user);

    expect(await screen.findByText('Incidents')).toBeInTheDocument();
  });

  it('full flow: protected page → login form → back to that page with its query', async () => {
    // Unlike the tests above, login here really changes the auth status, as the
    // AuthProvider does, so the route guards take part in the flow too.
    function StatefulAuth({ children }) {
      const [status, setStatus] = useState('anonymous');
      const value = {
        status,
        user: null,
        login: async () => setStatus('authenticated'),
        register: vi.fn(),
        logout: vi.fn(),
      };
      return <AuthContext value={value}>{children}</AuthContext>;
    }
    function IncidentsStub() {
      return <p>Incidents page {useLocation().search}</p>;
    }

    const user = userEvent.setup();
    render(
      <StatefulAuth>
        <MemoryRouter initialEntries={['/incidents?status=open']}>
          <Routes>
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<p>Dashboard</p>} />
              <Route path="/incidents" element={<IncidentsStub />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </StatefulAuth>,
    );

    // Logged out, so the protected page sent us to the login form.
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    await fillAndSubmit(user);

    expect(await screen.findByText('Incidents page ?status=open')).toBeInTheDocument();
  });

  it('shows the server error and lets the user try again', async () => {
    const user = userEvent.setup();
    const login = vi.fn().mockRejectedValue(
      new ApiRequestError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      }),
    );
    renderLogin(login);

    await fillAndSubmit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });
});
