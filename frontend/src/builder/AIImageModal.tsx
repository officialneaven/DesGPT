import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Loader2, RefreshCw, Check, Undo2 } from 'lucide-react';
import { useBuilderStore } from './builderStore';
import { generateBuilderImage } from './builderApi';
import { generateBrochureAiImage, undoBrochureAiImage, getBrochureAssetUrl } from '../api/brochure';

const SIZES = [
  { value: '1024x1024', label: '1024x1024 (1:1)' },
  { value: '1792x1024', label: '1792x1024 (16:9)' },
  { value: '1024x1792', label: '1024x1792 (9:16)' },
];

export default function AIImageModal() {
  const aiModalOpen = useBuilderStore((s) => s.aiModalOpen);
  const aiTargetObjectId = useBuilderStore((s) => s.aiTargetObjectId);
  const closeAIModal = useBuilderStore((s) => s.closeAIModal);
  const canvas = useBuilderStore((s) => s.canvas);
  const brochureId = useBuilderStore((s) => s.brochureId);
  const imageSlots = useBuilderStore((s) => s.imageSlots);

  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState('1024x1024');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  // Check if this is a brochure image with a slot
  const targetSlot = aiTargetObjectId ? imageSlots[aiTargetObjectId] : undefined;
  const isBrochureImage = !!(brochureId && targetSlot);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setPreview(null);

    try {
      if (isBrochureImage) {
        // Use brochure AI image endpoint — saves to img/{slot}.png
        const result = await generateBrochureAiImage(brochureId!, prompt, targetSlot!, size);
        // Load the new image with cache-bust
        const imgUrl = getBrochureAssetUrl(brochureId!, result.image_url) + `?t=${Date.now()}`;
        setPreview(imgUrl);
      } else {
        // Standard builder image generation (base64)
        const result = await generateBuilderImage(prompt, size);
        setPreview(result.image);
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || err.response?.data?.error || err.message || 'Generation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleUndo = async () => {
    if (!isBrochureImage) return;
    setUndoing(true);
    setError(null);

    try {
      const result = await undoBrochureAiImage(brochureId!, targetSlot!);
      // Reload the image on canvas
      const imgUrl = getBrochureAssetUrl(brochureId!, result.image_url) + `?t=${Date.now()}`;
      await applyImageToCanvas(imgUrl);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Undo failed');
    } finally {
      setUndoing(false);
    }
  };

  const applyImageToCanvas = async (imageUrl: string) => {
    if (!canvas || !aiTargetObjectId) return;
    const { FabricImage } = await import('fabric');
    const obj = canvas.getObjects().find((o: any) => o.id === aiTargetObjectId);

    if (obj && obj.type === 'image') {
      const newImg = await FabricImage.fromURL(imageUrl, { crossOrigin: 'anonymous' });
      newImg.set({
        left: obj.left,
        top: obj.top,
        scaleX: obj.getScaledWidth() / (newImg.width || 1),
        scaleY: obj.getScaledHeight() / (newImg.height || 1),
        angle: obj.angle,
      });
      (newImg as any).id = (obj as any).id;
      (newImg as any).name = (obj as any).name || 'AI Image';
      (newImg as any).imageSlot = (obj as any).imageSlot;
      (newImg as any).brochureId = (obj as any).brochureId;
      newImg.setCoords();
      canvas.remove(obj);
      canvas.add(newImg);
      canvas.setActiveObject(newImg);
    }

    canvas.requestRenderAll();
    useBuilderStore.getState().syncLayers();
    useBuilderStore.getState().pushHistory();
  };

  const handleApply = async () => {
    if (!preview || !canvas) return;

    if (aiTargetObjectId) {
      await applyImageToCanvas(preview);
    } else {
      // Create new image at center
      const { FabricImage } = await import('fabric');
      const newImg = await FabricImage.fromURL(preview, { crossOrigin: 'anonymous' });
      (newImg as any).id = crypto.randomUUID();
      (newImg as any).name = 'AI Image';
      const maxDim = 300;
      if (newImg.width! > maxDim || newImg.height! > maxDim) {
        const scale = maxDim / Math.max(newImg.width!, newImg.height!);
        newImg.scale(scale);
      }
      newImg.setCoords();
      const center = canvas.getCenterPoint();
      newImg.set({ left: center.x - newImg.getScaledWidth() / 2, top: center.y - newImg.getScaledHeight() / 2 });
      canvas.add(newImg);
      canvas.setActiveObject(newImg);
      canvas.requestRenderAll();
      useBuilderStore.getState().syncLayers();
      useBuilderStore.getState().pushHistory();
    }

    handleClose();
  };

  const handleClose = () => {
    setPrompt('');
    setPreview(null);
    setError(null);
    setLoading(false);
    closeAIModal();
  };

  return (
    <AnimatePresence>
      {aiModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
          onClick={handleClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0d0d14] border border-slate-700/50 rounded-xl w-[520px] max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/50">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-400" />
                <h2 className="text-sm font-medium text-slate-200">
                  {isBrochureImage ? `AI Image — Slot ${targetSlot}` : 'AI Image Generation'}
                </h2>
              </div>
              <button type="button" onClick={handleClose} className="text-slate-500 hover:text-slate-300 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Brochure image info */}
              {isBrochureImage && (
                <div className="flex items-center gap-2 px-3 py-2 rounded bg-violet-500/8 border border-violet-500/15">
                  <span className="text-[10px] text-violet-400 uppercase tracking-wider">Brochure Image</span>
                  <span className="text-xs text-slate-400">Slot {targetSlot} — saved to img/{targetSlot}.png</span>
                </div>
              )}

              {/* Prompt */}
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Prompt</label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={isBrochureImage
                    ? 'Describe the new image you want for this slot...'
                    : 'A professional hero image for a tech brochure...'}
                  rows={3}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-violet-500/50 focus:outline-none resize-none"
                />
              </div>

              {/* Size */}
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Size</label>
                <div className="flex gap-2">
                  {SIZES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setSize(s.value)}
                      className={`flex-1 px-2 py-1.5 rounded text-xs transition-all ${
                        size === s.value
                          ? 'text-violet-300 bg-violet-500/15 border border-violet-500/30'
                          : 'text-slate-400 bg-slate-800/50 border border-slate-700/50 hover:text-slate-200'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Generate + Undo buttons */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={loading || !prompt.trim()}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-teal-600 text-sm text-white font-medium hover:from-violet-500 hover:to-teal-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate
                    </>
                  )}
                </button>

                {isBrochureImage && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoing}
                    title="Undo to previous version"
                    className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-amber-600/15 border border-amber-500/30 text-sm text-amber-400 hover:bg-amber-600/25 disabled:opacity-50 transition-all"
                  >
                    {undoing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                    Undo
                  </button>
                )}
              </div>

              {/* Error */}
              {error && (
                <div className="px-3 py-2 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {error}
                </div>
              )}

              {/* Preview */}
              {preview && (
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Preview</label>
                  <div className="rounded-lg overflow-hidden border border-slate-700/50">
                    <img src={preview} alt="AI Generated" className="w-full h-auto" />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            {preview && (
              <div className="px-5 py-3 border-t border-slate-800/50 flex gap-2">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={loading}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs text-slate-300 bg-slate-800/50 border border-slate-700/50 hover:text-slate-200 transition-all"
                >
                  <RefreshCw className="h-3 w-3" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs text-white bg-teal-600 hover:bg-teal-500 transition-all"
                >
                  <Check className="h-3 w-3" />
                  Apply to Canvas
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
