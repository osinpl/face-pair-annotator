import { useEffect, useRef } from 'react';
import { Image as KonvaImage } from 'react-konva';
import Konva from 'konva';

interface Props {
  image: HTMLImageElement;
  width: number;
  height: number;
  brightness: number; // -1..1
  contrast: number; // -1..1
  opacity?: number;
  listening?: boolean;
}

// Konva image with brightness/contrast filters (requires caching).
export function KImage({ image, width, height, brightness, contrast, opacity = 1, listening = true }: Props) {
  const ref = useRef<Konva.Image>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.cache();
    node.getLayer()?.batchDraw();
  }, [image, width, height]);

  useEffect(() => {
    ref.current?.getLayer()?.batchDraw();
  }, [brightness, contrast, opacity]);

  return (
    <KonvaImage
      ref={ref}
      image={image}
      width={width}
      height={height}
      opacity={opacity}
      listening={listening}
      filters={[Konva.Filters.Brighten, Konva.Filters.Contrast]}
      brightness={brightness}
      contrast={contrast * 100}
    />
  );
}
