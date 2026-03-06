import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  MousePointer2, Square, Circle, Type, Hexagon, ImagePlus, Hand,
  Download, ZoomIn, ZoomOut, Minus, MoveRight, PenTool, Frame,
  Grid3X3, Magnet, Upload, Save, Loader2, Check,
} from 'lucide-react';
import { useBuilderStore } from './builderStore';
import { canvasToHtml } from './canvasToHtml';
import { saveBrochureCanvas } from '../api/brochure';
import type { ActiveTool } from './builder.types';

const tools: Array<{ key: ActiveTool; icon: typeof Square; label: string; shortcut: string }> = [
  { key: 'select', icon: MousePointer2, label: 'Select', shortcut: 'V' },
  { key: 'frame', icon: Frame, label: 'Frame', shortcut: 'F' },
  { key: 'rect', icon: Square, label: 'Rectangle', shortcut: 'R' },
  { key: 'ellipse', icon: Circle, label: 'Ellipse', shortcut: 'E' },
  { key: 'line', icon: Minus, label: 'Line', shortcut: 'L' },
  { key: 'arrow', icon: MoveRight, label: 'Arrow', shortcut: 'A' },
  { key: 'polygon', icon: Hexagon, label: 'Polygon', shortcut: 'P' },
  { key: 'pen', icon: PenTool, label: 'Pen', shortcut: 'N' },
  { key: 'text', icon: Type, label: 'Text', shortcut: 'T' },
  { key: 'image', icon: ImagePlus, label: 'Image', shortcut: 'I' },
  { key: 'pan', icon: Hand, label: 'Pan', shortcut: 'H' },
];

