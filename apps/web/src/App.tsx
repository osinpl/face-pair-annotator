import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Login } from './routes/Login';
import { Queue } from './routes/Queue';
import { Annotate } from './routes/Annotate';
import { Review } from './routes/Review';
import { Stats } from './routes/Stats';
import { Datasets } from './routes/Datasets';
import { AdminUsers } from './routes/AdminUsers';
import { Layout } from './components/Layout';
import type { ReactNode } from 'react';

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-gray-400">Ladowanie...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route path="/" element={<Queue />} />
        <Route path="/annotate/:pairId" element={<Annotate />} />
        <Route path="/review" element={<Review />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/datasets" element={<Datasets />} />
        <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
        <Route path="/admin/users" element={<AdminUsers />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
