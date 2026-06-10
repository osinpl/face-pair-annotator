import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('annotator@example.com');
  const [password, setPassword] = useState('password');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full flex items-center justify-center">
      <form onSubmit={submit} className="bg-gray-900 p-8 rounded-lg w-80 border border-gray-800">
        <h1 className="text-xl font-semibold mb-1 text-blue-400">Face Pair Annotator</h1>
        <p className="text-xs text-gray-500 mb-4">Zaloguj sie, aby rozpoczac anotacje.</p>
        <label className="block text-sm mb-1 text-gray-400">Email</label>
        <input
          className="w-full mb-3 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-sm"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
        />
        <label className="block text-sm mb-1 text-gray-400">Haslo</label>
        <input
          className="w-full mb-4 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-sm"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
        />
        {error && <div className="text-red-400 text-sm mb-3">{error}</div>}
        <button
          disabled={busy}
          className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-medium"
        >
          {busy ? 'Logowanie...' : 'Zaloguj'}
        </button>
        <p className="text-[11px] text-gray-600 mt-4">
          Demo: annotator@example.com / reviewer@example.com / admin@example.com (haslo: password)
        </p>
      </form>
    </div>
  );
}
