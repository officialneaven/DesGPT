import { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useBuilderKeyboard } from './useBuilderKeyboard';
import { useBuilderStore } from './builderStore';
import BuilderCanvas from './BuilderCanvas';
import BuilderToolbar from './BuilderToolbar';
import PropertiesPanel from './PropertiesPanel';
import LayerPanel from './LayerPanel';
import AIImageModal from './AIImageModal';
import ExportModal from './ExportModal';
import ContextMenu from './ContextMenu';
import PageBar from './PageBar';
import { BUILDER_PAPER_SIZES } from './builder.types';
import type { PaperSize } from './builder.types';
import { fetchBrochureContent } from '../api/brochure';
import { importBrochureToCanvas } from './templateIO';

export default function TemplateBuilder() {
  useBuilderKeyboard();
  const [searchParams] = useSearchParams();
  const [loadingBrochure, setLoadingBrochure] = useState(false);
  const [loadStatus, setLoadStatus] = useState('');
  const loadedRef = useRef(false);

  useEffect(() => {
    const brochureId = searchParams.get('brochure');
    if (!brochureId || loadedRef.current) return;

    const tryLoad = () => {
      const { canvas } = useBuilderStore.getState();
      if (!canvas) return false;

      loadedRef.current = true;
      loadBrochure(brochureId, canvas);
      return true;
    };

    // Canvas may not be ready yet — poll briefly
    if (!tryLoad()) {
      const timer = setInterval(() => {
        if (tryLoad()) clearInterval(timer);
      }, 200);
      setTimeout(() => clearInterval(timer), 10000);
      return () => clearInterval(timer);
    }
  }, [searchParams]);

  async function loadBrochure(brochureId: string, canvas: any) {
    setLoadingBrochure(true);
    setLoadStatus('Loading brochure...');

    try {
      const content = await fetchBrochureContent(brochureId);

      // 1. Set paper size
      setLoadStatus('Setting paper size...');
      const matchedPaper = BUILDER_PAPER_SIZES.find((p) => p.key === content.paper_size);
      const paperSize: PaperSize = matchedPaper || {
        key: 'custom',
        label: `${content.width_mm}x${content.height_mm}mm`,
        widthMm: content.width_mm,
        heightMm: content.height_mm,
      };
      useBuilderStore.getState().setPaperSize(paperSize);

      // 2. If canvas_json exists, load directly (perfect re-edit)
      if (content.canvas_json) {
        setLoadStatus('Loading canvas state...');
        const canvasData = JSON.parse(content.canvas_json);
        await canvas.loadFromJSON(canvasData);
        canvas.getObjects().forEach((o: any) => o.setCoords());
        canvas.requestRenderAll();
        useBuilderStore.getState().syncLayers();
        useBuilderStore.getState().pushHistory();
        useBuilderStore.setState({ brochureId } as any);
        setLoadStatus('');
        return;
      }

      // 3. No canvas_json — import from HTML + images
      setLoadStatus('Importing brochure pages...');
      await importBrochureToCanvas(canvas, {
        brochureId,
        html: content.html,
        paperSize,
        images: content.images,
      });

      useBuilderStore.getState().syncLayers();
      useBuilderStore.getState().pushHistory();
      useBuilderStore.setState({ brochureId } as any);
      setLoadStatus('');
    } catch (err) {
      console.error('Failed to load brochure:', err);
      setLoadStatus(`Error: ${err}`);
    } finally {
      setLoadingBrochure(false);
    }
  }

  return (
    <div className="h-screen flex flex-col bg-[#0a0a0f] -m-6">
      {/* Main content: 3-panel layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left panel — Layers */}
        <LayerPanel />

        {/* Center — Canvas + floating toolbar */}
        <div className="flex-1 flex flex-col relative overflow-hidden">
          <BuilderCanvas />
          <BuilderToolbar />
          <PageBar />

          {/* Loading overlay */}
          {loadingBrochure && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-8 w-8 text-teal-400 animate-spin" />
                <p className="text-sm text-slate-300">{loadStatus || 'Loading brochure...'}</p>
              </div>
            </div>
          )}
        </div>

        {/* Right panel — Properties */}
        <PropertiesPanel />
      </div>

      {/* Modals & Overlays */}
      <AIImageModal />
      <ExportModal />
      <ContextMenu />
    </div>
  );
}
