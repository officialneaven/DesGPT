import { useEffect, useState, useCallback } from 'react';
import { useBuilderStore } from './builderStore';

interface FilterValues {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  grayscale: boolean;
  sepia: boolean;
  invert: boolean;
}

const DEFAULT_FILTERS: FilterValues = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  blur: 0,
  grayscale: false,
  sepia: false,
  invert: false,
};

export default function FiltersSection() {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const [filterValues, setFilterValues] = useState<FilterValues>(DEFAULT_FILTERS);

  const readFilters = useCallback(() => {
    if (!canvas || selectedIds.length === 0) return;
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;

    const img = obj as any;
    const currentFilters = img.filters || [];
    const values: FilterValues = { ...DEFAULT_FILTERS };

    for (const f of currentFilters) {
      if (!f) continue;
      const type = f.type || f.constructor?.name || '';
      switch (type) {
        case 'Brightness':
          values.brightness = f.brightness ?? 0;
          break;
        case 'Contrast':
          values.contrast = f.contrast ?? 0;
          break;
        case 'Saturation':
          values.saturation = f.saturation ?? 0;
          break;
        case 'Blur':
          values.blur = f.blur ?? 0;
          break;
        case 'Grayscale':
          values.grayscale = true;
          break;
        case 'Sepia':
          values.sepia = true;
          break;
        case 'Invert':
          values.invert = true;
          break;
      }
    }

    setFilterValues(values);
  }, [canvas, selectedIds]);

  useEffect(() => {
    readFilters();
    if (!canvas) return;
    canvas.on('object:modified', readFilters);
    canvas.on('selection:created', readFilters);
    canvas.on('selection:updated', readFilters);
    return () => {
      canvas.off('object:modified', readFilters);
      canvas.off('selection:created', readFilters);
      canvas.off('selection:updated', readFilters);
    };
  }, [canvas, readFilters]);

  const applyFilters = useCallback(
    (values: FilterValues) => {
      if (!canvas) return;
      const obj = canvas.getActiveObject();
      if (!obj || obj.type !== 'image') return;

      import('fabric').then(({ filters }) => {
        const img = obj as any;
        img.filters = [];
        if (values.brightness !== 0)
          img.filters.push(new filters.Brightness({ brightness: values.brightness }));
        if (values.contrast !== 0)
          img.filters.push(new filters.Contrast({ contrast: values.contrast }));
        if (values.saturation !== 0)
          img.filters.push(new filters.Saturation({ saturation: values.saturation }));
        if (values.blur > 0)
          img.filters.push(new filters.Blur({ blur: values.blur }));
        if (values.grayscale)
          img.filters.push(new filters.Grayscale());
        if (values.sepia)
          img.filters.push(new (filters as any).Sepia());
        if (values.invert)
          img.filters.push(new filters.Invert());
        img.applyFilters();
        canvas.requestRenderAll();
      });
    },
    [canvas],
  );

  const updateSlider = (key: keyof FilterValues, value: number) => {
    const next = { ...filterValues, [key]: value };
    setFilterValues(next);
    applyFilters(next);
  };

  const toggleFilter = (key: 'grayscale' | 'sepia' | 'invert') => {
    const next = { ...filterValues, [key]: !filterValues[key] };
    setFilterValues(next);
    applyFilters(next);
    useBuilderStore.getState().pushHistory();
  };

  // Only show when selected object is an image
  const obj = canvas?.getActiveObject();
  if (!obj || obj.type !== 'image' || selectedIds.length === 0) return null;

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Filters</h3>

      {/* Brightness */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-10 shrink-0">Bright</span>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={filterValues.brightness}
          onChange={(e) => updateSlider('brightness', Number(e.target.value))}
          onMouseUp={() => useBuilderStore.getState().pushHistory()}
          className="flex-1"
        />
        <span className="text-xs text-slate-400 w-8 text-right">
          {filterValues.brightness.toFixed(2)}
        </span>
      </div>

      {/* Contrast */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-10 shrink-0">Contra</span>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={filterValues.contrast}
          onChange={(e) => updateSlider('contrast', Number(e.target.value))}
          onMouseUp={() => useBuilderStore.getState().pushHistory()}
          className="flex-1"
        />
        <span className="text-xs text-slate-400 w-8 text-right">
          {filterValues.contrast.toFixed(2)}
        </span>
      </div>

      {/* Saturation */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-10 shrink-0">Satur</span>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={filterValues.saturation}
          onChange={(e) => updateSlider('saturation', Number(e.target.value))}
          onMouseUp={() => useBuilderStore.getState().pushHistory()}
          className="flex-1"
        />
        <span className="text-xs text-slate-400 w-8 text-right">
          {filterValues.saturation.toFixed(2)}
        </span>
      </div>

      {/* Blur */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-slate-500 w-10 shrink-0">Blur</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={filterValues.blur}
          onChange={(e) => updateSlider('blur', Number(e.target.value))}
          onMouseUp={() => useBuilderStore.getState().pushHistory()}
          className="flex-1"
        />
        <span className="text-xs text-slate-400 w-8 text-right">
          {filterValues.blur.toFixed(2)}
        </span>
      </div>

      {/* Toggle Filters */}
      <div className="flex items-center gap-3 pt-1">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={filterValues.grayscale}
            onChange={() => toggleFilter('grayscale')}
            className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800/50 text-teal-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
          />
          <span className="text-[10px] text-slate-400">Gray</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={filterValues.sepia}
            onChange={() => toggleFilter('sepia')}
            className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800/50 text-teal-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
          />
          <span className="text-[10px] text-slate-400">Sepia</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={filterValues.invert}
            onChange={() => toggleFilter('invert')}
            className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800/50 text-teal-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
          />
          <span className="text-[10px] text-slate-400">Invert</span>
        </label>
      </div>
    </div>
  );
}
