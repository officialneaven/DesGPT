import { useState, useRef, useCallback, useEffect } from 'react';
import { Plus, Minus } from 'lucide-react';
import { useBuilderStore } from './builderStore';
import { ColorPickerTrigger } from './ColorPicker';

interface GradientStop {
  offset: number;
  color: string;
}

interface Props {
  gradientType: 'linear' | 'radial';
  angle: number;
  onAngleChange: (angle: number) => void;
}

export default function GradientEditor({ gradientType, angle, onAngleChange }: Props) {
  const canvas = useBuilderStore((s) => s.canvas);
  const [stops, setStops] = useState<GradientStop[]>([
    { offset: 0, color: '#4a90d9' },
    { offset: 1, color: '#1a1a2e' },
  ]);
  const [selectedStop, setSelectedStop] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<number | null>(null);

  // Read current gradient from active object
  const readGradient = useCallback(() => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;
    const fill = obj.fill as any;
    if (fill && typeof fill === 'object' && fill.colorStops) {
      const s = fill.colorStops.map((cs: any) => ({
        offset: cs.offset,
        color: cs.color,
      }));
      if (s.length >= 2) setStops(s);
    }
  }, [canvas]);

  useEffect(() => { readGradient(); }, [readGradient]);

  // Apply gradient to canvas object
  const applyGradient = useCallback(async (newStops: GradientStop[], newAngle?: number) => {
    if (!canvas) return;
    const obj = canvas.getActiveObject();
    if (!obj) return;

    const { Gradient } = await import('fabric');
    const a = ((newAngle ?? angle) * Math.PI) / 180;
    const w = obj.width || 100;
    const h = obj.height || 100;

    const grad = new Gradient({
      type: gradientType === 'radial' ? 'radial' : 'linear',
      coords: gradientType === 'radial'
        ? { x1: w / 2, y1: h / 2, x2: w / 2, y2: h / 2, r1: 0, r2: Math.max(w, h) / 2 }
        : { x1: w / 2 - Math.cos(a) * w / 2, y1: h / 2 - Math.sin(a) * h / 2, x2: w / 2 + Math.cos(a) * w / 2, y2: h / 2 + Math.sin(a) * h / 2 },
      colorStops: newStops.map((s) => ({ offset: s.offset, color: s.color })),
    });
    obj.set('fill', grad);
    canvas.requestRenderAll();
  }, [canvas, gradientType, angle]);

  const updateStopColor = (index: number, color: string) => {
    const updated = [...stops];
    updated[index] = { ...updated[index], color };
    setStops(updated);
    applyGradient(updated);
  };

  const updateStopOffset = (index: number, offset: number) => {
    const updated = [...stops];
    updated[index] = { ...updated[index], offset: Math.max(0, Math.min(1, offset)) };
    const targetOffset = updated[index].offset;
    updated.sort((a, b) => a.offset - b.offset);
    setStops(updated);
    // Find where the stop moved to after sorting
    const newIdx = updated.findIndex((s) => s.offset === targetOffset && s.color === stops[index]?.color);
    setSelectedStop(newIdx !== -1 ? newIdx : 0);
    applyGradient(updated);
  };

  const addStop = () => {
    const mid = stops.length >= 2
      ? (stops[selectedStop]?.offset || 0 + (stops[selectedStop + 1]?.offset || 1)) / 2
      : 0.5;
    const newStop: GradientStop = { offset: Math.min(1, Math.max(0, mid + 0.1)), color: '#888888' };
    const updated = [...stops, newStop].sort((a, b) => a.offset - b.offset);
    setStops(updated);
    setSelectedStop(updated.indexOf(newStop));
    applyGradient(updated);
  };

  const removeStop = () => {
    if (stops.length <= 2) return;
    const updated = stops.filter((_, i) => i !== selectedStop);
    setStops(updated);
    setSelectedStop(Math.min(selectedStop, updated.length - 1));
    applyGradient(updated);
  };

  const handleAngle = (val: number) => {
    onAngleChange(val);
    applyGradient(stops, val);
  };

  // Mouse drag for gradient bar
  const handleBarMouseDown = (e: React.MouseEvent, index: number) => {
    e.preventDefault();
    draggingRef.current = index;
    setSelectedStop(index);
  };

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (draggingRef.current === null || !barRef.current) return;
      const rect = barRef.current.getBoundingClientRect();
      const offset = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      updateStopOffset(draggingRef.current, offset);
    };
    const handleUp = () => {
      if (draggingRef.current !== null) {
        useBuilderStore.getState().pushHistory();
        draggingRef.current = null;
      }
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [stops]);

  const gradientCss = `linear-gradient(90deg, ${stops.map((s) => `${s.color} ${(s.offset * 100).toFixed(0)}%`).join(', ')})`;

  return (
    <div className="space-y-2">
      {/* Gradient bar with draggable stops */}
      <div className="relative">
        <div
          ref={barRef}
          className="h-5 rounded border border-slate-700/50 cursor-crosshair"
          style={{ background: gradientCss }}
          onClick={(e) => {
            // Click on empty area = add stop
            const rect = barRef.current?.getBoundingClientRect();
            if (!rect) return;
            const offset = (e.clientX - rect.left) / rect.width;
            const tooClose = stops.some((s) => Math.abs(s.offset - offset) < 0.05);
            if (tooClose) return;
            const newStop: GradientStop = { offset, color: '#888888' };
            const updated = [...stops, newStop].sort((a, b) => a.offset - b.offset);
            setStops(updated);
            setSelectedStop(updated.indexOf(newStop));
            applyGradient(updated);
          }}
        />
        {/* Stop handles */}
        {stops.map((stop, i) => (
          <div
            key={i}
            onMouseDown={(e) => handleBarMouseDown(e, i)}
            className={`absolute top-4 w-3 h-3 rounded-full border-2 cursor-grab -translate-x-1/2 ${
              i === selectedStop ? 'border-teal-400 ring-1 ring-teal-400/30' : 'border-slate-400'
            }`}
            style={{
              left: `${stop.offset * 100}%`,
              backgroundColor: stop.color,
            }}
          />
        ))}
      </div>

      {/* Selected stop controls */}
      <div className="flex items-center gap-1.5">
        <ColorPickerTrigger
          color={stops[selectedStop]?.color || '#888888'}
          onChange={(c) => { updateStopColor(selectedStop, c); useBuilderStore.getState().pushHistory(); }}
          size={24}
        />
        <input
          type="text"
          title="Stop color hex"
          value={(stops[selectedStop]?.color || '').replace('#', '').toUpperCase()}
          onChange={(e) => {
            const v = e.target.value.replace('#', '');
            if (/^[0-9A-Fa-f]{0,6}$/.test(v)) updateStopColor(selectedStop, '#' + v);
          }}
          onBlur={() => useBuilderStore.getState().pushHistory()}
          className="bg-slate-800/50 border-none rounded px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-teal-500/50 h-7 flex-1 min-w-0"
        />
        <input
          type="number"
          title="Stop position %"
          value={Math.round((stops[selectedStop]?.offset || 0) * 100)}
          min={0}
          max={100}
          onChange={(e) => updateStopOffset(selectedStop, Number(e.target.value) / 100)}
          onBlur={() => useBuilderStore.getState().pushHistory()}
          className="bg-slate-800/50 border-none rounded px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-teal-500/50 h-7 w-12 text-right"
        />
        <span className="text-[10px] text-slate-500">%</span>
      </div>

      {/* Angle + add/remove */}
      <div className="flex items-center gap-1.5">
        {gradientType === 'linear' && (
          <>
            <span className="text-[10px] text-slate-500 shrink-0">Angle</span>
            <input
              type="range"
              title="Gradient angle"
              min={0}
              max={360}
              value={angle}
              onChange={(e) => handleAngle(Number(e.target.value))}
              onMouseUp={() => useBuilderStore.getState().pushHistory()}
              className="flex-1 accent-teal-500 h-1"
            />
            <span className="text-[10px] text-slate-400 w-7 text-right">{angle}°</span>
          </>
        )}
        <button type="button" title="Add stop" onClick={addStop}
          className="flex items-center justify-center h-5 w-5 rounded text-slate-500 hover:text-teal-400 transition-colors">
          <Plus className="h-3 w-3" />
        </button>
        <button type="button" title="Remove stop" onClick={removeStop} disabled={stops.length <= 2}
          className="flex items-center justify-center h-5 w-5 rounded text-slate-500 hover:text-red-400 disabled:opacity-30 transition-colors">
          <Minus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
