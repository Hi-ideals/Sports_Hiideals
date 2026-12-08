import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import PublicLayout from '../layouts/PublicLayout';
import MatchCentrePage from '../modules/public/pages/MatchCentrePage';
import MatchPage from '../modules/public/pages/MatchPage';
import { PageLoader } from '../components/ui/Spinner';

// The admin console is loaded only when someone opens /admin, so visitors download just the public site.
const AdminLayout = lazy(() => import('../layouts/AdminLayout'));
const LoginPage = lazy(() => import('../modules/admin/auth/LoginPage'));
const DashboardPage = lazy(() => import('../modules/admin/dashboard/DashboardPage'));
const TournamentsPage = lazy(() => import('../modules/admin/tournaments/TournamentsPage'));
const TournamentDetailPage = lazy(() => import('../modules/admin/tournaments/TournamentDetailPage'));
const MatchesPage = lazy(() => import('../modules/admin/matches/MatchesPage'));
const MatchDetailPage = lazy(() => import('../modules/admin/matches/MatchDetailPage'));
const YoutubePage = lazy(() => import('../modules/admin/youtube/YoutubePage'));
const ReplaysPage = lazy(() => import('../modules/admin/replays/ReplaysPage'));
const MonitoringPage = lazy(() => import('../modules/admin/monitoring/MonitoringPage'));
const AuditLogPage = lazy(() => import('../modules/admin/monitoring/AuditLogPage'));
const UsersPage = lazy(() => import('../modules/admin/users/UsersPage'));

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public site: match centre + match page (live / replay) */}
        <Route element={<PublicLayout />}>
          <Route index element={<MatchCentrePage />} />
          <Route path="match/:code" element={<MatchPage />} />
        </Route>

        {/* Admin */}
        <Route path="/admin/login" element={<LoginPage />} />
        <Route path="/admin" element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="tournaments" element={<TournamentsPage />} />
            <Route path="tournaments/:id" element={<TournamentDetailPage />} />
            <Route path="matches" element={<MatchesPage />} />
            <Route path="matches/:id" element={<MatchDetailPage />} />
            <Route path="youtube" element={<YoutubePage />} />
            <Route path="replays" element={<ReplaysPage />} />
            <Route path="monitoring" element={<MonitoringPage />} />
            <Route element={<ProtectedRoute roles={['admin']} />}>
              <Route path="users" element={<UsersPage />} />
              <Route path="audit" element={<AuditLogPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
