import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { ExportReportDTO } from '@fpa/shared';

function DatasetRow({
  datasetId,
  name,
  pairCount,
  onExportReport,
}: {
  datasetId: string;
  name: string;
  pairCount: number;
  onExportReport: (report: ExportReportDTO) => void;
}) {
  const { data: progress } = useQuery({
    queryKey: ['dataset-progress', datasetId],
    queryFn: () => api.datasetProgress(datasetId),
  });

  const handleExport = async () => {
    const { report } = await api.downloadExport(datasetId);
    if (report) onExportReport(report);
  };

  return (
    <div className="bg-gray-800 rounded px-3 py-2 space-y-2">
      <div className="flex items-center gap-3 text-sm">
        <span className="flex-1">{name}</span>
        <span className="text-gray-400 text-xs">{pairCount} par</span>
        {progress?.status === 'COMPLETED' && (
          <span className="text-xs px-2 py-0.5 rounded bg-green-800 text-green-200">Ukonczony</span>
        )}
        <button
          onClick={() => void handleExport().catch((e) => alert((e as Error).message))}
          className="text-xs px-2 py-1 rounded bg-blue-700 hover:bg-blue-600"
        >
          Eksport JSON
        </button>
      </div>
      {progress && progress.annotatorCount > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <span>
              Postep: {progress.completePairs}/{progress.pairCount} par ({progress.percentComplete}%)
            </span>
            <span>· Zespol: {progress.annotatorCount}</span>
          </div>
          <div className="h-1.5 bg-gray-700 rounded overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{ width: `${progress.percentComplete}%` }}
            />
          </div>
          {progress.perUser.length > 0 && (
            <div className="flex flex-wrap gap-1 text-[10px] text-gray-500">
              {progress.perUser.map((u) => (
                <span key={u.userId} className="bg-gray-900 px-1.5 py-0.5 rounded">
                  {u.name}: {u.approved} OK / {u.pending} oczek.
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {progress?.status === 'NOT_CONFIGURED' && (
        <div className="text-[11px] text-amber-600">Brak zespolu — przypisz anotatorow ponizej.</div>
      )}
    </div>
  );
}

export function Datasets() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = user?.role === 'ADMIN' || user?.role === 'REVIEWER';

  const { data: datasets } = useQuery({
    queryKey: ['datasets'],
    queryFn: api.datasets,
    enabled: canManage,
  });
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: api.users,
    enabled: canManage,
  });

  const [name, setName] = useState('');
  const [importMode, setImportMode] = useState<'zip' | 'server'>('zip');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [subdir, setSubdir] = useState('.');
  const [manifest, setManifest] = useState('');
  const [assignDataset, setAssignDataset] = useState('');
  const [assignUsers, setAssignUsers] = useState<string[]>([]);
  const [assignCount, setAssignCount] = useState(10);
  const [msg, setMsg] = useState<string | null>(null);
  const [exportReport, setExportReport] = useState<ExportReportDTO | null>(null);

  if (!canManage) {
    return <Navigate to="/stats" replace />;
  }

  const onImportSuccess = (d: { name: string; pairCount: number }) => {
    setMsg(`Zaimportowano dataset "${d.name}" (${d.pairCount} par).`);
    queryClient.invalidateQueries({ queryKey: ['datasets'] });
  };

  const importMut = useMutation({
    mutationFn: () => api.importDataset({ name, subdir, manifest: manifest || undefined }),
    onSuccess: onImportSuccess,
    onError: (e) => setMsg((e as Error).message),
  });

  const importZipMut = useMutation({
    mutationFn: () => api.importDatasetZip(name, zipFile as File),
    onSuccess: (d) => {
      onImportSuccess(d);
      setZipFile(null);
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const assignMut = useMutation({
    mutationFn: () =>
      api.assignTeam(assignDataset, { userIds: assignUsers, count: assignCount }),
    onSuccess: (r) => {
      setMsg(`Utworzono/zaktualizowano ${r.assigned} przydzialow.`);
      queryClient.invalidateQueries({ queryKey: ['dataset-progress'] });
    },
    onError: (e) => setMsg((e as Error).message),
  });

  const annotators = users?.filter((u) => u.role === 'ANNOTATOR') ?? [];

  const toggleAssignUser = (userId: string) => {
    setAssignUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-lg font-semibold">Datasety</h1>
        <p className="text-sm text-gray-400 mt-1">
          Import, przypisanie zespolu anotatorow, postep prac i eksport wynikow.
        </p>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded p-4">
        <h2 className="text-sm font-medium mb-2 text-gray-300">Lista datasetow</h2>
        <div className="space-y-2">
          {datasets?.map((d) => (
            <DatasetRow
              key={d.id}
              datasetId={d.id}
              name={d.name}
              pairCount={d.pairCount}
              onExportReport={setExportReport}
            />
          ))}
          {(!datasets || datasets.length === 0) && (
            <div className="text-xs text-gray-600">Brak datasetow — zaimportuj pierwszy ponizej.</div>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-gray-900 border border-gray-800 rounded p-4 space-y-2">
          <h2 className="text-sm font-medium text-gray-300">Import datasetu</h2>

          <div className="flex gap-1 text-xs">
            <button
              type="button"
              onClick={() => setImportMode('zip')}
              className={`px-2 py-1 rounded border ${
                importMode === 'zip'
                  ? 'bg-blue-600 border-transparent'
                  : 'bg-gray-800 border-gray-700 text-gray-400'
              }`}
            >
              Plik ZIP (zalecane)
            </button>
            <button
              type="button"
              onClick={() => setImportMode('server')}
              className={`px-2 py-1 rounded border ${
                importMode === 'server'
                  ? 'bg-blue-600 border-transparent'
                  : 'bg-gray-800 border-gray-700 text-gray-400'
              }`}
            >
              Z katalogu serwera
            </button>
          </div>

          <input
            className="w-full px-2 py-1 rounded bg-gray-800 border border-gray-700 text-sm"
            placeholder="Nazwa"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          {importMode === 'zip' ? (
            <>
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => setZipFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-gray-400 file:mr-2 file:px-2 file:py-1 file:rounded file:border-0 file:bg-gray-700 file:text-gray-200"
              />
              <p className="text-[11px] text-gray-500 leading-snug">
                Struktura: katalog na pare (np. <code>00001</code>) z plikami{' '}
                <code>original.*</code> i <code>modified.*</code>. Opcjonalnie{' '}
                <code>meta.json</code> w katalogu pary.
              </p>
              <button
                type="button"
                onClick={() => importZipMut.mutate()}
                disabled={!name || !zipFile || importZipMut.isPending}
                className="px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-sm disabled:opacity-50"
              >
                {importZipMut.isPending ? 'Wysylanie...' : 'Wgraj ZIP'}
              </button>
            </>
          ) : (
            <>
              <input
                className="w-full px-2 py-1 rounded bg-gray-800 border border-gray-700 text-sm"
                placeholder="Podkatalog w DATA_DIR (np. sample)"
                value={subdir}
                onChange={(e) => setSubdir(e.target.value)}
              />
              <input
                className="w-full px-2 py-1 rounded bg-gray-800 border border-gray-700 text-sm"
                placeholder="Manifest (opcjonalnie, np. pairs.json)"
                value={manifest}
                onChange={(e) => setManifest(e.target.value)}
              />
              <button
                type="button"
                onClick={() => importMut.mutate()}
                disabled={!name}
                className="px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-sm disabled:opacity-50"
              >
                Importuj
              </button>
            </>
          )}
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded p-4 space-y-2">
          <h2 className="text-sm font-medium text-gray-300">
            Przypisz zespol do datasetu (te same pary)
          </h2>
          <select
            className="w-full px-2 py-1 rounded bg-gray-800 border border-gray-700 text-sm"
            value={assignDataset}
            onChange={(e) => setAssignDataset(e.target.value)}
          >
            <option value="">Wybierz dataset</option>
            {datasets?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <div className="max-h-32 overflow-y-auto space-y-1 border border-gray-700 rounded p-2">
            {annotators.length === 0 && (
              <div className="text-xs text-gray-500">Brak anotatorow.</div>
            )}
            {annotators.map((u) => (
              <label key={u.id} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignUsers.includes(u.id)}
                  onChange={() => toggleAssignUser(u.id)}
                />
                {u.name}
              </label>
            ))}
          </div>
          <input
            type="number"
            className="w-full px-2 py-1 rounded bg-gray-800 border border-gray-700 text-sm"
            value={assignCount}
            onChange={(e) => setAssignCount(Number(e.target.value))}
            placeholder="Liczba par (pierwsze N)"
          />
          <button
            type="button"
            onClick={() => assignMut.mutate()}
            disabled={!assignDataset || assignUsers.length === 0 || assignMut.isPending}
            className="px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-sm disabled:opacity-50"
          >
            {assignMut.isPending ? 'Przypisywanie...' : 'Przypisz zespol'}
          </button>
        </div>
      </div>

      {msg && <div className="text-sm text-gray-300 bg-gray-800 rounded px-3 py-2">{msg}</div>}

      {exportReport && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-gray-900 border border-gray-700 rounded-lg p-5 max-w-md w-full space-y-3">
            <h3 className="font-medium">Raport eksportu</h3>
            <div className="text-sm text-gray-300 space-y-1">
              <p>Oczekiwani oceniajacy: {exportReport.expected_raters}</p>
              <p className="text-green-400">Wyeksportowane pary: {exportReport.exported_pairs}</p>
              <p className="text-amber-400">Pominiete (niepelne): {exportReport.skipped_pairs}</p>
            </div>
            {exportReport.incomplete_pairs.length > 0 && (
              <div className="text-xs text-gray-400 max-h-32 overflow-y-auto space-y-1">
                {exportReport.incomplete_pairs.slice(0, 10).map((p) => (
                  <div key={p.pair_id}>
                    {p.pair_id}: {p.approved_count}/{exportReport.expected_raters} ocen
                  </div>
                ))}
                {exportReport.incomplete_pairs.length > 10 && (
                  <div>… i {exportReport.incomplete_pairs.length - 10} wiecej</div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setExportReport(null)}
              className="w-full py-2 rounded bg-blue-700 hover:bg-blue-600 text-sm"
            >
              Zamknij
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
