import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { LoadingState } from '../components/ui/States.jsx';
import { getPostLoginPath } from './redirect.js';

/** Pages for logged-in users. Others are sent to /login, remembering where they wanted to go. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingState label="Checking your session…" />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Login/register pages. Logged-in users are sent on (to where they were going, or the dashboard). */
export function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingState label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to={getPostLoginPath(location)} replace />;
  return <Outlet />;
}
