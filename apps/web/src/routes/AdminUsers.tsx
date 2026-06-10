import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import type { Role, UserDTO } from '@fpa/shared';
import { ROLES } from '@fpa/shared';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

const ROLE_LABELS: Record<Role, string> = {
  ANNOTATOR: 'Anotator',
  REVIEWER: 'Recenzent',
  ADMIN: 'Administrator',
};

const inputClass =
  'w-full px-2 py-1 rounded bg-gray-800 border border-gray-700 text-sm';

export function AdminUsers() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);

  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.users,
    enabled: user?.role === 'ADMIN',
  });

  const [createEmail, setCreateEmail] = useState('');
  const [createName, setCreateName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<Role>('ANNOTATOR');

  const [editing, setEditing] = useState<UserDTO | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<Role>('ANNOTATOR');

  const [pwdUser, setPwdUser] = useState<UserDTO | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-users'] });

  const createMut = useMutation({
    mutationFn: () =>
      api.createUser({
        email: createEmail,
        name: createName,
        password: createPassword,
        role: createRole,
      }),
    onSuccess: (u) => {
      setMsg(`Utworzono uzytkownika ${u.email}.`);
      setCreateEmail('');
      setCreateName('');
      setCreatePassword('');
      setCreateRole('ANNOTATOR');
      invalidate();
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const updateMut = useMutation({
    mutationFn: () =>
      api.updateUser(editing!.id, {
        email: editEmail,
        name: editName,
        role: editRole,
      }),
    onSuccess: () => {
      setMsg('Zapisano zmiany uzytkownika.');
      setEditing(null);
      invalidate();
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const pwdMut = useMutation({
    mutationFn: () => api.resetUserPassword(pwdUser!.id, newPassword),
    onSuccess: () => {
      setMsg(`Zresetowano haslo dla ${pwdUser!.email}.`);
      setPwdUser(null);
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const activeMut = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api.setUserActive(id, active),
    onSuccess: (u) => {
      setMsg(u.active ? `Aktywowano ${u.email}.` : `Dezaktywowano ${u.email}.`);
      invalidate();
    },
    onError: (e) => setMsg((e as Error).message),
  });

  if (user?.role !== 'ADMIN') {
    return <Navigate to="/stats" replace />;
  }

  const openEdit = (u: UserDTO) => {
    setEditing(u);
    setEditEmail(u.email);
    setEditName(u.name);
    setEditRole(u.role);
  };

  const toggleActive = (u: UserDTO) => {
    const next = !u.active;
    const label = next ? 'aktywowac' : 'dezaktywowac';
    if (!window.confirm(`Czy na pewno chcesz ${label} uzytkownika ${u.email}?`)) return;
    activeMut.mutate({ id: u.id, active: next });
  };

  const submitPassword = () => {
    if (newPassword.length < 8) {
      setMsg('Haslo musi miec co najmniej 8 znakow.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg('Hasla nie sa zgodne.');
      return;
    }
    pwdMut.mutate();
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-lg font-semibold">Uzytkownicy</h1>
      <p className="text-sm text-gray-400">
        Zarzadzanie kontami: tworzenie, edycja, reset hasla, dezaktywacja (dane historyczne
        pozostaja).
      </p>

      <div className="bg-gray-900 border border-gray-800 rounded p-4 space-y-2">
        <h2 className="text-sm font-medium text-gray-300">Nowy uzytkownik</h2>
        <div className="grid md:grid-cols-2 gap-2">
          <input
            className={inputClass}
            placeholder="Email"
            type="email"
            value={createEmail}
            onChange={(e) => setCreateEmail(e.target.value)}
          />
          <input
            className={inputClass}
            placeholder="Nazwa"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
          />
          <input
            className={inputClass}
            placeholder="Haslo (min. 8 znakow)"
            type="password"
            value={createPassword}
            onChange={(e) => setCreatePassword(e.target.value)}
          />
          <select
            className={inputClass}
            value={createRole}
            onChange={(e) => setCreateRole(e.target.value as Role)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={() => createMut.mutate()}
          disabled={!createEmail || !createName || createPassword.length < 8 || createMut.isPending}
          className="px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-sm disabled:opacity-50"
        >
          {createMut.isPending ? 'Tworzenie...' : 'Utworz uzytkownika'}
        </button>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded overflow-hidden">
        <h2 className="text-sm font-medium text-gray-300 px-4 py-2 border-b border-gray-800">
          Lista kont
        </h2>
        {isLoading && <div className="p-4 text-sm text-gray-500">Ladowanie...</div>}
        {!isLoading && users && users.length === 0 && (
          <div className="p-4 text-sm text-gray-500">Brak uzytkownikow.</div>
        )}
        {users && users.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-400 border-b border-gray-800">
                <th className="px-4 py-2">Nazwa</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Rola</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Utworzono</th>
                <th className="px-4 py-2">Akcje</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="px-4 py-2">{u.name}</td>
                  <td className="px-4 py-2 text-gray-300">{u.email}</td>
                  <td className="px-4 py-2">{ROLE_LABELS[u.role]}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        u.active ? 'bg-green-900/50 text-green-300' : 'bg-gray-700 text-gray-400'
                      }`}
                    >
                      {u.active ? 'Aktywny' : 'Nieaktywny'}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-gray-500 text-xs">
                    {new Date(u.createdAt).toLocaleDateString('pl-PL')}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="text-xs px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                      >
                        Edytuj
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPwdUser(u);
                          setNewPassword('');
                          setConfirmPassword('');
                        }}
                        className="text-xs px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                      >
                        Haslo
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(u)}
                        disabled={activeMut.isPending || (u.id === user?.id && u.active)}
                        className="text-xs px-2 py-1 rounded bg-gray-700 hover:bg-gray-600 disabled:opacity-40"
                        title={u.id === user?.id ? 'Nie mozesz dezaktywowac siebie' : undefined}
                      >
                        {u.active ? 'Dezaktywuj' : 'Aktywuj'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <Modal title={`Edycja: ${editing.email}`} onClose={() => setEditing(null)}>
          <div className="space-y-2">
            <input
              className={inputClass}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Nazwa"
            />
            <input
              className={inputClass}
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="Email"
            />
            <select
              className={inputClass}
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as Role)}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <button
              onClick={() => updateMut.mutate()}
              disabled={updateMut.isPending}
              className="px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-sm disabled:opacity-50"
            >
              {updateMut.isPending ? 'Zapisywanie...' : 'Zapisz'}
            </button>
          </div>
        </Modal>
      )}

      {pwdUser && (
        <Modal title={`Reset hasla: ${pwdUser.email}`} onClose={() => setPwdUser(null)}>
          <div className="space-y-2">
            <input
              className={inputClass}
              type="password"
              placeholder="Nowe haslo"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <input
              className={inputClass}
              type="password"
              placeholder="Powtorz haslo"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <button
              onClick={submitPassword}
              disabled={pwdMut.isPending}
              className="px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-sm disabled:opacity-50"
            >
              {pwdMut.isPending ? 'Zapisywanie...' : 'Ustaw haslo'}
            </button>
          </div>
        </Modal>
      )}

      {msg && <div className="text-sm text-gray-300 bg-gray-800 rounded px-3 py-2">{msg}</div>}
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="bg-gray-900 border border-gray-700 rounded-lg p-4 w-full max-w-md space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-gray-200">{title}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
