import { useEffect, useState } from 'react';
import { fetchImageBlob, revokeImageBlob } from './api';

export interface LoadedImage {
  image: HTMLImageElement;
  width: number;
  height: number;
}

export interface UseImageState {
  data: LoadedImage | null;
  loading: boolean;
  error: string | null;
}

// Loads an HTMLImageElement (for Konva) via authenticated fetch — avoids relying on
// ?token= in <img src>, which some reverse proxies strip on shared hosting.
export function useImage(urlPath: string | null): UseImageState {
  const [state, setState] = useState<UseImageState>({
    data: null,
    loading: false,
    error: null,
  });

  useEffect(() => {
    if (!urlPath) {
      setState({ data: null, loading: false, error: null });
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    setState({ data: null, loading: true, error: null });

    void (async () => {
      try {
        const blob = await fetchImageBlob(urlPath);
        if (cancelled) return;

        objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Nie udalo sie zdekodowac obrazu.'));
          img.src = objectUrl!;
        });
        if (cancelled) return;

        setState({
          data: {
            image: img,
            width: img.naturalWidth || img.width || 400,
            height: img.naturalHeight || img.height || 400,
          },
          loading: false,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Nie udalo sie zaladowac obrazu.';
        setState({ data: null, loading: false, error: message });
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) revokeImageBlob(objectUrl);
    };
  }, [urlPath]);

  return state;
}
