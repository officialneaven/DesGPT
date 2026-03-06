import { useBuilderStore } from './builderStore';
import { BUILDER_PAPER_SIZES, MM_TO_PX } from './builder.types';
import type { PaperSize } from './builder.types';

export default function PaperSizeSelector() {
  const paperSize = useBuilderStore((s) => s.paperSize);
  const setPaperSize = useBuilderStore((s) => s.setPaperSize);
  const canvas = useBuilderStore((s) => s.canvas);

  const handleChange = (key: string) => {
    const ps = BUILDER_PAPER_SIZES.find((p) => p.key === key);
    if (!ps) return;
    setPaperSize(ps);
    updatePaperRect(ps);
  };

  const updatePaperRect = (ps: PaperSize) => {
    if (!canvas) return;
    const paperObj = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
    if (!paperObj) return;
    const w = ps.widthMm * MM_TO_PX;
    const h = ps.heightMm * MM_TO_PX;
    paperObj.set({
      width: w,
      height: h,
      left: (canvas.getWidth() - w) / 2,
      top: (canvas.getHeight() - h) / 2,
    });
    paperObj.setCoords();
    canvas.requestRenderAll();
  };

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Paper Size</h3>
      <select
        value={paperSize.key}
        onChange={(e) => handleChange(e.target.value)}
        className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1.5 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
      >
        {BUILDER_PAPER_SIZES.map((ps) => (
          <option key={ps.key} value={ps.key}>
            {ps.label} ({ps.widthMm}x{ps.heightMm}mm)
          </option>
        ))}
      </select>

      {/* Custom size inputs */}
      {paperSize.key === 'custom' && (
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-[10px] text-slate-500">W (mm)</label>
            <input
              type="number"
              value={paperSize.widthMm}
              min={50}
              max={1000}
              onChange={(e) => {
                const ps = { ...paperSize, widthMm: Number(e.target.value) };
                setPaperSize(ps);
                updatePaperRect(ps);
              }}
              className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
            />
          </div>
          <div className="flex-1">
            <label className="text-[10px] text-slate-500">H (mm)</label>
            <input
              type="number"
              value={paperSize.heightMm}
              min={50}
              max={1000}
              onChange={(e) => {
                const ps = { ...paperSize, heightMm: Number(e.target.value) };
                setPaperSize(ps);
                updatePaperRect(ps);
              }}
              className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
