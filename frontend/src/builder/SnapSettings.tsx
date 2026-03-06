import { useBuilderStore } from './builderStore';

export default function SnapSettings() {
  const snapConfig = useBuilderStore((s) => s.snapConfig);
  const setSnapConfig = useBuilderStore((s) => s.setSnapConfig);

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Grid & Snap</h3>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={snapConfig.enabled}
          onChange={(e) => setSnapConfig({ enabled: e.target.checked })}
          className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500/30"
        />
        <span className="text-xs text-slate-300">Enable Snap</span>
      </label>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={snapConfig.showGrid}
          onChange={(e) => setSnapConfig({ showGrid: e.target.checked })}
          className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500/30"
        />
        <span className="text-xs text-slate-300">Show Grid</span>
      </label>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={snapConfig.snapToObjects}
          onChange={(e) => setSnapConfig({ snapToObjects: e.target.checked })}
          className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500/30"
        />
        <span className="text-xs text-slate-300">Snap to Objects</span>
      </label>

      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-14 shrink-0">Grid Size</span>
        <input
          type="number"
          title="Grid size in pixels"
          value={snapConfig.gridSize}
          min={1}
          max={100}
          onChange={(e) => setSnapConfig({ gridSize: Number(e.target.value) })}
          className="w-16 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
        />
        <span className="text-[10px] text-slate-500">px</span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-14 shrink-0">Threshold</span>
        <input
          type="number"
          title="Snap threshold in pixels"
          value={snapConfig.snapThreshold}
          min={1}
          max={50}
          onChange={(e) => setSnapConfig({ snapThreshold: Number(e.target.value) })}
          className="w-16 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none"
        />
        <span className="text-[10px] text-slate-500">px</span>
      </div>
    </div>
  );
}
