import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Stage, Layer, Rect, Line, Group, Transformer } from 'react-konva';
import Konva from 'konva';
import type { BBoxGeometry, PolygonGeometry, RegionDTO } from '@fpa/shared';
import { useAnnotationStore } from '../../store/annotationStore';
import { useImage } from '../../lib/useImage';
import { KImage } from './KImage';

export interface ViewerHandle {
  zoomBy: (factor: number) => void;
  reset: () => void;
}

interface View {
  scale: number;
  x: number;
  y: number;
}

interface Props {
  originalUrl: string;
  modifiedUrl: string;
  regionColors: Record<string, string>;
  canAnnotate: boolean;
}

export const PairViewer = forwardRef<ViewerHandle, Props>(function PairViewer(
  { originalUrl, modifiedUrl, regionColors, canAnnotate },
  ref,
) {
  const original = useImage(originalUrl);
  const modified = useImage(modifiedUrl);

  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  // Minimum scale = fit-to-window scale (cannot zoom out smaller than initial fit).
  const fitScaleRef = useRef(0.1);

  const {
    viewMode,
    overlayOpacity,
    brightness,
    contrast,
    tool,
    regions,
    selectedShapeIndex,
    addRegion,
    selectShape,
    updateRegionGeometry,
    setZoom,
  } = useAnnotationStore();

  // Reference dimensions (assume pair shares size; fall back to modified).
  const imgW = modified.data?.width ?? original.data?.width ?? 400;
  const imgH = modified.data?.height ?? original.data?.height ?? 400;

  // Number of stages side by side (side mode = 2, others = 1).
  const stageCount = viewMode === 'side' ? 2 : 1;
  const stageW = viewMode === 'side' ? size.w / 2 - 6 : size.w;
  const stageH = size.h;

  const fit = () => {
    const scale = Math.min(stageW / imgW, stageH / imgH) * 0.95;
    fitScaleRef.current = scale;
    setView({
      scale,
      x: (stageW - imgW * scale) / 2,
      y: (stageH - imgH * scale) / 2,
    });
    setZoom(scale);
  };

  // Measure container.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Fit when images or layout change.
  useEffect(() => {
    if (modified.data) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modified.data, modifiedUrl, viewMode, size.w, size.h]);

  useImperativeHandle(ref, () => ({
    zoomBy: (factor: number) => {
      setView((v) => {
        const newScale = Math.max(fitScaleRef.current, Math.min(12, v.scale * factor));
        // Zoom around stage center.
        const cx = stageW / 2;
        const cy = stageH / 2;
        const mx = (cx - v.x) / v.scale;
        const my = (cy - v.y) / v.scale;
        const nx = cx - mx * newScale;
        const ny = cy - my * newScale;
        setZoom(newScale);
        return { scale: newScale, x: nx, y: ny };
      });
    },
    reset: () => fit(),
  }));

  // Space to pan.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') setPanning(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setPanning(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const factor = e.evt.deltaY < 0 ? 1.12 : 1 / 1.12;
    setView((v) => {
      const newScale = Math.max(fitScaleRef.current, Math.min(12, v.scale * factor));
      const mx = (pointer.x - v.x) / v.scale;
      const my = (pointer.y - v.y) / v.scale;
      const nx = pointer.x - mx * newScale;
      const ny = pointer.y - my * newScale;
      setZoom(newScale);
      return { scale: newScale, x: nx, y: ny };
    });
  };

  // Drawing state for the modified stage.
  const drawingRef = useRef<{ x: number; y: number } | null>(null);
  const [draftRect, setDraftRect] = useState<BBoxGeometry | null>(null);
  const [draftPoly, setDraftPoly] = useState<number[]>([]);

  const relativePointer = (stage: Konva.Stage | null): { x: number; y: number } | null => {
    if (!stage) return null;
    return stage.getRelativePointerPosition();
  };

  const onMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (panning || !canAnnotate) return;
    const stage = e.target.getStage();
    const clickedEmpty = e.target === stage || e.target.name() === 'bg';
    if (!clickedEmpty) return; // clicking a shape selects it (handled per-shape)
    selectShape(null);
    if (tool === 'bbox') {
      const p = relativePointer(stage);
      if (!p) return;
      drawingRef.current = p;
      setDraftRect({ x: p.x, y: p.y, width: 0, height: 0 });
    }
  };

  const onMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (tool === 'bbox' && drawingRef.current) {
      const p = relativePointer(e.target.getStage());
      if (!p) return;
      const start = drawingRef.current;
      setDraftRect({
        x: Math.min(start.x, p.x),
        y: Math.min(start.y, p.y),
        width: Math.abs(p.x - start.x),
        height: Math.abs(p.y - start.y),
      });
    }
  };

  const onMouseUp = () => {
    if (tool === 'bbox' && draftRect) {
      if (draftRect.width > 3 && draftRect.height > 3) {
        addRegion('BBOX', draftRect);
      }
      drawingRef.current = null;
      setDraftRect(null);
    }
  };

  const onStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (tool !== 'polygon' || panning || !canAnnotate) return;
    const stage = e.target.getStage();
    const clickedEmpty = e.target === stage || e.target.name() === 'bg';
    if (!clickedEmpty) return;
    const p = relativePointer(stage);
    if (!p) return;
    setDraftPoly((pts) => [...pts, p.x, p.y]);
  };

  const finishPolygon = () => {
    if (draftPoly.length >= 6) {
      addRegion('POLYGON', { points: draftPoly });
    }
    setDraftPoly([]);
  };

  // Cancel polygon draft with Escape (finishing is via double-click).
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (tool === 'polygon' && e.key === 'Escape') setDraftPoly([]);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [tool]);

  const onStageDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    if (!panning) return;
    const stage = e.target.getStage();
    if (!stage) return;
    setView((v) => ({ ...v, x: stage.x(), y: stage.y() }));
  };

  const showShapes = canAnnotate;

  const renderStage = (key: string, isModified: boolean) => {
    const imgState = isModified ? modified : original;
    const img = imgState.data;
    if (imgState.loading || (!img && !imgState.error)) {
      return (
        <div
          key={key}
          style={{ width: stageW, height: stageH }}
          className="flex items-center justify-center text-gray-600 bg-gray-950"
        >
          Ladowanie obrazu...
        </div>
      );
    }
    if (imgState.error || !img) {
      return (
        <div
          key={key}
          style={{ width: stageW, height: stageH }}
          className="flex items-center justify-center text-center text-sm text-red-400 bg-gray-950 px-4"
        >
          {imgState.error ?? 'Nie udalo sie zaladowac obrazu.'}
        </div>
      );
    }
    return (
      <Stage
        key={key}
        width={stageW}
        height={stageH}
        scaleX={view.scale}
        scaleY={view.scale}
        x={view.x}
        y={view.y}
        draggable={panning}
        onWheel={handleWheel}
        onMouseDown={isModified ? onMouseDown : undefined}
        onMouseMove={isModified ? onMouseMove : undefined}
        onMouseUp={isModified ? onMouseUp : undefined}
        onClick={isModified ? onStageClick : undefined}
        onDblClick={isModified ? () => finishPolygon() : undefined}
        onDragEnd={onStageDragEnd}
        style={{ background: '#0b0f17', cursor: panning ? 'grab' : 'crosshair' }}
      >
        <Layer>
          <Rect name="bg" x={0} y={0} width={img.width} height={img.height} />
          <KImage
            image={img.image}
            width={img.width}
            height={img.height}
            brightness={brightness}
            contrast={contrast}
            listening={false}
          />
          {/* Overlay original on top of modified in overlay/swipe modes */}
          {isModified && viewMode === 'overlay' && original.data && (
            <KImage
              image={original.data.image}
              width={original.data.width}
              height={original.data.height}
              brightness={brightness}
              contrast={contrast}
              opacity={overlayOpacity}
              listening={false}
            />
          )}
          {isModified && viewMode === 'swipe' && original.data && (
            <Group clipX={0} clipY={0} clipWidth={img.width * overlayOpacity} clipHeight={img.height}>
              <KImage
                image={original.data.image}
                width={original.data.width}
                height={original.data.height}
                brightness={brightness}
                contrast={contrast}
                listening={false}
              />
            </Group>
          )}
        </Layer>

        {isModified && showShapes && (
          <ShapesLayer
            regions={regions}
            draftRect={draftRect}
            draftPoly={draftPoly}
            selectedIndex={selectedShapeIndex}
            colors={regionColors}
            panning={panning}
            onSelect={selectShape}
            onUpdate={updateRegionGeometry}
          />
        )}
      </Stage>
    );
  };

  return (
    <div ref={containerRef} className="w-full h-full flex gap-3 overflow-hidden">
      {viewMode === 'side'
        ? [renderStage('orig', false), renderStage('mod', true)]
        : renderStage('single', true)}
      {stageCount === 2 && (
        <div className="absolute" /> // spacing handled by flex gap
      )}
    </div>
  );
});

