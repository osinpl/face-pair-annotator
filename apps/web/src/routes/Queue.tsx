import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import type { AssignmentStatus } from '@fpa/shared';

const STATUS_LABELS: Record<AssignmentStatus, string> = {
  PENDING: 'Do zrobienia',
  IN_PROGRESS: 'W toku',
  SUBMITTED: 'Wyslane',
  IN_REVIEW: 'W recenzji',
  APPROVED: 'Zatwierdzone',
  REJECTED: 'Odrzucone (popraw)',
};

const STATUS_COLORS: Record<AssignmentStatus, string> = {
  PENDING: 'bg-gray-600',
  IN_PROGRESS: 'bg-yellow-600',
  SUBMITTED: 'bg-blue-600',
  IN_REVIEW: 'bg-indigo-600',
  APPROVED: 'bg-green-700',
  REJECTED: 'bg-red-700',
};

export function Queue() {
  const navigate = useNavigate();
  const [noWork, setNoWork] = useState(false);
  const { data: assignments, isLoading } = useQuery({
    queryKey: ['assignments'],
    queryFn: () => api.assignments(),
  });

  const startNext = async () => {
    const a = await api.autoAssign();
    if (a) navigate(`/annotate/${a.pairId}`);
    else setNoWork(true);
  };

  const total = assignments?.length ?? 0;
  const done = assignments?.filter((a) => a.status === 'APPROVED').length ?? 0;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center mb-4">
        <h1 className="text-lg font-semibold">Moja kolejka</h1>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-gray-400">
            {done}/{total} zatwierdzonych
          </span>
          <button
            onClick={startNext}
            className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 text-sm font-medium"
          >
            Anotuj nastepna
          </button>
        </div>
      </div>

      {isLoading && <div className="text-gray-500">Ladowanie...</div>}
      {!isLoading && total === 0 && (
        <div className="text-gray-500">
          Brak przydzielonych par. Skontaktuj sie z administratorem, aby przypisal Cie do datasetu.
        </div>
      )}
      {noWork && total > 0 && (
        <div className="text-amber-500 text-sm mb-3">
          Brak par do anotacji w statusie oczekujacym. Wszystkie przydzielone pary sa zakonczone lub w recenzji.
        </div>
      )}

      <div className="grid gap-2">
        {assignments?.map((a, i) => (
          <button
            key={a.id}
            onClick={() => navigate(`/annotate/${a.pairId}`)}
            className="flex items-center gap-3 text-left px-4 py-3 rounded bg-gray-900 border border-gray-800 hover:border-gray-600"
          >
            <span className="text-gray-500 text-sm w-8">#{i + 1}</span>
            <span className="text-sm flex-1 truncate">{a.pair?.modifiedPath ?? a.pairId}</span>
            <span className={`text-xs px-2 py-1 rounded ${STATUS_COLORS[a.status]}`}>
              {STATUS_LABELS[a.status]}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
