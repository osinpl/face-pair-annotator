import type { TaskSchema } from '@fpa/shared';
import { useAnnotationStore } from '../../store/annotationStore';

export function RegionTools({ schema }: { schema: TaskSchema }) {
  const {
    tool,
    setTool,
    activeRegionId,
    setActiveRegion,
    qualityArtifact,
    setQualityArtifact,
    regions,
    selectedShapeIndex,
    selectShape,
    deleteRegion,
    toggleRegionHidden,
    step1,
    step2,
    step3,
  } = useAnnotationStore();

  const canAnnotate = step1 === true && step2 !== null && step3 === true;
  const labelById = Object.fromEntries(schema.faceRegions.map((r) => [r.id, r.label]));
  const colorById = Object.fromEntries(schema.faceRegions.map((r) => [r.id, r.color]));

  let lockReason: string | null = null;
  if (step1 === null || step2 === null || (step1 === true && step3 === null)) {
    lockReason = 'Najpierw odpowiedz na pytania 1–3.';
  } else if (step1 === false) {
    lockReason = 'Brak roznic (pytanie 1 = NIE) — oznaczanie wylaczone.';
  } else if (step3 === false) {
    lockReason = 'Brak zmiany na twarzy (pytanie 3 = NIE) — oznaczanie wylaczone.';
  }

  return (
    <section className="space-y-3">
      <div className="text-gray-200 font-medium">4. {schema.steps.step4.label}</div>

      {!canAnnotate && lockReason && (
        <div className="text-xs text-yellow-500 bg-yellow-500/10 border border-yellow-600/40 rounded px-2 py-1.5">
          {lockReason}
        </div>
      )}

      <div className={canAnnotate ? 'space-y-3' : 'space-y-3 opacity-40 pointer-events-none'}>
        {/* Tool switch */}
        <div className="flex gap-1">
          <button
            onClick={() => setTool('bbox')}
            className={`flex-1 px-3 py-1.5 rounded text-sm border ${
              tool === 'bbox' ? 'bg-blue-600 border-transparent' : 'bg-gray-800 border-gray-700'
            }`}
          >
            Bbox <kbd>B</kbd>
          </button>
          <button
            onClick={() => setTool('polygon')}
            className={`flex-1 px-3 py-1.5 rounded text-sm border ${
              tool === 'polygon' ? 'bg-blue-600 border-transparent' : 'bg-gray-800 border-gray-700'
            }`}
          >
            Polygon <kbd>P</kbd>
          </button>
        </div>

        {/* Region picker */}
        <div>
          <div className="text-xs text-gray-400 mb-1">Element twarzy</div>
          <div className="grid grid-cols-2 gap-1">
            {schema.faceRegions.map((r) => (
              <button
                key={r.id}
                onClick={() => setActiveRegion(r.id)}
                title={r.label}
                className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs border ${
                  activeRegionId === r.id ? 'border-white' : 'border-gray-700'
                }`}
                style={{ background: activeRegionId === r.id ? `${r.color}33` : undefined }}
              >
                <span className="inline-block w-3 h-3 rounded-sm shrink-0" style={{ background: r.color }} />
                <span className="truncate">{r.label}</span>
                {r.shortcut && <kbd className="ml-auto">{r.shortcut.toUpperCase()}</kbd>}
              </button>
            ))}
          </div>
        </div>

        {/* Quality tag */}
        <label className="flex items-center gap-1.5 text-xs text-gray-300">
          <input
            type="checkbox"
            checked={qualityArtifact}
            onChange={(e) => setQualityArtifact(e.target.checked)}
          />
          {schema.qualityArtifactTag.label} <kbd>K</kbd>
        </label>

        {/* Annotations list with per-row visibility + delete */}
        <div>
          <div className="text-xs text-gray-400 mb-1">Oznaczenia: {regions.length}</div>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {regions.map((r, i) => {
              const color = colorById[r.faceRegion] ?? '#22d3ee';
              const selected = selectedShapeIndex === i;
              return (
                <div
                  key={i}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs border ${
                    selected ? 'border-white bg-gray-800' : 'border-gray-800'
                  } ${r.hidden ? 'opacity-50' : ''}`}
                >
                  <span
                    className="inline-block w-3 h-3 rounded-sm shrink-0"
                    style={{ background: color }}
                  />
                  <button
                    onClick={() => selectShape(i)}
                    title={labelById[r.faceRegion] ?? r.faceRegion}
                    className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
                  >
                    <span className="truncate">{labelById[r.faceRegion] ?? r.faceRegion}</span>
                    {r.isQualityArtifact && <span className="text-yellow-500">Q</span>}
                  </button>
                  <button
                    onClick={() => toggleRegionHidden(i)}
                    title={r.hidden ? 'Pokaz' : 'Ukryj'}
                    className="shrink-0 px-1 py-0.5 rounded hover:bg-gray-700 text-gray-300"
                  >
                    {r.hidden ? '🙈' : '👁'}
                  </button>
                  <button
                    onClick={() => deleteRegion(i)}
                    title="Usun"
                    className="shrink-0 px-1 py-0.5 rounded hover:bg-red-700 text-red-400"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
            {regions.length === 0 && (
              <div className="text-[11px] text-gray-600">Brak oznaczen.</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
