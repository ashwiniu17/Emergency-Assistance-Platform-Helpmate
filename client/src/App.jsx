import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppShell from './components/layout/AppShell';
import { Loading } from './components/ui';
import Landing from './pages/Landing';
import { Login, Register, VerifyOtp } from './pages/Auth';
import Respond from './pages/Respond';
import Faq from './pages/Faq';
import NotFound from './pages/NotFound';
import Dashboard from './pages/Dashboard';
import NewRequest from './pages/NewRequest';
import Requests from './pages/Requests';
import Contacts from './pages/Contacts';
import Helplines from './pages/Helplines';
import FirstAid from './pages/FirstAid';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import AdminUsers from './pages/admin/AdminUsers';

// Map- and chart-heavy pages load on demand to keep the first load small.
const RequestDetail = lazy(() => import('./pages/RequestDetail'));
const Nearby = lazy(() => import('./pages/Nearby'));

function RequireAuth({ children, roles }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading label="Checking your session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return children;
}
function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <Navigate to="/app" replace /> : children;
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/faq" element={<Faq publicPage />} />
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/verify" element={<PublicOnly><VerifyOtp /></PublicOnly>} />
        <Route path="/respond/:token" element={<Respond />} />

        <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="sos" element={<RequireAuth roles={['user', 'responder', 'admin']}><NewRequest /></RequireAuth>} />
          <Route path="requests" element={<Requests />} />
          <Route path="requests/:id" element={<RequestDetail />} />
          <Route path="nearby" element={<Nearby />} />
          <Route path="contacts" element={<RequireAuth roles={['user']}><Contacts /></RequireAuth>} />
          <Route path="helplines" element={<Helplines />} />
          <Route path="first-aid" element={<FirstAid />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="faq" element={<Faq />} />
          <Route path="admin/users" element={<RequireAuth roles={['admin']}><AdminUsers /></RequireAuth>} />
          <Route path="*" element={<NotFound inApp />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
