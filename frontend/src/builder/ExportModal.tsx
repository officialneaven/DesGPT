import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Download, FileCode, FolderArchive, Loader2,
  Save, FolderOpen, Upload, Palette, Image, FileType, FileImage,
} from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { useBuilderStore } from './builderStore';
import { canvasToHtml } from './canvasToHtml';
import { MM_TO_PX } from './builder.types';
import {
  saveArtFile, loadArtFile, applyTemplateToCanvas,
  importHtmlToCanvas, sendTemplateToBrochure,
} from './templateIO';
import { saveBrochureCanvas, getBrochureAssetUrl } from '../api/brochure';

type Mode = 'export' | 'import';
type ExportFormat = 'art' | 'html' | 'zip' | 'png' | 'jpeg' | 'svg' | 'pdf';

/** Get the paper background object's bounding rect on canvas */
function getPaperBounds(canvas: any) {
  const paper = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
  if (!paper) return { left: 0, top: 0, width: canvas.width!, height: canvas.height! };
  return {
    left: paper.left || 0,
    top: paper.top || 0,
    width: paper.getScaledWidth(),
    height: paper.getScaledHeight(),
  };
}

/** Render only the paper area to a data URL (PNG or JPEG) */
function exportRasterDataURL(
  canvas: any,
  format: 'png' | 'jpeg',
  scale: number,
  quality: number,
): string {
  const bounds = getPaperBounds(canvas);

  // Temporarily hide paper bg, grid, and guides
  const hidden: any[] = [];
  canvas.getObjects().forEach((o: any) => {
    if (o.id?.startsWith('__') && o.visible !== false) {
      // Keep __paper_bg visible as white background
      if (o.id === '__paper_bg') return;
      o.visible = false;
      hidden.push(o);
    }
  });

  // Deselect so selection handles don't appear in export
  const activeObj = canvas.getActiveObject();
  canvas.discardActiveObject();
  canvas.requestRenderAll();

  const dataUrl = canvas.toDataURL({
    format,
    quality,
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
    multiplier: scale,
  });

  // Restore hidden objects and selection
  hidden.forEach((o: any) => { o.visible = true; });
  if (activeObj) canvas.setActiveObject(activeObj);
  canvas.requestRenderAll();

  return dataUrl;
}

/** Export canvas paper area as SVG string */
function exportSvgString(canvas: any): string {
  const bounds = getPaperBounds(canvas);

  // Temporarily hide non-content objects
  const hidden: any[] = [];
  canvas.getObjects().forEach((o: any) => {
    if (o.id?.startsWith('__') && o.id !== '__paper_bg') {
      if (o.visible !== false) {
        o.visible = false;
        hidden.push(o);
      }
    }
  });

  const activeObj = canvas.getActiveObject();
  canvas.discardActiveObject();
  canvas.requestRenderAll();

  const svgStr = canvas.toSVG({
    viewBox: {
      x: bounds.left,
      y: bounds.top,
      width: bounds.width,
      height: bounds.height,
    },
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
  });

  hidden.forEach((o: any) => { o.visible = true; });
  if (activeObj) canvas.setActiveObject(activeObj);
  canvas.requestRenderAll();

  return svgStr;
}

/** Export canvas to PDF using jsPDF */
async function exportPdf(
  canvas: any,
  paperWidthMm: number,
  paperHeightMm: number,
  scale: number,
): Promise<Blob> {
  const { default: jsPDF } = await import('jspdf');

  const orientation = paperWidthMm > paperHeightMm ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [paperWidthMm, paperHeightMm],
  });

  const dataUrl = exportRasterDataURL(canvas, 'png', scale, 1);

  doc.addImage(
    dataUrl, 'PNG',
    0, 0,
    paperWidthMm, paperHeightMm,
    undefined, 'FAST',
  );

  return doc.output('blob');
}

