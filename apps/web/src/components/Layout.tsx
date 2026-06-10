import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export function Layout() {
  const { user, logout } = useAuth();
  const loc = useLocation();
  // Hide chrome on the annotation workspace for a distraction-free, fast UI.
  const minimal = loc.pathname.startsWith('/annotate/');

  if (minimal) return <Outlet />;

  const link = (to: string, label: string, prefix = false) => {
    const active = prefix ? loc.pathname.startsWith(to) : loc.pathname === to;
    return (
      <Link
        to={to}
        className={`px-3 py-1 rounded text-sm ${
          active ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700'
        }`}
      >
        {label}
      </Link>
    );
  };

  const canReview = user?.role === 'REVIEWER' || user?.role === 'ADMIN';
  const canManage = canReview;
  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="min-h-full flex flex-col">
      <header className="flex items-center gap-2 px-4 py-2 bg-gray-900 border-b border-gray-800">
        <span className="font-semibold text-blue-400 mr-2">Face Pair Annotator</span>
        {link('/', 'Kolejka')}
        {canReview && link('/review', 'Recenzja')}
        {canManage && link('/datasets', 'Datasety')}
        {link('/stats', 'Statystyki')}
        {isAdmin && link('/admin/users', 'Uzytkownicy', true)}
        <div className="ml-auto flex items-center gap-3 text-sm text-gray-400">
          <span>
            {user?.name} ({user?.role})
          </span>
          <button onClick={logout} className="px-2 py-1 rounded hover:bg-gray-700">
            Wyloguj
          </button>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
