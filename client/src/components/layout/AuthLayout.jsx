import { Outlet } from 'react-router';
import Logo from './Logo.jsx';

/** Centered card layout for the login and register pages. */
export default function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Outlet />
      </div>
      <p className="mt-6 max-w-sm text-center text-xs text-slate-500">
        Uptime and response-time monitoring for your websites and APIs.
      </p>
    </div>
  );
}