export default function ExportModal() {
  const exportModalOpen = useBuilderStore((s) => s.exportModalOpen);
  const setExportModalOpen = useBuilderStore((s) => s.setExportModalOpen);
  const canvas = useBuilderStore((s) => s.canvas);
  const paperSize = useBuilderStore((s) => s.paperSize);
  const pages = useBuilderStore((s) => s.pages);
  const currentPageIndex = useBuilderStore((s) => s.currentPageIndex);
  const brochureId = useBuilderStore((s) => s.brochureId);
  const imageSlots = useBuilderStore((s) => s.imageSlots);

  const [mode, setMode] = useState<Mode>('export');
  const [format, setFormat] = useState<ExportFormat>('art');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [templateName, setTemplateName] = useState('My Template');
  const [exportScale, setExportScale] = useState(2);
  const [jpegQuality, setJpegQuality] = useState(0.92);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    if (!canvas) return;
    setLoading(true);
    setStatus('');
    try {
      const name = templateName || 'template';

      const exportOpts = brochureId
        ? { useRelativePaths: true, imageSlots }
        : undefined;

      if (format === 'art') {
        await saveArtFile(canvas, paperSize, pages, currentPageIndex, templateName);
        setStatus('Saved .art file!');
      } else if (format === 'html') {
        const { html } = canvasToHtml(canvas, paperSize, exportOpts);
        const blob = new Blob([html], { type: 'text/html' });
        saveAs(blob, `${name}.html`);
        setStatus('Exported HTML!');
      } else if (format === 'zip') {
        const { html, images } = canvasToHtml(canvas, paperSize, exportOpts);
        const zip = new JSZip();
        zip.file('index.html', html);

        if (brochureId) {
          // Brochure mode: fetch images from session img/ folder
          const imgFolder = zip.folder('img')!;
          const slots = new Set<number>(Object.values(imageSlots));
          for (const slot of slots) {
            try {
              const url = getBrochureAssetUrl(brochureId, `img/${slot}.png`);
              const resp = await fetch(url);
              if (resp.ok) {
                const blob = await resp.blob();
                imgFolder.file(`${slot}.png`, blob);
              }
            } catch { /* skip missing images */ }
          }
        } else {
          // Standard mode: embed base64 images in assets/
          const assets = zip.folder('assets')!;
          for (const img of images) {
            const base64 = img.dataUrl.split(',')[1];
            if (base64) assets.file(img.filename, base64, { base64: true });
          }
        }

        const blob = await zip.generateAsync({ type: 'blob' });
        saveAs(blob, `${name}.zip`);
        setStatus('Exported ZIP!');
      } else if (format === 'png') {
        const dataUrl = exportRasterDataURL(canvas, 'png', exportScale, 1);
        const link = document.createElement('a');
        link.download = `${name}.png`;
        link.href = dataUrl;
        link.click();
        const pxW = Math.round(paperSize.widthMm * MM_TO_PX * exportScale);
        const pxH = Math.round(paperSize.heightMm * MM_TO_PX * exportScale);
        setStatus(`Exported PNG (${pxW}x${pxH}px)!`);
      } else if (format === 'jpeg') {
        const dataUrl = exportRasterDataURL(canvas, 'jpeg', exportScale, jpegQuality);
        const link = document.createElement('a');
        link.download = `${name}.jpg`;
        link.href = dataUrl;
        link.click();
        setStatus(`Exported JPEG (quality ${Math.round(jpegQuality * 100)}%)!`);
      } else if (format === 'svg') {
        const svgStr = exportSvgString(canvas);
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        saveAs(blob, `${name}.svg`);
        setStatus('Exported SVG!');
      } else if (format === 'pdf') {
        setStatus('Generating PDF...');
        const blob = await exportPdf(canvas, paperSize.widthMm, paperSize.heightMm, exportScale);
        saveAs(blob, `${name}.pdf`);
        setStatus('Exported PDF!');
      }
      setTimeout(() => setExportModalOpen(false), 800);
    } catch (err) {
      setStatus(`Error: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleImportFile = async (file: File) => {
    if (!canvas) return;
    setLoading(true);
    setStatus('');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase();

      if (ext === 'art') {
        const template = await loadArtFile(file);
        await applyTemplateToCanvas(canvas, template);
        useBuilderStore.getState().setPaperSize(template.manifest.paperSize);
        useBuilderStore.getState().syncLayers();
        useBuilderStore.getState().pushHistory();
        setStatus(`Loaded: ${template.manifest.name}`);
      } else if (ext === 'html' || ext === 'htm') {
        const html = await file.text();
        const paperObj = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
        await importHtmlToCanvas(canvas, html, paperObj?.left || 0, paperObj?.top || 0);
        useBuilderStore.getState().syncLayers();
        useBuilderStore.getState().pushHistory();
        setStatus('Imported HTML elements!');
      } else if (ext === 'svg') {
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
            canvas.requestRenderAll();
            useBuilderStore.getState().syncLayers();
            useBuilderStore.getState().pushHistory();
          }
        });
        setStatus('Imported SVG!');
      } else if (ext === 'json') {
        const json = await file.text();
        const parsed = JSON.parse(json);
        const canvasData = parsed.canvas || parsed;
        await canvas.loadFromJSON(canvasData);
        canvas.requestRenderAll();
        useBuilderStore.getState().syncLayers();
        useBuilderStore.getState().pushHistory();
        setStatus('Imported JSON!');
      } else {
        setStatus(`Unsupported: .${ext}`);
      }
      setTimeout(() => setExportModalOpen(false), 1000);
    } catch (err) {
      setStatus(`Error: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToSession = async () => {
    if (!canvas || !brochureId) return;
    setLoading(true);
    setStatus('Saving to session...');
    try {
      const canvasJson = JSON.stringify(
        canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame', 'imageSlot']),
      );
      const { html } = canvasToHtml(canvas, paperSize, {
        useRelativePaths: true,
        imageSlots,
      });
      await saveBrochureCanvas(brochureId, canvasJson, html);
      setStatus('Saved to session!');
      setTimeout(() => setExportModalOpen(false), 800);
    } catch (err) {
      setStatus(`Error: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSendToBrochure = async () => {
    if (!canvas) return;
    setLoading(true);
    setStatus('Sending to brochure system...');
    try {
      const result = await sendTemplateToBrochure(canvas, paperSize);
      setStatus(`Template saved! Session: ${result.session_id}`);
    } catch (err) {
      setStatus(`Error: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => { setExportModalOpen(false); setStatus(''); };

  const isRaster = format === 'png' || format === 'jpeg' || format === 'pdf';

  const formatOptions: Array<{ key: ExportFormat; icon: typeof Save; title: string; desc: string }> = [
    { key: 'art', icon: Save, title: '.ART', desc: 'Re-editable' },
    { key: 'png', icon: Image, title: 'PNG', desc: 'Lossless image' },
    { key: 'jpeg', icon: FileImage, title: 'JPEG', desc: 'Compressed' },
    { key: 'svg', icon: FileType, title: 'SVG', desc: 'Vector' },
    { key: 'pdf', icon: FileCode, title: 'PDF', desc: 'Print-ready' },
    { key: 'html', icon: FileCode, title: 'HTML', desc: 'Web page' },
    { key: 'zip', icon: FolderArchive, title: 'ZIP', desc: 'HTML + assets' },
  ];

  return (
    <AnimatePresence>
      {exportModalOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
          onClick={handleClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0d0d14] border border-slate-700/50 rounded-xl w-[520px] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/50">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-teal-400" />
                <h2 className="text-sm font-medium text-slate-200">Save / Export / Import</h2>
              </div>
              <button type="button" title="Close" onClick={handleClose} className="text-slate-500 hover:text-slate-300 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode tabs */}
            <div className="flex border-b border-slate-800/50">
              {(['export', 'import'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)}
                  className={`flex-1 px-4 py-2 text-xs font-medium transition-all ${
                    mode === m ? 'text-teal-400 border-b-2 border-teal-400 bg-teal-500/5' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {m === 'export' ? 'Export / Save' : 'Import / Open'}
                </button>
              ))}
            </div>

            <div className="px-5 py-4 space-y-4 overflow-y-auto">
              {mode === 'export' ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-500 w-12 shrink-0">Name</span>
                    <input type="text" title="Template name" value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      className="flex-1 bg-slate-800/50 border border-slate-700/50 rounded px-3 py-1.5 text-xs text-slate-300 focus:border-teal-500/50 focus:outline-none" />
                  </div>

                  <div className="flex items-center justify-between px-3 py-2 rounded bg-slate-800/30 border border-slate-700/30">
                    <span className="text-xs text-slate-400">Paper</span>
                    <span className="text-xs text-slate-200">{paperSize.label} ({paperSize.widthMm}x{paperSize.heightMm}mm)</span>
                  </div>

                  {/* Format grid */}
                  <div>
                    <p className="text-[10px] text-slate-500 mb-2 uppercase tracking-wider">Format</p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {formatOptions.map(({ key, icon: Icon, title, desc }) => (
                        <button key={key} type="button" onClick={() => setFormat(key)}
                          className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-lg border transition-all ${
                            format === key ? 'border-teal-500/30 bg-teal-500/10 text-teal-300' : 'border-slate-700/50 bg-slate-800/30 text-slate-400 hover:text-slate-200'
                          }`}>
                          <Icon className="h-4 w-4" />
                          <span className="text-[11px] font-medium">{title}</span>
                          <span className="text-[9px] text-slate-500">{desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Raster settings (PNG, JPEG, PDF) */}
                  {isRaster && (
                    <div className="space-y-2 p-3 rounded-lg bg-slate-800/20 border border-slate-700/30">
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider">Settings</p>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-slate-400 w-14 shrink-0">Scale</span>
                        <input type="range" title="Export scale" min={1} max={4} step={0.5} value={exportScale}
                          onChange={(e) => setExportScale(Number(e.target.value))}
                          className="flex-1 accent-teal-500 h-1" />
                        <span className="text-[10px] text-slate-300 w-8 text-right">{exportScale}x</span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Output: {Math.round(paperSize.widthMm * MM_TO_PX * exportScale)} x {Math.round(paperSize.heightMm * MM_TO_PX * exportScale)} px
                      </div>
                      {format === 'jpeg' && (
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] text-slate-400 w-14 shrink-0">Quality</span>
                          <input type="range" title="JPEG quality" min={0.5} max={1} step={0.01} value={jpegQuality}
                            onChange={(e) => setJpegQuality(Number(e.target.value))}
                            className="flex-1 accent-teal-500 h-1" />
                          <span className="text-[10px] text-slate-300 w-8 text-right">{Math.round(jpegQuality * 100)}%</span>
                        </div>
                      )}
                    </div>
                  )}

                  <button type="button" onClick={handleExport} disabled={loading}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-sm text-white font-medium hover:from-teal-500 hover:to-cyan-500 disabled:opacity-50 transition-all">
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {format === 'art' ? 'Save .art File' : `Export ${format.toUpperCase()}`}
                  </button>

                  <div className="border-t border-slate-800/30 pt-3 space-y-2">
                    {brochureId && (
                      <>
                        <button type="button" onClick={handleSaveToSession} disabled={loading}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-600/20 to-orange-600/20 border border-amber-500/30 text-xs text-amber-300 hover:text-amber-200 disabled:opacity-50 transition-all">
                          <Save className="h-3.5 w-3.5" />
                          Save to Session
                        </button>
                        <p className="text-[10px] text-slate-600 text-center">Save canvas + HTML back to brochure session</p>
                      </>
                    )}
                    <button type="button" onClick={handleSendToBrochure} disabled={loading}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600/20 to-teal-600/20 border border-violet-500/30 text-xs text-violet-300 hover:text-violet-200 disabled:opacity-50 transition-all">
                      <Palette className="h-3.5 w-3.5" />
                      Use as Brochure Template
                    </button>
                    <p className="text-[10px] text-slate-600 text-center">Send to brochure generation pipeline</p>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="flex flex-col items-center gap-3 px-6 py-8 rounded-lg border-2 border-dashed border-slate-700/50 hover:border-teal-500/30 cursor-pointer transition-all"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleImportFile(f); }}
                  >
                    <Upload className="h-8 w-8 text-slate-500" />
                    <p className="text-sm text-slate-300">Drop file here or click to browse</p>
                    <p className="text-[10px] text-slate-500">.art | .html | .svg | .json</p>
                    <FolderOpen className="h-4 w-4 text-slate-600" />
                  </div>

                  <input ref={fileInputRef} type="file" title="Import file" accept=".art,.html,.htm,.svg,.json" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImportFile(f); }} />

                  <div className="text-[10px] text-slate-600 space-y-1">
                    <p><strong className="text-slate-400">.art</strong> — Full editable template (tao tu builder)</p>
                    <p><strong className="text-slate-400">.html</strong> — Import HTML elements vao canvas</p>
                    <p><strong className="text-slate-400">.svg</strong> — Import graphics tu Canva/Figma</p>
                    <p><strong className="text-slate-400">.json</strong> — Import Fabric.js canvas JSON</p>
                  </div>
                </>
              )}

              {status && (
                <div className={`px-3 py-2 rounded text-xs ${
                  status.startsWith('Error') ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-teal-500/10 text-teal-400 border border-teal-500/20'
                }`}>{status}</div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
