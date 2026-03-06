import { useEffect, useState, useCallback } from 'react';
import { useBuilderStore } from './builderStore';

interface ShadowState {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

const BLEND_MODES = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
] as const;

type BlendMode = (typeof BLEND_MODES)[number];

export default function ShadowSection() {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const [shadow, setShadow] = useState<ShadowState>({
    enabled: false,
    color: '#000000',
    blur: 10,
    offsetX: 4,
    offsetY: 4,
  });
  const [blendMode, setBlendMode] = useState<BlendMode>('normal');

  const read = useCallback(() => {
    if (!canvas || selectedIds.length === 0) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;

    const s = obj.shadow as any;
    if (s && typeof s === 'object') {
      setShadow({
        enabled: true,
        color: s.color || '#000000',
        blur: s.blur ?? 10,
        offsetX: s.offsetX ?? 0,
        offsetY: s.offsetY ?? 0,
      });
    } else {
      setShadow((prev) => ({ ...prev, enabled: false }));
    }

    setBlendMode(((obj as any).globalCompositeOperation as BlendMode) || 'normal');
  }, [canvas, selectedIds]);

  useEffect(() => {
    read();
    if (!canvas) return;
    canvas.on('object:modified', read);
    canvas.on('selection:created', read);
    canvas.on('selection:updated', read);
    return () => {
      canvas.off('object:modified', read);
      canvas.off('selection:created', read);
      canvas.off('selection:updated', read);
    };
  }, [canvas, read]);

  const applyShadow = (next: ShadowState) => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;

    if (!next.enabled) {
      obj.set('shadow', null);
      canvas.requestRenderAll();
    } else {
      import('fabric').then(({ Shadow }) => {
        obj.set(
          'shadow',
          new Shadow({
            color: next.color,
            blur: next.blur,
            offsetX: next.offsetX,
            offsetY: next.offsetY,
          }),
        );
        canvas.requestRenderAll();
      });
    }
    setShadow(next);
  };

  const updateShadowField = (key: keyof Omit<ShadowState, 'enabled'>, value: string | number) => {
    const next = { ...shadow, [key]: value };
    applyShadow(next);
  };

  const toggleShadow = () => {
    const next = { ...shadow, enabled: !shadow.enabled };
    applyShadow(next);
    useBuilderStore.getState().pushHistory();
  };

  const applyBlendMode = (value: BlendMode) => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    (obj as any).set('globalCompositeOperation', value);
    canvas.requestRenderAll();
    setBlendMode(value);
    useBuilderStore.getState().pushHistory();
  };

  // Only render when there is a selected object
  if (selectedIds.length === 0) return null;
  const obj = canvas?.getActiveObject();
  if (!obj) return null;

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Effects</h3>

      {/* Drop Shadow toggle */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-10 shrink-0">Shadow</span>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={shadow.enabled}
            onChange={toggleShadow}
            className="accent-teal-500"
          />
          <span className="text-xs text-slate-400">Drop Shadow</span>
        </label>
      </div>

      {shadow.enabled && (
        <>
          {/* Shadow Color */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 w-10 shrink-0">Color</span>
            <input
              type="color"
              value={shadow.color}
              onChange={(e) => updateShadowField('color', e.target.value)}
              onBlur={() => useBuilderStore.getState().pushHistory()}
              className="h-7 w-7 rounded border border-slate-700/50 cursor-pointer bg-transparent"
            />
            <input
              type="text"
              value={shadow.color}
              onChange={(e) => updateShadowField('color', e.target.value)}
              onBlur={() => useBuilderStore.getState().pushHistory()}
              className="flex-1 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
            />
          </div>

          {/* Blur */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 w-10 shrink-0">Blur</span>
            <input
              type="range"
              min={0}
              max={50}
              value={shadow.blur}
              onChange={(e) => updateShadowField('blur', Number(e.target.value))}
              onMouseUp={() => useBuilderStore.getState().pushHistory()}
              className="flex-1"
            />
            <input
              type="number"
              min={0}
              max={50}
              value={shadow.blur}
              onChange={(e) => updateShadowField('blur', Number(e.target.value))}
              onBlur={() => useBuilderStore.getState().pushHistory()}
              className="w-14 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
            />
          </div>

          {/* Offset X */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 w-10 shrink-0">Off X</span>
            <input
              type="range"
              min={-50}
              max={50}
              value={shadow.offsetX}
              onChange={(e) => updateShadowField('offsetX', Number(e.target.value))}
              onMouseUp={() => useBuilderStore.getState().pushHistory()}
              className="flex-1"
            />
            <input
              type="number"
              min={-50}
              max={50}
              value={shadow.offsetX}
              onChange={(e) => updateShadowField('offsetX', Number(e.target.value))}
              onBlur={() => useBuilderStore.getState().pushHistory()}
              className="w-14 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
            />
          </div>

          {/* Offset Y */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 w-10 shrink-0">Off Y</span>
            <input
              type="range"
              min={-50}
              max={50}
              value={shadow.offsetY}
              onChange={(e) => updateShadowField('offsetY', Number(e.target.value))}
              onMouseUp={() => useBuilderStore.getState().pushHistory()}
              className="flex-1"
            />
            <input
              type="number"
              min={-50}
              max={50}
              value={shadow.offsetY}
              onChange={(e) => updateShadowField('offsetY', Number(e.target.value))}
              onBlur={() => useBuilderStore.getState().pushHistory()}
              className="w-14 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
            />
          </div>
        </>
      )}

      {/* Blend Mode */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-10 shrink-0">Blend</span>
        <select
          value={blendMode}
          onChange={(e) => applyBlendMode(e.target.value as BlendMode)}
          className="flex-1 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
        >
          {BLEND_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
