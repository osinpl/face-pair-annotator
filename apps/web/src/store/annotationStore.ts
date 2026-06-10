import { create } from 'zustand';
import type { AnnotationDTO, RegionDTO, RegionType } from '@fpa/shared';

export type Tool = 'bbox' | 'polygon';
export type ViewMode = 'side' | 'swipe' | 'overlay';

interface UndoState {
  past: RegionDTO[][];
  future: RegionDTO[][];
}

interface AnnotationState {
  // Step values
  step1: boolean | null;
  step2: number | null;
  step3: boolean | null;
  emotionFrom: string | null;
  emotionTo: string | null;
  globalExpression: boolean;
  regions: RegionDTO[];

  // Tooling
  tool: Tool;
  activeRegionId: string | null; // selected face-region id for new shapes
  selectedShapeIndex: number | null;
  qualityArtifact: boolean;

  // View
  viewMode: ViewMode;
  zoom: number;
  panX: number;
  panY: number;
  brightness: number;
  contrast: number;
  overlayOpacity: number;

  // Timing — accumulatedMs from DB + current session since startedAt
  accumulatedDurationMs: number;
  startedAt: number;

  undo: UndoState;

  // actions
  loadFrom: (a: AnnotationDTO | null) => void;
  reset: () => void;
  setStep1: (v: boolean | null) => void;
  setStep2: (v: number | null) => void;
  setStep3: (v: boolean | null) => void;
  setEmotion: (from: string | null, to: string | null) => void;
  setGlobalExpression: (v: boolean) => void;
  setTool: (t: Tool) => void;
  setActiveRegion: (id: string | null) => void;
  setQualityArtifact: (v: boolean) => void;
  setViewMode: (m: ViewMode) => void;
  setZoom: (z: number) => void;
  setPan: (x: number, y: number) => void;
  setOverlayOpacity: (o: number) => void;
  adjustBrightness: (d: number) => void;
  adjustContrast: (d: number) => void;
  resetView: () => void;
  selectShape: (i: number | null) => void;
  addRegion: (type: RegionType, geometry: RegionDTO['geometry']) => void;
  updateRegionGeometry: (i: number, geometry: RegionDTO['geometry']) => void;
  deleteSelected: () => void;
  deleteRegion: (i: number) => void;
  toggleRegionHidden: (i: number) => void;
  undoAction: () => void;
  redoAction: () => void;
}

const DEFAULTS = {
  step1: null as boolean | null,
  step2: null as number | null,
  step3: null as boolean | null,
  emotionFrom: null as string | null,
  emotionTo: null as string | null,
  globalExpression: false,
  regions: [] as RegionDTO[],
  tool: 'bbox' as Tool,
  activeRegionId: null as string | null,
  selectedShapeIndex: null as number | null,
  qualityArtifact: false,
  viewMode: 'side' as ViewMode,
  zoom: 1,
  panX: 0,
  panY: 0,
  brightness: 0,
  contrast: 0,
  overlayOpacity: 0.5,
};