// ---------------------------------------------------------------------------
// Shapes layer (bbox + polygon) with selection, drag and bbox resize.
// ---------------------------------------------------------------------------

interface ShapesLayerProps {
  regions: RegionDTO[];
  draftRect: BBoxGeometry | null;
  draftPoly: number[];
  selectedIndex: number | null;
  colors: Record<string, string>;
  panning: boolean;
  onSelect: (i: number) => void;
  onUpdate: (i: number, geometry: RegionDTO['geometry']) => void;
}

function ShapesLayer({
  regions,
  draftRect,
  draftPoly,
  selectedIndex,
  colors,
  panning,
  onSelect,
  onUpdate,
}: ShapesLayerProps) {
  const trRef = useRef<Konva.Transformer>(null);
  const shapeRefs = useRef<Record<number, Konva.Node>>({});

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    if (
      selectedIndex !== null &&
      regions[selectedIndex]?.type === 'BBOX' &&
      !regions[selectedIndex]?.hidden
    ) {
      const node = shapeRefs.current[selectedIndex];
      if (node) {
        tr.nodes([node]);
        tr.getLayer()?.batchDraw();
        return;
      }
    }
    tr.nodes([]);
    tr.getLayer()?.batchDraw();
  }, [selectedIndex, regions]);

  return (
    <Layer>
      {regions.map((r, i) => {
        if (r.hidden) return null;
        const color = colors[r.faceRegion] ?? '#22d3ee';
        const selected = i === selectedIndex;
        if (r.type === 'BBOX') {
          const g = r.geometry as BBoxGeometry;
          return (
            <Rect
              key={i}
              ref={(n) => {
                if (n) shapeRefs.current[i] = n;
              }}
              x={g.x}
              y={g.y}
              width={g.width}
              height={g.height}
              stroke={color}
              strokeWidth={selected ? 3 : 2}
              dash={r.isQualityArtifact ? [6, 4] : undefined}
              fill={`${color}22`}
              draggable={!panning}
              onMouseDown={(e) => {
                e.cancelBubble = true;
                onSelect(i);
              }}
              onDragEnd={(e) =>
                onUpdate(i, { ...g, x: e.target.x(), y: e.target.y() })
              }
              onTransformEnd={(e) => {
                const node = e.target as Konva.Rect;
                const scaleX = node.scaleX();
                const scaleY = node.scaleY();
                node.scaleX(1);
                node.scaleY(1);
                onUpdate(i, {
                  x: node.x(),
                  y: node.y(),
                  width: Math.max(4, node.width() * scaleX),
                  height: Math.max(4, node.height() * scaleY),
                });
              }}
            />
          );
        }
        const poly = r.geometry as PolygonGeometry;
        return (
          <Line
            key={i}
            x={0}
            y={0}
            points={poly.points}
            closed
            stroke={color}
            strokeWidth={selected ? 3 : 2}
            dash={r.isQualityArtifact ? [6, 4] : undefined}
            fill={`${color}22`}
            draggable={!panning}
            onMouseDown={(e) => {
              e.cancelBubble = true;
              onSelect(i);
            }}
            onDragEnd={(e) => {
              const dx = e.target.x();
              const dy = e.target.y();
              const moved = poly.points.map((v, idx) => (idx % 2 === 0 ? v + dx : v + dy));
              e.target.position({ x: 0, y: 0 });
              onUpdate(i, { points: moved });
            }}
          />
        );
      })}

      {draftRect && (
        <Rect
          x={draftRect.x}
          y={draftRect.y}
          width={draftRect.width}
          height={draftRect.height}
          stroke="#ffffff"
          dash={[4, 4]}
          strokeWidth={1.5}
        />
      )}
      {draftPoly.length >= 2 && (
        <Line points={draftPoly} stroke="#ffffff" dash={[4, 4]} strokeWidth={1.5} />
      )}

      <Transformer
        ref={trRef}
        rotateEnabled={false}
        ignoreStroke
        boundBoxFunc={(oldBox, newBox) =>
          newBox.width < 4 || newBox.height < 4 ? oldBox : newBox
        }
      />
    </Layer>
  );
}
