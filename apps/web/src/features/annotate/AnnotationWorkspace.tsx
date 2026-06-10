import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { AnnotationDTO, PairDTO, SaveAnnotationPayload, TaskSchema } from '@fpa/shared';
import { api } from '../../lib/api';
import { useAnnotationStore } from '../../store/annotationStore';
import { PairViewer, type ViewerHandle } from './PairViewer';
import { ImageControls } from './ImageControls';
import { StepPanel } from './StepPanel';
import { ShortcutsLayer } from './ShortcutsLayer';
import { HelpPanel } from './HelpPanel';

export function AnnotationWorkspace({
  pair,
  annotation,
  schema,
}: {
  pair: PairDTO;
  annotation: AnnotationDTO | null;
  schema: TaskSchema;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewerRef = useRef<ViewerHandle>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [help, setHelp] = useState(false);
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const store = useAnnotationStore();
  const canAnnotate = store.step1 === true && store.step2 !== null && store.step3 === true;
  const regionColors = useMemo(
    () => Object.fromEntries(schema.faceRegions.map((r) => [r.id, r.color])),
    [schema],
  );

  // Load annotation into store when the pair changes.
  useEffect(() => {
    store.loadFrom(annotation);
    store.setActiveRegion(schema.faceRegions[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair.id]);

  // Persist elapsed time even when the user only views images (no form edits).
  useEffect(() => {
    const tick = () => {
      const s = useAnnotationStore.getState();
      if (s.step1 === null && s.step2 === null && s.regions.length === 0) return;
      api.saveAnnotation(buildPayload(false)).catch(() => {});
    };
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair.id]);

  const buildPayload = (submit: boolean): SaveAnnotationPayload => {
    const s = useAnnotationStore.getState();
    return {
      pairId: pair.id,
      step1HasDifferences: s.step1,
      step2Naturalness: s.step2,
      step3EmotionChanged: s.step3,
      step3EmotionFrom: s.emotionFrom,
      step3EmotionTo: s.emotionTo,
      globalExpression: s.globalExpression,
      regions: s.regions,
      durationMs: s.accumulatedDurationMs + (Date.now() - s.startedAt),
      submit,
    };
  };

  // Debounced autosave of the draft.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (store.step1 === null && store.step2 === null) return;
    setSaving('saving');
    const t = setTimeout(() => {
      api
        .saveAnnotation(buildPayload(false))
        .then(() => setSaving('saved'))
        .catch((e) => {
          setSaving('error');
          setError((e as Error).message);
        });
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    store.step1,
    store.step2,
    store.step3,
    store.emotionFrom,
    store.emotionTo,
    store.globalExpression,
    store.regions,
  ]);

  const validate = (): string | null => {
    if (store.step1 === null) return 'Odpowiedz na Krok 1 (TAK/NIE).';
    if (store.step2 === null) return 'Oceń naturalnosc w Kroku 2 (1/2/3).';
    return null;
  };

  const submitAndNext = async () => {
    const v = validate();
    if (v) {
      setError(v);
      return;
    }
    setError(null);
    setSaving('saving');
    try {
      await api.saveAnnotation(buildPayload(true));
      setSaving('saved');
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['stats'] });
      const next = await api.autoAssign();
      if (next && next.pairId !== pair.id) navigate(`/annotate/${next.pairId}`);
      else navigate('/');
    } catch (e) {
      setSaving('error');
      setError((e as Error).message);
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen();
  };

  return (
    <div ref={rootRef} className="h-screen flex flex-col bg-gray-950">
      <ShortcutsLayer
        schema={schema}
        viewerRef={viewerRef}
        onSubmit={submitAndNext}
        onToggleFullscreen={toggleFullscreen}
        onToggleHelp={() => setHelp((h) => !h)}
      />

      {/* Top toolbar */}
      <div className="flex items-center gap-3 px-3 py-2 bg-gray-900 border-b border-gray-800">
        <button onClick={() => navigate('/')} className="text-sm text-gray-400 hover:text-white">
          ← Kolejka
        </button>
        <ImageControls viewerRef={viewerRef} onToggleFullscreen={toggleFullscreen} />
        <div className="ml-auto flex items-center gap-3 text-xs">
          <span
            className={
              saving === 'saved'
                ? 'text-green-500'
                : saving === 'saving'
                  ? 'text-yellow-500'
                  : saving === 'error'
                    ? 'text-red-500'
                    : 'text-gray-600'
            }
          >
            {saving === 'saved'
              ? 'Zapisano'
              : saving === 'saving'
                ? 'Zapisywanie...'
                : saving === 'error'
                  ? 'Blad zapisu'
                  : 'Wersja robocza'}
          </span>
          <button onClick={() => setHelp(true)} className="px-2 py-1 bg-gray-800 rounded">
            Pomoc <kbd>?</kbd>
          </button>
          <button
            onClick={submitAndNext}
            className="px-4 py-1.5 bg-green-700 hover:bg-green-600 rounded font-medium"
          >
            Zapisz i dalej <kbd>Enter</kbd>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-900/60 text-red-200 text-sm px-4 py-1">{error}</div>
      )}

      {/* Body */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 relative">
          <PairViewer
            originalUrl={pair.originalUrl}
            modifiedUrl={pair.modifiedUrl}
            regionColors={regionColors}
            canAnnotate={canAnnotate}
          />
        </div>
        <aside className="w-80 shrink-0 bg-gray-900 border-l border-gray-800 p-4 overflow-auto">
          <StepPanel schema={schema} />
        </aside>
      </div>

      {help && <HelpPanel schema={schema} onClose={() => setHelp(false)} />}
    </div>
  );
}
