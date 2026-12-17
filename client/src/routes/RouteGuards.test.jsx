import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { GuestRoute, ProtectedRoute } from './RouteGuards.jsx';
import { renderWithProviders } from '../test/renderWithProviders.jsx';

function LoginStub() {
  const location = useLocation();
  return <p>Login page (from {location.state?.from?.pathname ?? 'nowhere'})</p>;
}

function renderApp(route, status) {
  return renderWithProviders(
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginStub />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<p>Dashboard</p>} />
        <Route path="/incidents" element={<p>Incidents</p>} />
      </Route>
    </Routes>,
    { route, auth: { status } },
  );
}

describe('ProtectedRoute', () => {
  it('sends logged-out users to /login and remembers where they were going', () => {
    renderApp('/incidents', 'anonymous');
    expect(screen.getByText('Login page (from /incidents)')).toBeInTheDocument();
    expect(screen.queryByText('Incidents')).not.toBeInTheDocument();
  });

  it('shows the page to logged-in users', () => {
    renderApp('/incidents', 'authenticated');
    expect(screen.getByText('Incidents')).toBeInTheDocument();
  });

  it('waits while the session is being checked instead of redirecting', () => {
    renderApp('/incidents', 'loading');
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session');
    expect(screen.queryByText(/Login page/)).not.toBeInTheDocument();
  });
});

describe('GuestRoute', () => {
  it('sends logged-in users away from the login page to the dashboard', () => {
    renderApp('/login', 'authenticated');
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('sends a user who just logged in to the page they originally asked for', () => {
    // Logging in flips the status to authenticated while still on /login.
    renderWithProviders(
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginStub />} />
        </Route>
        <Route path="/" element={<p>Dashboard</p>} />
        <Route path="/incidents" element={<p>Incidents</p>} />
      </Routes>,
      {
        route: { pathname: '/login', state: { from: { pathname: '/incidents', search: '' } } },
        auth: { status: 'authenticated' },
      },
    );
    expect(screen.getByText('Incidents')).toBeInTheDocument();
  });

  it('shows the login page to logged-out users', () => {
    renderApp('/login', 'anonymous');
    expect(screen.getByText(/Login page/)).toBeInTheDocument();
  });
});
