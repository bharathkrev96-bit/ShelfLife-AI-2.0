import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { PageLoader } from './components/ui';
import { useAuth } from './context/AuthContext';
import ApprovalsPage from './pages/ApprovalsPage';
import BatchDetailPage from './pages/BatchDetailPage';
import CircularEnginePage from './pages/CircularEnginePage';
import DashboardPage from './pages/DashboardPage';
import ImpactPage from './pages/ImpactPage';
import InventoryPage from './pages/InventoryPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MatchingPage from './pages/MatchingPage';
import NotFoundPage from './pages/NotFoundPage';
import NotificationsPage from './pages/NotificationsPage';
import RegisterPage from './pages/RegisterPage';

function ProtectedRoute() {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <PageLoader label="Checking your session…" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="inventory/:id" element={<BatchDetailPage />} />
          <Route path="circular" element={<CircularEnginePage />} />
          <Route path="matching" element={<MatchingPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="impact" element={<ImpactPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
