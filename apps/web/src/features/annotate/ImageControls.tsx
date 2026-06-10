import type { RefObject } from 'react';
import { useAnnotationStore, type ViewMode } from '../../store/annotationStore';
import type { ViewerHandle } from './PairViewer';

const MODE_LABELS: Record<ViewMode, string> = {
  side: 'Obok siebie',
  overlay: 'Nakladka',
  swipe: 'Suwak',
};

export function ImageControls({
  viewerRef,
  onToggleFullscreen,
}: {
  viewerRef: RefObject<ViewerHandle>;
  onToggleFullscreen: () => void;
}) {
  const {
    viewMode,
    setViewMode,
    zoom,
    brightness,
    contrast,
    adjustBrightness,
    adjustContrast,
    overlayOpacity,
    setOverlayOpacity,
    resetView,
  } = useAnnotationStore();

  return (
    <div className="flex items-center gap-3 flex-wrap text-xs text-gray-300">
      <div className="flex rounded overflow-hidden border border-gray-700">
        {(Object.keys(MODE_LABELS) as ViewMode[]).map((m) => (
          <button
            key={m}
            onClick={() => setViewMode(m)}
            className={`px-2 py-1 ${viewMode === m ? 'bg-blue-600 text-white' : 'bg-gray-800'}`}
          >
            {MODE_LABELS[m]}
          </button>
        ))}
      </div>

      {(viewMode === 'overlay' || viewMode === 'swipe') && (
        <label className="flex items-center gap-1">
          {viewMode === 'overlay' ? 'Przezroczystosc' : 'Pozycja'}
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={overlayOpacity}
            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
          />
        </label>
      )}

      <div className="flex items-center gap-1">
        <button className="px-2 py-1 bg-gray-800 rounded" onClick={() => viewerRef.current?.zoomBy(1 / 1.2)}>
          -
        </button>
        <span className="w-12 text-center">{Math.round(zoom * 100)}%</span>
        <button className="px-2 py-1 bg-gray-800 rounded" onClick={() => viewerRef.current?.zoomBy(1.2)}>
          +
        </button>
      </div>

      <label className="flex items-center gap-1">
        Jasnosc
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={brightness}
          onChange={(e) => adjustBrightness(Number(e.target.value) - brightness)}
        />
      </label>
      <label className="flex items-center gap-1">
        Kontrast
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={contrast}
          onChange={(e) => adjustContrast(Number(e.target.value) - contrast)}
        />
      </label>

      <button onClick={resetView} className="px-2 py-1 bg-gray-800 rounded">
        Reset widoku
      </button>
      <button onClick={() => viewerRef.current?.reset()} className="px-2 py-1 bg-gray-800 rounded">
        Dopasuj
      </button>
      <button onClick={onToggleFullscreen} className="px-2 py-1 bg-gray-800 rounded">
        Pelny ekran <kbd>F</kbd>
      </button>
    </div>
  );
}
