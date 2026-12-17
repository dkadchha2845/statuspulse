import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import AppLayout from './components/layout/AppLayout.jsx';
import AuthLayout from './components/layout/AuthLayout.jsx';
import { GuestRoute, ProtectedRoute } from './routes/RouteGuards.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import { EditMonitorPage, NewMonitorPage } from './pages/MonitorFormPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import { LoadingState } from './components/ui/States.jsx';

// The details page includes the charting library (most of the bundle), so it is
// downloaded only when a user opens a monitor.
const MonitorDetailPage = lazy(() => import('./pages/MonitorDetailPage.jsx'));

export default function App() {
  return (
    <Routes>
      {/* Only for logged-out visitors */}
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
        </Route>
      </Route>

      {/* Only for logged-in users */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="monitors/new" element={<NewMonitorPage />} />
          <Route
            path="monitors/:id"
            element={
              <Suspense fallback={<LoadingState label="Loading monitor…" />}>
                <MonitorDetailPage />
              </Suspense>
            }
          />
          <Route path="monitors/:id/edit" element={<EditMonitorPage />} />
          <Route path="incidents" element={<IncidentsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
