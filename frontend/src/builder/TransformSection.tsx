import { useEffect, useState, useCallback } from 'react';
import { useBuilderStore } from './builderStore';
import { RotateCw, Link, Unlink } from 'lucide-react';

interface Transform {
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
}

export default function TransformSection() {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const [transform, setTransform] = useState<Transform>({ left: 0, top: 0, width: 0, height: 0, angle: 0 });
  const [constrainProportions, setConstrainProportions] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1);

  const readTransform = useCallback(() => {
    if (!canvas || selectedIds.length === 0) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    const w = Math.round(obj.getScaledWidth());
    const h = Math.round(obj.getScaledHeight());
    setTransform({
      left: Math.round(obj.left || 0),
      top: Math.round(obj.top || 0),
      width: w,
      height: h,
      angle: Math.round(obj.angle || 0),
    });
    if (w > 0 && h > 0) setAspectRatio(w / h);
  }, [canvas, selectedIds]);

  useEffect(() => {
    readTransform();
    if (!canvas) return;
    canvas.on('object:modified', readTransform);
    canvas.on('object:moving', readTransform);
    canvas.on('object:scaling', readTransform);
    canvas.on('object:rotating', readTransform);
    canvas.on('selection:created', readTransform);
    canvas.on('selection:updated', readTransform);
    return () => {
      canvas.off('object:modified', readTransform);
      canvas.off('object:moving', readTransform);
      canvas.off('object:scaling', readTransform);
      canvas.off('object:rotating', readTransform);
      canvas.off('selection:created', readTransform);
      canvas.off('selection:updated', readTransform);
    };
  }, [canvas, readTransform]);

  const updateProp = (key: keyof Transform, value: number) => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    if (key === 'width') {
      obj.set('scaleX', value / (obj.width || 1));
      if (constrainProportions) {
        const newH = Math.round(value / aspectRatio);
        obj.set('scaleY', newH / (obj.height || 1));
        setTransform((prev) => ({ ...prev, width: value, height: newH }));
      } else {
        setTransform((prev) => ({ ...prev, [key]: value }));
      }
    } else if (key === 'height') {
      obj.set('scaleY', value / (obj.height || 1));
      if (constrainProportions) {
        const newW = Math.round(value * aspectRatio);
        obj.set('scaleX', newW / (obj.width || 1));
        setTransform((prev) => ({ ...prev, width: newW, height: value }));
      } else {
        setTransform((prev) => ({ ...prev, [key]: value }));
      }
    } else {
      obj.set(key, value);
      setTransform((prev) => ({ ...prev, [key]: value }));
    }
    obj.setCoords();
    canvas.requestRenderAll();
  };

  if (selectedIds.length === 0) return null;

  const inputClass =
    'w-full bg-slate-800/50 border-none rounded px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-teal-500/50 h-7';
  const labelClass = 'text-[11px] text-slate-500 w-[14px] shrink-0 select-none';

  return (
    <div className="px-3 py-2.5 space-y-3">
      {/* ---- Position section ---- */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-[1fr_28px] gap-1.5">
          {/* X and Y row */}
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center gap-1">
              <span className={labelClass}>X</span>
              <input
                type="number"
                title="Position X"
                value={transform.left}
                onChange={(e) => updateProp('left', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={inputClass}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className={labelClass}>Y</span>
              <input
                type="number"
                title="Position Y"
                value={transform.top}
                onChange={(e) => updateProp('top', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={inputClass}
              />
            </div>
          </div>
          {/* Rotation icon */}
          <button
            type="button"
            title="Rotation"
            className="flex items-center justify-center h-7 w-7 rounded bg-slate-800/50 text-slate-500 hover:text-slate-300 transition-colors"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Rotation value */}
        <div className="grid grid-cols-[1fr_28px] gap-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center gap-1">
              <span className={labelClass}>R</span>
              <input
                type="number"
                title="Rotation angle"
                value={transform.angle}
                onChange={(e) => updateProp('angle', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={inputClass}
              />
            </div>
            <div>{/* empty cell for alignment */}</div>
          </div>
          <div>{/* empty cell */}</div>
        </div>
      </div>

      {/* Thin divider between position and layout */}
      <div className="h-px bg-slate-700/50 -mx-3" />

      {/* ---- Layout section (W, H) ---- */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-[1fr_28px] gap-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center gap-1">
              <span className={labelClass}>W</span>
              <input
                type="number"
                title="Width"
                value={transform.width}
                min={1}
                onChange={(e) => updateProp('width', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={inputClass}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className={labelClass}>H</span>
              <input
                type="number"
                title="Height"
                value={transform.height}
                min={1}
                onChange={(e) => updateProp('height', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={inputClass}
              />
            </div>
          </div>
          {/* Chain link / aspect ratio lock */}
          <button
            type="button"
            title={constrainProportions ? 'Unlock proportions' : 'Lock proportions'}
            onClick={() => {
              setConstrainProportions(!constrainProportions);
              if (!constrainProportions && transform.width > 0 && transform.height > 0) {
                setAspectRatio(transform.width / transform.height);
              }
            }}
            className={`flex items-center justify-center h-7 w-7 rounded transition-colors ${
              constrainProportions
                ? 'bg-teal-500/15 text-teal-400'
                : 'bg-slate-800/50 text-slate-500 hover:text-slate-300'
            }`}
          >
            {constrainProportions ? (
              <Link className="h-3.5 w-3.5" />
            ) : (
              <Unlink className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
