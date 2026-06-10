import { useEffect, type RefObject } from 'react';
import type { TaskSchema } from '@fpa/shared';
import { useAnnotationStore } from '../../store/annotationStore';
import type { ViewerHandle } from './PairViewer';

interface Props {
  schema: TaskSchema;
  viewerRef: RefObject<ViewerHandle>;
  onSubmit: () => void;
  onToggleFullscreen: () => void;
  onToggleHelp: () => void;
}

export function ShortcutsLayer({ schema, viewerRef, onSubmit, onToggleFullscreen, onToggleHelp }: Props) {
  const store = useAnnotationStore();

  useEffect(() => {
    const regionByKey = new Map(
      schema.faceRegions.filter((r) => r.shortcut).map((r) => [r.shortcut!.toLowerCase(), r.id]),
    );

    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = e.key;
      const lower = key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      // Undo / redo
      if (mod && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redoAction();
        else store.undoAction();
        return;
      }

      // Tak / Nie target the currently active yes/no question (Q1 then Q3),
      // following the sequential order Q1 -> Q2 -> Q3.
      const activeBool: 'step1' | 'step3' | null =
        store.step1 === null
          ? 'step1'
          : store.step1 === true && store.step2 !== null && store.step3 === null
            ? 'step3'
            : null;
      if (activeBool && (lower === 't' || lower === 'n')) {
        const val = lower === 't';
        if (activeBool === 'step1') store.setStep1(val);
        else store.setStep3(val);
        return;
      }

      const canAnnotate =
        store.step1 === true && store.step2 !== null && store.step3 === true;

      switch (key) {
        case 'Enter':
          e.preventDefault();
          onSubmit();
          return;
        case 'Delete':
        case 'Backspace':
          store.deleteSelected();
          return;
        case '+':
        case '=':
          viewerRef.current?.zoomBy(1.2);
          return;
        case '-':
          viewerRef.current?.zoomBy(1 / 1.2);
          return;
        case '[':
          store.adjustBrightness(-0.1);
          return;
        case ']':
          store.adjustBrightness(0.1);
          return;
        case ',':
          store.adjustContrast(-0.1);
          return;
        case '.':
          store.adjustContrast(0.1);
          return;
        case '?':
          onToggleHelp();
          return;
      }

      switch (lower) {
        case '1':
          if (store.step1 !== null) store.setStep2(1);
          return;
        case '2':
          if (store.step1 !== null) store.setStep2(2);
          return;
        case '3':
          if (store.step1 !== null) store.setStep2(3);
          return;
        case 'b':
          store.setTool('bbox');
          return;
        case 'p':
          store.setTool('polygon');
          return;
        case 'k':
          if (canAnnotate) store.setQualityArtifact(!store.qualityArtifact);
          return;
        case 'o':
          store.setViewMode(store.viewMode === 'side' ? 'overlay' : 'side');
          return;
        case 'f':
          onToggleFullscreen();
          return;
      }

      // Region selection (only once marking is unlocked).
      if (canAnnotate && regionByKey.has(lower)) {
        store.setActiveRegion(regionByKey.get(lower)!);
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [schema, store, viewerRef, onSubmit, onToggleFullscreen, onToggleHelp]);

  return null;
}
