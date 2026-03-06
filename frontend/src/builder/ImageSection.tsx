import { useState, useCallback, useEffect } from 'react';
import { Crop, Maximize, Minimize, RotateCcw } from 'lucide-react';
import { useBuilderStore } from './builderStore';

export default function ImageSection() {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const openAIModal = useBuilderStore((s) => s.openAIModal);

  const [cropActive, setCropActive] = useState(false);
  const [cropValues, setCropValues] = useState({ top: 0, left: 0, width: 100, height: 100 });

  const obj = canvas?.getActiveObject();
  const isImage = obj && obj.type === 'image' && selectedIds.length > 0;

  // Read crop values from clipPath
  const readCrop = useCallback(() => {
    if (!obj || obj.type !== 'image') return;
    const clip = obj.clipPath as any;
    if (clip) {
      const imgW = (obj as any).width || 1;
      const imgH = (obj as any).height || 1;
      setCropValues({
        left: Math.round(((clip.left || 0) + imgW / 2) / imgW * 100),
        top: Math.round(((clip.top || 0) + imgH / 2) / imgH * 100),
        width: Math.round((clip.width || imgW) / imgW * 100),
        height: Math.round((clip.height || imgH) / imgH * 100),
      });
      setCropActive(true);
    } else {
      setCropValues({ top: 0, left: 0, width: 100, height: 100 });
      setCropActive(false);
    }
  }, [obj]);

  useEffect(() => { readCrop(); }, [readCrop, selectedIds]);

  if (!isImage) return null;

  const handleReplace = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file || !canvas) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const { FabricImage } = await import('fabric');
        const newImg = await FabricImage.fromURL(reader.result as string);
        newImg.set({
          left: obj.left,
          top: obj.top,
          scaleX: obj.getScaledWidth() / (newImg.width || 1),
          scaleY: obj.getScaledHeight() / (newImg.height || 1),
          angle: obj.angle,
        });
        (newImg as any).id = (obj as any).id;
        (newImg as any).name = file.name.replace(/\.[^.]+$/, '');
        canvas.remove(obj);
        canvas.add(newImg);
        canvas.setActiveObject(newImg);
        canvas.requestRenderAll();
        useBuilderStore.getState().syncLayers();
        useBuilderStore.getState().pushHistory();
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const toggleCrop = async () => {
    if (!canvas || !obj) return;
    if (cropActive) {
      obj.clipPath = undefined;
      setCropActive(false);
      setCropValues({ top: 0, left: 0, width: 100, height: 100 });
    } else {
      const { Rect } = await import('fabric');
      const imgW = (obj as any).width || 100;
      const imgH = (obj as any).height || 100;
      const clipRect = new Rect({
        left: -imgW / 2,
        top: -imgH / 2,
        width: imgW,
        height: imgH,
        absolutePositioned: false,
      });
      obj.clipPath = clipRect;
      setCropActive(true);
    }
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const updateCrop = async (key: keyof typeof cropValues, val: number) => {
    if (!canvas || !obj) return;
    const next = { ...cropValues, [key]: val };
    setCropValues(next);

    const { Rect } = await import('fabric');
    const imgW = (obj as any).width || 100;
    const imgH = (obj as any).height || 100;
    const clipRect = new Rect({
      left: (next.left / 100) * imgW - imgW / 2,
      top: (next.top / 100) * imgH - imgH / 2,
      width: (next.width / 100) * imgW,
      height: (next.height / 100) * imgH,
      absolutePositioned: false,
    });
    obj.clipPath = clipRect;
    obj.setCoords();
    canvas.requestRenderAll();
  };

  const commitCrop = () => {
    useBuilderStore.getState().pushHistory();
  };

  // Fit modes — fit image relative to paper
  const fitToFrame = () => {
    if (!canvas || !obj) return;
    const paperObj = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
    if (!paperObj) return;
    const pW = paperObj.getScaledWidth();
    const pH = paperObj.getScaledHeight();
    const imgW = (obj as any).width || 1;
    const imgH = (obj as any).height || 1;
    const scale = Math.min(pW / imgW, pH / imgH);
    obj.set({ scaleX: scale, scaleY: scale, left: paperObj.left, top: paperObj.top });
    obj.setCoords();
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const fillFrame = () => {
    if (!canvas || !obj) return;
    const paperObj = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
    if (!paperObj) return;
    const pW = paperObj.getScaledWidth();
    const pH = paperObj.getScaledHeight();
    const imgW = (obj as any).width || 1;
    const imgH = (obj as any).height || 1;
    const scale = Math.max(pW / imgW, pH / imgH);
    obj.set({
      scaleX: scale, scaleY: scale,
      left: (paperObj.left || 0) + (pW - imgW * scale) / 2,
      top: (paperObj.top || 0) + (pH - imgH * scale) / 2,
    });
    obj.setCoords();
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  const resetSize = () => {
    if (!canvas || !obj) return;
    obj.set({ scaleX: 1, scaleY: 1 });
    obj.setCoords();
    canvas.requestRenderAll();
    useBuilderStore.getState().pushHistory();
  };

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Image</h3>

      <button type="button" onClick={handleReplace}
        className="w-full px-3 py-1.5 rounded bg-slate-800/50 border border-slate-700/50 text-xs text-slate-300 hover:border-teal-500/50 hover:text-teal-400 transition-all">
        Replace Image
      </button>

      <button type="button" onClick={() => openAIModal((obj as any).id)}
        className="w-full px-3 py-1.5 rounded bg-gradient-to-r from-violet-600/20 to-teal-600/20 border border-violet-500/30 text-xs text-violet-300 hover:text-violet-200 hover:border-violet-400/50 transition-all">
        Generate with AI
      </button>

      {/* Fit modes */}
      <div className="space-y-1.5">
        <p className="text-[10px] text-slate-500 uppercase tracking-wider">Fit</p>
        <div className="flex gap-1">
          <button type="button" onClick={fitToFrame} title="Fit (contain)"
            className="flex-1 flex items-center justify-center gap-1 h-7 rounded bg-slate-800/50 border border-slate-700/50 text-[10px] text-slate-400 hover:text-teal-400 hover:border-teal-500/30 transition-all">
            <Minimize className="h-3 w-3" /> Contain
          </button>
          <button type="button" onClick={fillFrame} title="Fill (cover)"
            className="flex-1 flex items-center justify-center gap-1 h-7 rounded bg-slate-800/50 border border-slate-700/50 text-[10px] text-slate-400 hover:text-teal-400 hover:border-teal-500/30 transition-all">
            <Maximize className="h-3 w-3" /> Cover
          </button>
          <button type="button" onClick={resetSize} title="Original size"
            className="flex-1 flex items-center justify-center gap-1 h-7 rounded bg-slate-800/50 border border-slate-700/50 text-[10px] text-slate-400 hover:text-teal-400 hover:border-teal-500/30 transition-all">
            <RotateCcw className="h-3 w-3" /> 1:1
          </button>
        </div>
      </div>

      {/* Crop */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">Crop</p>
          <button type="button" onClick={toggleCrop}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] transition-all ${
              cropActive ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30' : 'bg-slate-800/50 text-slate-500 border border-slate-700/50 hover:text-slate-300'
            }`}>
            <Crop className="h-3 w-3" />
            {cropActive ? 'ON' : 'OFF'}
          </button>
        </div>
        {cropActive && (
          <div className="grid grid-cols-2 gap-1.5">
            {(['left', 'top', 'width', 'height'] as const).map((key) => (
              <div key={key} className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 w-6 uppercase">{key[0]}</span>
                <input type="range" title={key} min={0} max={100} value={cropValues[key]}
                  onChange={(e) => updateCrop(key, Number(e.target.value))}
                  onMouseUp={commitCrop}
                  className="flex-1 accent-teal-500 h-1" />
                <span className="text-[10px] text-slate-400 w-7 text-right">{cropValues[key]}%</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
