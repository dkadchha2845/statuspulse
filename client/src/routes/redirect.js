/**
 * Where to send a user after they log in: the page they originally asked for
 * (saved by ProtectedRoute in the location state), including its query string,
 * or the dashboard.
 *
 * Used by both LoginPage and GuestRoute. Logging in changes the auth state, which
 * makes GuestRoute redirect at the same moment LoginPage does; computing the
 * target in one place means both always agree on the destination.
 */
export function getPostLoginPath(location) {
  const from = location.state?.from;
  if (!from?.pathname || from.pathname === '/login') return '/';
  return `${from.pathname}${from.search ?? ''}`;
}