export const useAnnotationStore = create<AnnotationState>((set, get) => {
  const pushHistory = () => {
    const { regions, undo } = get();
    set({ undo: { past: [...undo.past, regions.map((r) => ({ ...r }))], future: [] } });
  };

  return {
    ...DEFAULTS,
    accumulatedDurationMs: 0,
    startedAt: Date.now(),
    undo: { past: [], future: [] },

    loadFrom: (a) => {
      set({
        ...DEFAULTS,
        accumulatedDurationMs: a?.durationMs ?? 0,
        startedAt: Date.now(),
        undo: { past: [], future: [] },
        step1: a?.step1HasDifferences ?? null,
        step2: a?.step2Naturalness ?? null,
        step3: a?.step3EmotionChanged ?? null,
        emotionFrom: a?.step3EmotionFrom ?? null,
        emotionTo: a?.step3EmotionTo ?? null,
        globalExpression: a?.globalExpression ?? false,
        regions: a?.regions ? a.regions.map((r) => ({ ...r })) : [],
      });
    },
    reset: () =>
      set({
        ...DEFAULTS,
        accumulatedDurationMs: 0,
        startedAt: Date.now(),
        undo: { past: [], future: [] },
      }),

    setStep1: (v) => set({ step1: v }),
    setStep2: (v) => set({ step2: v }),
    setStep3: (v) => set({ step3: v }),
    setEmotion: (from, to) => set({ emotionFrom: from, emotionTo: to }),
    setGlobalExpression: (v) => set({ globalExpression: v }),
    setTool: (t) => set({ tool: t }),
    setActiveRegion: (id) => set({ activeRegionId: id }),
    setQualityArtifact: (v) => set({ qualityArtifact: v }),
    setViewMode: (m) => set({ viewMode: m }),
    setZoom: (z) => set({ zoom: Math.max(0.2, Math.min(8, z)) }),
    setPan: (x, y) => set({ panX: x, panY: y }),
    setOverlayOpacity: (o) => set({ overlayOpacity: Math.max(0, Math.min(1, o)) }),
    adjustBrightness: (d) => set({ brightness: Math.max(-1, Math.min(1, get().brightness + d)) }),
    adjustContrast: (d) => set({ contrast: Math.max(-1, Math.min(1, get().contrast + d)) }),
    resetView: () => set({ zoom: 1, panX: 0, panY: 0, brightness: 0, contrast: 0 }),
    selectShape: (i) => set({ selectedShapeIndex: i }),

    addRegion: (type, geometry) => {
      const { activeRegionId, qualityArtifact } = get();
      if (!activeRegionId) return;
      pushHistory();
      const region: RegionDTO = {
        type,
        faceRegion: activeRegionId,
        geometry,
        isQualityArtifact: qualityArtifact,
      };
      set((s) => ({ regions: [...s.regions, region], selectedShapeIndex: s.regions.length }));
    },

    updateRegionGeometry: (i, geometry) => {
      pushHistory();
      set((s) => ({
        regions: s.regions.map((r, idx) => (idx === i ? { ...r, geometry } : r)),
      }));
    },

    deleteSelected: () => {
      const { selectedShapeIndex } = get();
      if (selectedShapeIndex === null) return;
      pushHistory();
      set((s) => ({
        regions: s.regions.filter((_, idx) => idx !== selectedShapeIndex),
        selectedShapeIndex: null,
      }));
    },

    deleteRegion: (i) => {
      pushHistory();
      set((s) => ({
        regions: s.regions.filter((_, idx) => idx !== i),
        selectedShapeIndex:
          s.selectedShapeIndex === null
            ? null
            : s.selectedShapeIndex === i
              ? null
              : s.selectedShapeIndex > i
                ? s.selectedShapeIndex - 1
                : s.selectedShapeIndex,
      }));
    },

    toggleRegionHidden: (i) => {
      set((s) => {
        const willHide = !s.regions[i]?.hidden;
        return {
          regions: s.regions.map((r, idx) => (idx === i ? { ...r, hidden: willHide } : r)),
          // Drop selection handles when the selected shape becomes hidden.
          selectedShapeIndex:
            willHide && s.selectedShapeIndex === i ? null : s.selectedShapeIndex,
        };
      });
    },

    undoAction: () => {
      const { undo, regions } = get();
      if (undo.past.length === 0) return;
      const previous = undo.past[undo.past.length - 1];
      set({
        regions: previous,
        undo: { past: undo.past.slice(0, -1), future: [regions, ...undo.future] },
        selectedShapeIndex: null,
      });
    },
    redoAction: () => {
      const { undo, regions } = get();
      if (undo.future.length === 0) return;
      const next = undo.future[0];
      set({
        regions: next,
        undo: { past: [...undo.past, regions], future: undo.future.slice(1) },
        selectedShapeIndex: null,
      });
    },
  };
});