export default function BuilderToolbar() {
  const activeTool = useBuilderStore((s) => s.activeTool);
  const setActiveTool = useBuilderStore((s) => s.setActiveTool);
  const canvas = useBuilderStore((s) => s.canvas);
  const zoom = useBuilderStore((s) => s.zoom);
  const setZoom = useBuilderStore((s) => s.setZoom);
  const setExportModalOpen = useBuilderStore((s) => s.setExportModalOpen);
  const snapConfig = useBuilderStore((s) => s.snapConfig);
  const setSnapConfig = useBuilderStore((s) => s.setSnapConfig);
  const brochureId = useBuilderStore((s) => s.brochureId);
  const paperSize = useBuilderStore((s) => s.paperSize);
  const imageSlots = useBuilderStore((s) => s.imageSlots);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSaveBrochure = async () => {
    if (!canvas || !brochureId) return;
    setSaving(true);
    try {
      const canvasJson = JSON.stringify(
        canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame', 'imageSlot']),
      );
      const { html } = canvasToHtml(canvas, paperSize, {
        useRelativePaths: true,
        imageSlots,
      });
      await saveBrochureCanvas(brochureId, canvasJson, html);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error('Save failed:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleZoom = (direction: 'in' | 'out') => {
    if (!canvas) return;
    let newZoom = direction === 'in' ? zoom * 1.2 : zoom / 1.2;
    newZoom = Math.min(Math.max(0.1, newZoom), 5);
    const center = canvas.getCenterPoint();
    canvas.zoomToPoint(center, newZoom);
    setZoom(newZoom);
  };

  const handleImageImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,.svg';
    input.multiple = true;
    input.onchange = async (e) => {
      const files = Array.from((e.target as HTMLInputElement).files || []);
      if (files.length === 0 || !canvas) return;
      for (const file of files) {
        if (file.name.endsWith('.svg')) {
          const text = await file.text();
          const { loadSVGFromString } = await import('fabric');
          loadSVGFromString(text).then((result: any) => {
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
          });
        } else {
          const reader = new FileReader();
          reader.onload = async () => {
            const { FabricImage } = await import('fabric');
            const img = await FabricImage.fromURL(reader.result as string);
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
          };
          reader.readAsDataURL(file);
        }
      }
      useBuilderStore.getState().setActiveTool('select');
    };
    input.click();
  };

  const handlePasteFromClipboard = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes('image/svg+xml')) {
          const blob = await item.getType('image/svg+xml');
          const text = await blob.text();
          if (canvas) {
            const { loadSVGFromString } = await import('fabric');
            loadSVGFromString(text).then((result: any) => {
              const obj = result.objects?.[0] || result;
              if (obj) {
                (obj as any).id = crypto.randomUUID();
                (obj as any).name = 'Pasted SVG';
                const center = canvas.getCenterPoint();
                obj.set({ left: center.x, top: center.y });
                canvas.add(obj);
                canvas.setActiveObject(obj);
                canvas.requestRenderAll();
                useBuilderStore.getState().syncLayers();
                useBuilderStore.getState().pushHistory();
              }
            });
          }
          return;
        }
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const url = URL.createObjectURL(blob);
          if (canvas) {
            const { FabricImage } = await import('fabric');
            const img = await FabricImage.fromURL(url);
            (img as any).id = crypto.randomUUID();
            (img as any).name = 'Pasted Image';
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
          URL.revokeObjectURL(url);
          return;
        }
      }
    } catch { /* clipboard API not available */ }
  };

  return (
    <motion.div
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-0.5 px-2 py-1.5 rounded-xl bg-[#0d0d14]/90 border border-slate-700/50 backdrop-blur-sm shadow-xl z-20"
    >
      {tools.map(({ key, icon: Icon, label, shortcut }) => (
        <button
          key={key}
          type="button"
          title={`${label} (${shortcut})`}
          onClick={() => key === 'image' ? handleImageImport() : setActiveTool(key)}
          className={`relative flex items-center justify-center h-8 w-8 rounded-lg transition-all duration-150 ${
            activeTool === key
              ? 'text-teal-400 bg-teal-500/15 border border-teal-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
          }`}
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}

      <div className="w-px h-6 bg-slate-700/50 mx-0.5" />

      <button type="button" title="Toggle Snap" onClick={() => setSnapConfig({ enabled: !snapConfig.enabled })}
        className={`flex items-center justify-center h-8 w-8 rounded-lg transition-all ${snapConfig.enabled ? 'text-teal-400 bg-teal-500/15' : 'text-slate-500 hover:text-slate-300'}`}>
        <Magnet className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Toggle Grid" onClick={() => setSnapConfig({ showGrid: !snapConfig.showGrid })}
        className={`flex items-center justify-center h-8 w-8 rounded-lg transition-all ${snapConfig.showGrid ? 'text-teal-400 bg-teal-500/15' : 'text-slate-500 hover:text-slate-300'}`}>
        <Grid3X3 className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Paste from Clipboard (Canva/Figma)" onClick={handlePasteFromClipboard}
        className="flex items-center justify-center h-8 w-8 rounded-lg text-slate-400 hover:text-teal-400 hover:bg-slate-700/50 transition-all">
        <Upload className="h-3.5 w-3.5" />
      </button>

      <div className="w-px h-6 bg-slate-700/50 mx-0.5" />

      <button type="button" title="Zoom Out" onClick={() => handleZoom('out')}
        className="flex items-center justify-center h-8 w-8 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 transition-all">
        <ZoomOut className="h-3.5 w-3.5" />
      </button>
      <span className="text-[10px] text-slate-400 w-9 text-center select-none">{Math.round(zoom * 100)}%</span>
      <button type="button" title="Zoom In" onClick={() => handleZoom('in')}
        className="flex items-center justify-center h-8 w-8 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 transition-all">
        <ZoomIn className="h-3.5 w-3.5" />
      </button>

      <div className="w-px h-6 bg-slate-700/50 mx-0.5" />

      {brochureId && (
        <button type="button" title="Save to Session" onClick={handleSaveBrochure} disabled={saving}
          className={`flex items-center justify-center h-8 w-8 rounded-lg transition-all ${
            saved ? 'text-green-400 bg-green-500/15' : 'text-amber-400 hover:text-amber-300 hover:bg-amber-500/10'
          } disabled:opacity-50`}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
        </button>
      )}
      <button type="button" title="Export HTML" onClick={() => setExportModalOpen(true)}
        className="flex items-center justify-center h-8 w-8 rounded-lg text-slate-400 hover:text-teal-400 hover:bg-slate-700/50 transition-all">
        <Download className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}
