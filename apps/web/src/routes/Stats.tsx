import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type {
  AssignmentStatus,
  DatasetAgreementStatsDTO,
  PairDisagreementDTO,
  TeamProgressPointDTO,
} from '@fpa/shared';

const STATUS_LABELS: Record<AssignmentStatus, string> = {
  PENDING: 'Do zrobienia',
  IN_PROGRESS: 'W toku',
  SUBMITTED: 'Wyslane',
  IN_REVIEW: 'W recenzji',
  APPROVED: 'Zatwierdzone',
  REJECTED: 'Odrzucone',
};

const CHART_COLORS = [
  '#22c55e',
  '#3b82f6',
  '#f59e0b',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#ef4444',
  '#94a3b8',
];

export function Stats() {
  const [datasetFilter, setDatasetFilter] = useState<string>('');
  const [showAnnotators, setShowAnnotators] = useState(false);

  const { data: stats } = useQuery({ queryKey: ['stats'], queryFn: api.stats });
  const { data: datasets } = useQuery({ queryKey: ['datasets'], queryFn: api.datasets });
  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ['stats', 'analytics', datasetFilter || 'all'],
    queryFn: () => api.statsAnalytics(datasetFilter || undefined),
  });

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-lg font-semibold">Statystyki</h1>
        <p className="text-sm text-gray-400 mt-1">
          Postęp prac, zgodność ocen między anotatorami oraz trendy zespołu (na podstawie
          zatwierdzonych anotacji).
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card label="Par lacznie" value={stats?.totalPairs ?? 0} />
        <Card label="Moje zatwierdzone" value={stats?.myCompleted ?? 0} />
        <Card label="Moje do zrobienia" value={stats?.myPending ?? 0} />
        <Card
          label="Średni czas / para (zespół)"
          value={formatAvgDuration(
            stats?.teamAvgDurationMs ?? stats?.avgDurationMs ?? null,
          )}
          sub={
            stats?.avgDurationMs != null && stats.myCompleted > 0
              ? `Twoje: ${formatAvgDuration(stats.avgDurationMs)}`
              : stats?.annotationsWithDuration
                ? `na podstawie ${stats.annotationsWithDuration} anotacji`
                : undefined
          }
        />
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded p-4">
        <h2 className="text-sm font-medium mb-2 text-gray-300">Przydzialy wg statusu (globalnie)</h2>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-xs">
          {stats &&
            (Object.keys(STATUS_LABELS) as AssignmentStatus[]).map((s) => (
              <div key={s} className="bg-gray-800 rounded px-2 py-1">
                <div className="text-gray-400">{STATUS_LABELS[s]}</div>
                <div className="text-lg">{stats.byStatus[s] ?? 0}</div>
              </div>
            ))}
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-3 justify-between">
          <h2 className="text-sm font-medium text-gray-300">Analiza zgodności i postępu zespołu</h2>
          <label className="text-xs text-gray-400 flex flex-col gap-1">
            Dataset
            <select
              value={datasetFilter}
              onChange={(e) => setDatasetFilter(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 min-w-[200px]"
            >
              <option value="">Wszystkie datasety</option>
              {datasets?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {analyticsLoading && (
          <p className="text-sm text-gray-500">Ładowanie analizy…</p>
        )}

        {analytics && !analyticsLoading && (
          <>
            <DatasetAggregatesTable rows={analytics.datasetAggregates} />

            <div className="bg-gray-900 border border-gray-800 rounded p-4 space-y-3">
              <h3 className="text-sm font-medium text-gray-300">
                Postęp zespołu w czasie (zatwierdzone przydziały)
              </h3>
              <ProgressChart
                series={[{ id: 'team', label: 'Zespół', points: analytics.teamProgress }]}
              />
              {analytics.annotatorProgress.length > 0 && (
                <div className="pt-2 border-t border-gray-800">
                  <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAnnotators}
                      onChange={(e) => setShowAnnotators(e.target.checked)}
                      className="rounded"
                    />
                    Pokaż linie per anotator
                  </label>
                  {showAnnotators && (
                    <div className="mt-3">
                      <ProgressChart
                        series={analytics.annotatorProgress.map((s, i) => ({
                          id: s.userId,
                          label: s.name,
                          points: s.points,
                          color: CHART_COLORS[i % CHART_COLORS.length],
                        }))}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <DisagreementsTable rows={analytics.topDisagreements} />
          </>
        )}
      </section>
    </div>
  );
}

function DatasetAggregatesTable({ rows }: { rows: DatasetAgreementStatsDTO[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-500">
        Brak datasetów do analizy. Zaimportuj dataset i przypisz zespół anotatorów.
      </p>
    );
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded p-4 overflow-x-auto">
      <h3 className="text-sm font-medium text-gray-300 mb-3">
        Agregaty na poziomie datasetu
      </h3>
      <p className="text-xs text-gray-500 mb-3">
        Par porównywalnych: co najmniej dwie zatwierdzone oceny od członków zespołu na tej samej
        parze. Zgodność = identyczna ocena u wszystkich anotatorów pary.
      </p>
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="text-gray-500 border-b border-gray-800">
            <th className="py-2 pr-3 font-medium">Dataset</th>
            <th className="py-2 pr-3 font-medium text-right">Pary</th>
            <th className="py-2 pr-3 font-medium text-right">Śr. odch. std. (nat.)</th>
            <th className="py-2 pr-3 font-medium text-right">Zgodność nat.</th>
            <th className="py-2 pr-3 font-medium text-right">Zgodność emocji</th>
            <th className="py-2 font-medium text-right">Pełna zgodność</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.datasetId} className="border-b border-gray-800/80">
              <td className="py-2 pr-3 text-gray-200">{r.datasetName}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.comparablePairs}</td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {fmtNum(r.naturalnessMeanStdDev)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {fmtPct(r.naturalnessAgreementPct)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {fmtPct(r.emotionAgreementPct)}
              </td>
              <td className="py-2 text-right tabular-nums">{fmtPct(r.fullAgreementPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DisagreementsTable({ rows }: { rows: PairDisagreementDTO[] }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded p-4 overflow-x-auto">
      <h3 className="text-sm font-medium text-gray-300 mb-1">
        Największe rozbieżności ocen (te same pary)
      </h3>
      <p className="text-xs text-gray-500 mb-3">
        Posortowane wg odchylenia standardowego oceny naturalności (1–3). Tylko zatwierdzone
        anotacje.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">
          Brak par z co najmniej dwiema zatwierdzonymi ocenami do porównania.
        </p>
      ) : (
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="text-gray-500 border-b border-gray-800">
              <th className="py-2 pr-3 font-medium">Dataset</th>
              <th className="py-2 pr-3 font-medium">Para</th>
              <th className="py-2 pr-3 font-medium">Anotatorzy → nat. / emocja</th>
              <th className="py-2 pr-3 font-medium text-right">Odch. std.</th>
              <th className="py-2 pr-3 font-medium text-right">Rozstęp</th>
              <th className="py-2 font-medium text-center">Zgodność</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.pairId} className="border-b border-gray-800/80 align-top">
                <td className="py-2 pr-3 text-gray-400">{r.datasetName}</td>
                <td className="py-2 pr-3 text-gray-200 tabular-nums">#{r.pairOrder + 1}</td>
                <td className="py-2 pr-3 text-gray-300">
                  <ul className="space-y-0.5">
                    {r.ratings.map((rt) => (
                      <li key={rt.userId}>
                        <span className="text-gray-500">{rt.name}:</span>{' '}
                        {rt.step2Naturalness ?? '—'} /{' '}
                        {rt.step3EmotionChanged == null
                          ? '—'
                          : rt.step3EmotionChanged
                            ? 'zmiana'
                            : 'bez zmiany'}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {fmtNum(r.naturalnessStdDev)}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {fmtNum(r.naturalnessSpread)}
                </td>
                <td className="py-2 text-center">
                  <AgreementBadge ok={r.naturalnessAgree} label="N" />
                  <AgreementBadge ok={r.emotionAgree} label="E" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function AgreementBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      title={label === 'N' ? 'Naturalność' : 'Emocja'}
      className={`inline-block mx-0.5 px-1 rounded text-[10px] font-medium ${
        ok ? 'bg-green-900/50 text-green-400' : 'bg-amber-900/50 text-amber-400'
      }`}
    >
      {label}
    </span>
  );
}

function ProgressChart({
  series,
}: {
  series: { id: string; label: string; points: TeamProgressPointDTO[]; color?: string }[];
}) {
  const { paths, dots, labels, maxY, width, height } = useMemo(
    () => buildChartGeometry(series),
    [series],
  );

  if (series.every((s) => s.points.length === 0)) {
    return <p className="text-sm text-gray-500">Brak zatwierdzonych przydziałów w wybranym zakresie.</p>;
  }

  const padL = 40;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const w = width;
  const h = height;

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full max-h-[220px] text-gray-500"
        role="img"
        aria-label="Wykres postępu zespołu"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + (1 - t) * (h - padT - padB);
          const val = Math.round(maxY * t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.12}
              />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize={9} fill="currentColor">
                {val}
              </text>
            </g>
          );
        })}
        {paths.map((p) => (
          <g key={p.id}>
            {p.linePoints && (
              <polyline
                fill="none"
                stroke={p.color}
                strokeWidth={2}
                strokeLinejoin="round"
                points={p.linePoints}
              />
            )}
          </g>
        ))}
        {dots.map((d) => (
          <circle
            key={d.key}
            cx={d.cx}
            cy={d.cy}
            r={4}
            fill={d.color}
            stroke="#0f172a"
            strokeWidth={1}
          />
        ))}
        {labels.map((l, i) => (
          <text
            key={l}
            x={padL + ((w - padL - padR) * i) / Math.max(labels.length - 1, 1)}
            y={h - 8}
            textAnchor="middle"
            fontSize={8}
            fill="currentColor"
          >
            {l.slice(5)}
          </text>
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 text-xs">
        {series.map((s, i) => (
          <span key={s.id} className="flex items-center gap-1.5 text-gray-400">
            <span
              className="w-3 h-0.5 rounded"
              style={{ backgroundColor: s.color ?? CHART_COLORS[i % CHART_COLORS.length] }}
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function buildChartGeometry(
  series: { id: string; points: TeamProgressPointDTO[]; color?: string }[],
) {
  const width = 640;
  const height = 200;
  const padL = 40;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allDates = new Set<string>();
  for (const s of series) {
    for (const p of s.points) allDates.add(p.date);
  }
  const labels = [...allDates].sort();
  const maxY = Math.max(
    1,
    ...series.flatMap((s) => s.points.map((p) => p.cumulativeApproved)),
  );

  const xAt = (idx: number) =>
    padL + (labels.length <= 1 ? innerW : (idx / (labels.length - 1)) * innerW);
  const yAt = (value: number) => padT + (1 - value / maxY) * innerH;

  const paths: { id: string; color: string; linePoints: string }[] = [];
  const dots: { key: string; cx: number; cy: number; color: string }[] = [];

  series.forEach((s, i) => {
    const color = s.color ?? CHART_COLORS[i % CHART_COLORS.length];
    const byDate = new Map(s.points.map((p) => [p.date, p.cumulativeApproved]));
    let last = 0;
    const coords: { x: number; y: number }[] = [];

    labels.forEach((date, idx) => {
      if (byDate.has(date)) last = byDate.get(date)!;
      coords.push({ x: xAt(idx), y: yAt(last) });
    });

    if (coords.length === 0) return;

    // Zawsze zacznij od zera, żeby linia była widoczna także przy jednym dniu.
    const lineCoords =
      coords.length === 1
        ? [
            { x: padL, y: yAt(0) },
            coords[0]!,
          ]
        : [{ x: padL, y: yAt(0) }, ...coords];

    paths.push({
      id: s.id,
      color,
      linePoints: lineCoords.map((c) => `${c.x},${c.y}`).join(' '),
    });

    coords.forEach((c, idx) => {
      dots.push({ key: `${s.id}-${idx}`, cx: c.x, cy: c.y, color });
    });
  });

  return { paths, dots, labels, maxY, width, height };
}

function fmtPct(v: number | null): string {
  if (v == null) return '—';
  return `${v.toFixed(1)}%`;
}

function fmtNum(v: number | null): string {
  if (v == null) return '—';
  return v.toFixed(2);
}

function formatAvgDuration(ms: number | null): string {
  if (ms == null || ms <= 0) return '—';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec} s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return sec > 0 ? `${min} min ${sec} s` : `${min} min`;
}

function Card({
  label,
  value,
  sub,
}: {
  label: string;
  value: number | string;
  sub?: string;
}) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded p-4">
      <div className="text-xs text-gray-400">{label}</div>
      <div className="text-2xl font-semibold">{value}</div>
      {sub && <div className="text-[10px] text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}
