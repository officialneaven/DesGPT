import { useRef, useCallback } from 'react';
import { useBuilderCanvas } from './useBuilderCanvas';
import { useBuilderStore } from './builderStore';
import PolygonDrawingOverlay from './PolygonDrawingOverlay';
import Rulers, { RULER_SIZE } from './Rulers';
import GridOverlay from './GridOverlay';
import SmartGuides from './SmartGuides';

export default function BuilderCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const zoom = useBuilderStore((s) => s.zoom);
  const isDrawingPolygon = useBuilderStore((s) => s.isDrawingPolygon);

  useBuilderCanvas(containerRef);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    const canvas = useBuilderStore.getState().canvas;
    if (!canvas) return;
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      try {
        if (file.name.endsWith('.svg')) {
          const text = await file.text();
          const { loadSVGFromString } = await import('fabric');
          const result: any = await loadSVGFromString(text);
          const obj = result.objects?.[0] || result;
          if (obj) {
            (obj as any).id = crypto.randomUUID();
            (obj as any).name = file.name.replace(/\.[^.]+$/, '');
            const center = canvas.getCenterPoint();
            obj.set({ left: center.x, top: center.y });
            canvas.add(obj);
            canvas.setActiveObject(obj);
          }
          canvas.requestRenderAll();
          useBuilderStore.getState().syncLayers();
          useBuilderStore.getState().pushHistory();
        } else if (file.type.startsWith('image/')) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsDataURL(file);
          });
          const { FabricImage } = await import('fabric');
          const img = await FabricImage.fromURL(dataUrl);
          (img as any).id = crypto.randomUUID();
          (img as any).name = file.name.replace(/\.[^.]+$/, '');
          const maxDim = 300;
          if (img.width! > maxDim || img.height! > maxDim) img.scale(maxDim / Math.max(img.width!, img.height!));
          img.setCoords();
          const center = canvas.getCenterPoint();
          img.set({ left: center.x - img.getScaledWidth() / 2, top: center.y - img.getScaledHeight() / 2 });
          canvas.add(img);
          canvas.setActiveObject(img);
          canvas.requestRenderAll();
          useBuilderStore.getState().syncLayers();
          useBuilderStore.getState().pushHistory();
        }
      } catch (err) {
        console.warn('[Builder] Failed to import file:', file.name, err);
      }
    }
  }, []);

  return (
    <div className="flex-1 relative" style={{ minHeight: 0 }}>
      <Rulers />
      <GridOverlay />
      <SmartGuides />

      <div
        ref={containerRef}
        className="absolute"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          top: RULER_SIZE,
          left: RULER_SIZE,
          right: 0,
          bottom: 0,
          backgroundColor: '#1a1a25',
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        {isDrawingPolygon && <PolygonDrawingOverlay />}
      </div>

      <div className="absolute bottom-16 left-8 px-2 py-1 rounded bg-slate-800/80 text-xs text-slate-400 pointer-events-none select-none z-10">
        {Math.round(zoom * 100)}%
      </div>
    </div>
  );
}
