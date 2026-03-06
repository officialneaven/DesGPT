import { Star, Triangle, Diamond, Heart, Pentagon, ArrowRight, MessageSquare, Octagon } from 'lucide-react';
import { useBuilderStore } from './builderStore';
import type { Point as FPoint } from 'fabric';

interface ShapePreset {
  name: string;
  icon: typeof Star;
  // Points as percentages [0-100] that get scaled to actual size
  points: Array<{ x: number; y: number }>;
}

const PRESETS: ShapePreset[] = [
  {
    name: 'Star',
    icon: Star,
    points: (() => {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 2) * -1 + (Math.PI / 5) * i;
        const r = i % 2 === 0 ? 50 : 20;
        pts.push({ x: 50 + r * Math.cos(angle), y: 50 + r * Math.sin(angle) });
      }
      return pts;
    })(),
  },
  {
    name: 'Triangle',
    icon: Triangle,
    points: [{ x: 50, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }],
  },
  {
    name: 'Diamond',
    icon: Diamond,
    points: [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }],
  },
  {
    name: 'Pentagon',
    icon: Pentagon,
    points: (() => {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < 5; i++) {
        const angle = (Math.PI / 2) * -1 + (2 * Math.PI / 5) * i;
        pts.push({ x: 50 + 50 * Math.cos(angle), y: 50 + 50 * Math.sin(angle) });
      }
      return pts;
    })(),
  },
  {
    name: 'Hexagon',
    icon: Octagon,
    points: (() => {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < 6; i++) {
        const angle = (2 * Math.PI / 6) * i;
        pts.push({ x: 50 + 50 * Math.cos(angle), y: 50 + 50 * Math.sin(angle) });
      }
      return pts;
    })(),
  },
  {
    name: 'Arrow Right',
    icon: ArrowRight,
    points: [
      { x: 0, y: 25 }, { x: 60, y: 25 }, { x: 60, y: 0 },
      { x: 100, y: 50 }, { x: 60, y: 100 }, { x: 60, y: 75 }, { x: 0, y: 75 },
    ],
  },
  {
    name: 'Callout',
    icon: MessageSquare,
    points: [
      { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 70 },
      { x: 35, y: 70 }, { x: 15, y: 100 }, { x: 25, y: 70 }, { x: 0, y: 70 },
    ],
  },
  {
    name: 'Heart',
    icon: Heart,
    points: (() => {
      // Approximate heart shape with polygon points
      const pts: Array<{ x: number; y: number }> = [];
      const steps = 30;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * 2 * Math.PI;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        pts.push({ x: (x + 16) / 32 * 100, y: (y + 16) / 32 * 100 });
      }
      return pts;
    })(),
  },
];

export default function ShapePresets() {
  const canvas = useBuilderStore((s) => s.canvas);

  const addPreset = async (preset: ShapePreset) => {
    if (!canvas) return;
    const { Polygon, Point } = await import('fabric');

    const size = 120;
    const points: FPoint[] = preset.points.map(
      (p) => new Point(p.x / 100 * size, p.y / 100 * size)
    );

    const poly = new Polygon(points, {
      fill: '#6c5ce7',
      stroke: '#5a4bd1',
      strokeWidth: 1,
      opacity: 0.9,
    });

    const center = canvas.getCenterPoint();
    poly.set({ left: center.x - size / 2, top: center.y - size / 2 });
    (poly as any).id = crypto.randomUUID();
    (poly as any).name = preset.name;
    canvas.add(poly);
    canvas.setActiveObject(poly);
    canvas.requestRenderAll();
    useBuilderStore.getState().syncLayers();
    useBuilderStore.getState().pushHistory();
    useBuilderStore.getState().setActiveTool('select');
  };

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Shape Presets</h3>
      <div className="grid grid-cols-4 gap-1">
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            title={preset.name}
            onClick={() => addPreset(preset)}
            className="flex flex-col items-center gap-1 py-2 rounded bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-teal-400 hover:border-teal-500/30 transition-all"
          >
            <preset.icon className="h-4 w-4" />
            <span className="text-[9px]">{preset.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
