import { useEffect, useState, useCallback, useMemo } from 'react';
import { useBuilderStore } from './builderStore';
import { Eye, EyeOff, Plus, Minus } from 'lucide-react';
import GradientEditor from './GradientEditor';
import { ColorPickerTrigger } from './ColorPicker';

/** Extract unique fill/stroke colors from all canvas objects */
function usePageColors(): string[] {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  return useMemo(() => {
    if (!canvas) return [];
    const colors = new Set<string>();
    for (const obj of canvas.getObjects()) {
      if ((obj as any).id?.startsWith('__')) continue;
      const fill = obj.fill;
      if (typeof fill === 'string' && fill !== 'transparent' && fill.startsWith('#')) colors.add(fill.toLowerCase());
      const stroke = obj.stroke;
      if (typeof stroke === 'string' && stroke !== '' && stroke.startsWith('#')) colors.add(stroke.toLowerCase());
    }
    return Array.from(colors);
  }, [canvas, selectedIds]);
}

interface Appearance {
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  rx: number;
  strokeDashArray: string;
}

type StrokePosition = 'inside' | 'center' | 'outside';

export default function AppearanceSection() {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const [appearance, setAppearance] = useState<Appearance>({
    fill: '#4a90d9', stroke: '', strokeWidth: 0, opacity: 1, rx: 0, strokeDashArray: '',
  });
  const [gradientType, setGradientType] = useState<'solid' | 'linear' | 'radial'>('solid');
  const [fillVisible, setFillVisible] = useState(true);
  const [fillEnabled, setFillEnabled] = useState(true);
  const [strokeVisible, setStrokeVisible] = useState(true);
  const [strokeEnabled, setStrokeEnabled] = useState(false);
  const [strokePosition, setStrokePosition] = useState<StrokePosition>('center');
  const [gradientAngle, setGradientAngle] = useState(0);

  const read = useCallback(() => {
    if (!canvas || selectedIds.length === 0) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;

    const fill = obj.fill;
    if (fill && typeof fill === 'object' && 'type' in fill) {
      setGradientType(fill.type === 'radial' ? 'radial' : 'linear');
    } else {
      setGradientType('solid');
    }

    const strokeW = obj.strokeWidth || 0;
    setStrokeEnabled(strokeW > 0 && !!obj.stroke);

    setAppearance({
      fill: (typeof fill === 'string' ? fill : '#4a90d9') || '#4a90d9',
      stroke: (obj.stroke as string) || '#000000',
      strokeWidth: strokeW,
      opacity: obj.opacity ?? 1,
      rx: Math.round((obj as any).rx || 0),
      strokeDashArray: (obj as any).strokeDashArray ? (obj as any).strokeDashArray.join(',') : '',
    });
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

  const update = (key: keyof Appearance, value: string | number) => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    if (key === 'rx') {
      // Clamp to half the smallest dimension to prevent distorted corners
      const maxR = Math.min((obj.width || 0) / 2, (obj.height || 0) / 2);
      const clamped = Math.max(0, Math.min(Number(value), maxR));
      value = clamped;
      obj.set({ rx: clamped, ry: clamped } as any);
    } else if (key === 'strokeDashArray') {
      const arr = String(value).split(',').map(Number).filter((n) => !isNaN(n) && n > 0);
      (obj as any).strokeDashArray = arr.length > 0 ? arr : null;
    } else {
      obj.set(key as string, value);
    }
    obj.setCoords();
    canvas.requestRenderAll();
    setAppearance((prev) => ({ ...prev, [key]: value }));
  };

  const applyGradient = async (type: 'solid' | 'linear' | 'radial') => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    setGradientType(type);

    if (type === 'solid') {
      obj.set('fill', appearance.fill);
    } else {
      const { Gradient } = await import('fabric');
      const grad = new Gradient({
        type: type === 'radial' ? 'radial' : 'linear',
        coords: type === 'radial'
          ? { x1: obj.width! / 2, y1: obj.height! / 2, x2: obj.width! / 2, y2: obj.height! / 2, r1: 0, r2: obj.width! / 2 }
          : { x1: 0, y1: 0, x2: obj.width!, y2: 0 },
        colorStops: [
          { offset: 0, color: appearance.fill || '#4a90d9' },
          { offset: 1, color: '#1a1a2e' },
        ],
      });
      obj.set('fill', grad);
    }
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const toggleFill = () => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    if (fillEnabled) {
      obj.set('fill', 'transparent');
      setFillEnabled(false);
    } else {
      obj.set('fill', appearance.fill || '#4a90d9');
      setFillEnabled(true);
    }
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const removeFill = () => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    obj.set('fill', 'transparent');
    setFillEnabled(false);
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const addStroke = () => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    obj.set('stroke', appearance.stroke || '#000000');
    obj.set('strokeWidth', appearance.strokeWidth || 1);
    setStrokeEnabled(true);
    setAppearance((prev) => ({ ...prev, strokeWidth: prev.strokeWidth || 1 }));
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const removeStroke = () => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    obj.set('stroke', '');
    obj.set('strokeWidth', 0);
    setStrokeEnabled(false);
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const toggleStrokeVisibility = () => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    if (strokeVisible) {
      obj.set('strokeWidth', 0);
    } else {
      obj.set('strokeWidth', appearance.strokeWidth || 1);
    }
    setStrokeVisible(!strokeVisible);
    canvas.requestRenderAll();
  };

  // Helper to strip # and display hex
  const hexDisplay = (color: string) => color.replace('#', '').toUpperCase();
  const opacityPercent = Math.round(appearance.opacity * 100);

  const pageColors = usePageColors();

  const obj = canvas?.getActiveObject();
  if (!obj || selectedIds.length === 0) return null;
  const isText = (obj.type || '').includes('text');

  const inputClass =
    'bg-slate-800/50 border-none rounded px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-teal-500/50 h-7';
  const sectionHeaderClass =
    'flex items-center justify-between py-1';
  const sectionLabelClass = 'text-[11px] font-medium text-slate-300 select-none';
  const iconBtnClass =
    'flex items-center justify-center h-5 w-5 rounded text-slate-500 hover:text-slate-300 transition-colors';

  return (
    <div className="space-y-0">
      {/* ============ Opacity + Corner Radius ============ */}
      <div className="px-3 py-2.5 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-500 w-9 shrink-0 select-none">Opacity</span>
            <input
              type="number"
              title="Opacity percentage"
              value={opacityPercent}
              min={0}
              max={100}
              onChange={(e) => update('opacity', Number(e.target.value) / 100)}
              onBlur={() => useBuilderStore.getState().pushHistory()}
              className={`${inputClass} w-full`}
            />
          </div>
          {obj.type === 'rect' && (
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500 shrink-0 select-none">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="inline-block">
                  <path d="M1 4V1h3M8 1h3v3M11 8v3H8M4 11H1V8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </span>
              <input
                type="number"
                title="Corner radius"
                value={appearance.rx}
                min={0}
                onChange={(e) => update('rx', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={`${inputClass} w-full`}
              />
            </div>
          )}
        </div>
      </div>

      <div className="h-px bg-slate-700/50" />

      {/* ============ Fill Section ============ */}
      {!isText && (
        <>
          <div className="px-3 py-2.5 space-y-2">
            {/* Section header */}
            <div className={sectionHeaderClass}>
              <span className={sectionLabelClass}>Fill</span>
              <div className="flex items-center gap-0.5">
                {/* Gradient type buttons */}
                {(['solid', 'linear', 'radial'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    title={`${t} fill`}
                    onClick={() => applyGradient(t)}
                    className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                      gradientType === t
                        ? 'bg-teal-500/15 text-teal-400'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {t === 'solid' ? 'S' : t === 'linear' ? 'L' : 'R'}
                  </button>
                ))}
                <button type="button" title={fillVisible ? 'Hide fill' : 'Show fill'} onClick={() => { setFillVisible(!fillVisible); toggleFill(); }} className={iconBtnClass}>
                  {fillVisible && fillEnabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                </button>
                <button type="button" title="Remove fill" onClick={removeFill} className={iconBtnClass}>
                  <Minus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {fillEnabled && (
              <>
                {/* Color swatch + hex + opacity row */}
                <div className="flex items-center gap-1.5">
                  <ColorPickerTrigger
                    color={appearance.fill}
                    opacity={appearance.opacity}
                    onChange={(c, a) => {
                      update('fill', c);
                      update('opacity', a);
                    }}
                    pageColors={pageColors}
                    size={24}
                  />
                  {/* Hex input */}
                  <input
                    type="text"
                    title="Fill color hex"
                    value={hexDisplay(appearance.fill)}
                    onChange={(e) => {
                      const val = e.target.value.replace('#', '');
                      if (/^[0-9A-Fa-f]{0,6}$/.test(val)) {
                        update('fill', '#' + val);
                      }
                    }}
                    onBlur={() => useBuilderStore.getState().pushHistory()}
                    className={`${inputClass} flex-1 min-w-0`}
                  />
                  {/* Opacity for fill */}
                  <div className="flex items-center shrink-0">
                    <input
                      type="number"
                      title="Fill opacity"
                      value={opacityPercent}
                      min={0}
                      max={100}
                      onChange={(e) => update('opacity', Number(e.target.value) / 100)}
                      onBlur={() => useBuilderStore.getState().pushHistory()}
                      className={`${inputClass} w-12 text-right`}
                    />
                    <span className="text-[10px] text-slate-500 ml-0.5">%</span>
                  </div>
                </div>

                {/* Gradient stops editor */}
                {gradientType !== 'solid' && (
                  <GradientEditor
                    gradientType={gradientType}
                    angle={gradientAngle}
                    onAngleChange={setGradientAngle}
                  />
                )}
              </>
            )}
          </div>

          <div className="h-px bg-slate-700/50" />
        </>
      )}

      {/* ============ Stroke Section ============ */}
      <div className="px-3 py-2.5 space-y-2">
        {/* Section header */}
        <div className={sectionHeaderClass}>
          <span className={sectionLabelClass}>Stroke</span>
          <div className="flex items-center gap-0.5">
            {strokeEnabled ? (
              <>
                <button type="button" title={strokeVisible ? 'Hide stroke' : 'Show stroke'} onClick={toggleStrokeVisibility} className={iconBtnClass}>
                  {strokeVisible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                </button>
                <button type="button" title="Remove stroke" onClick={removeStroke} className={iconBtnClass}>
                  <Minus className="h-3 w-3" />
                </button>
              </>
            ) : (
              <button type="button" title="Add stroke" onClick={addStroke} className={iconBtnClass}>
                <Plus className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {strokeEnabled && (
          <>
            {/* Stroke color + hex + opacity */}
            <div className="flex items-center gap-1.5">
              <ColorPickerTrigger
                color={appearance.stroke || '#000000'}
                onChange={(c) => { update('stroke', c); useBuilderStore.getState().pushHistory(); }}
                pageColors={pageColors}
                size={24}
              />
              <input
                type="text"
                title="Stroke color hex"
                value={hexDisplay(appearance.stroke || '#000000')}
                onChange={(e) => {
                  const val = e.target.value.replace('#', '');
                  if (/^[0-9A-Fa-f]{0,6}$/.test(val)) {
                    update('stroke', '#' + val);
                  }
                }}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={`${inputClass} flex-1 min-w-0`}
              />
              <span className="text-[10px] text-slate-500">100%</span>
            </div>

            {/* Stroke position + width row */}
            <div className="flex items-center gap-1.5">
              <select
                title="Stroke position"
                value={strokePosition}
                onChange={(e) => setStrokePosition(e.target.value as StrokePosition)}
                className={`${inputClass} flex-1`}
              >
                <option value="inside">Inside</option>
                <option value="center">Center</option>
                <option value="outside">Outside</option>
              </select>
              <input
                type="number"
                title="Stroke width"
                value={appearance.strokeWidth}
                min={0}
                max={50}
                onChange={(e) => update('strokeWidth', Number(e.target.value))}
                onBlur={() => useBuilderStore.getState().pushHistory()}
                className={`${inputClass} w-14`}
              />
            </div>

            {/* Stroke dash */}
            <div className="flex items-center gap-1.5">
              <select
                title="Stroke style"
                value={appearance.strokeDashArray}
                onChange={(e) => { update('strokeDashArray', e.target.value); useBuilderStore.getState().pushHistory(); }}
                className={`${inputClass} flex-1`}
              >
                <option value="">Solid</option>
                <option value="5,5">Dashed</option>
                <option value="2,2">Dotted</option>
                <option value="10,5,2,5">Dash-Dot</option>
              </select>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
