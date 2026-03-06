import { useBuilderStore } from './builderStore';
import { RULER_SIZE } from './Rulers';

export default function GridOverlay() {
  const snapConfig = useBuilderStore((s) => s.snapConfig);
  const canvas = useBuilderStore((s) => s.canvas);
  const zoom = useBuilderStore((s) => s.zoom);

  if (!snapConfig.showGrid || !canvas) return null;

  const vpt = canvas.viewportTransform;
  if (!vpt) return null;

  const offsetX = vpt[4];
  const offsetY = vpt[5];
  const z = vpt[0];
  const gridSize = snapConfig.gridSize * z;

  // Calculate grid offset to align with scene coordinates
  const gridOffsetX = (offsetX % gridSize);
  const gridOffsetY = (offsetY % gridSize);

  return (
    <div
      className="absolute pointer-events-none z-[1]"
      style={{
        top: RULER_SIZE,
        left: RULER_SIZE,
        right: 0,
        bottom: 0,
        backgroundImage: `
          linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)
        `,
        backgroundSize: `${gridSize}px ${gridSize}px`,
        backgroundPosition: `${gridOffsetX}px ${gridOffsetY}px`,
      }}
    />
  );
}
