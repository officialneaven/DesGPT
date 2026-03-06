import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ImagePlus, X, Upload, Loader2, Palette, ChevronDown } from 'lucide-react';
import { analyzeDesignImages } from '../../api/brochure';
import type { DesignAnalysis } from '../../api/brochure';

interface MultiImageUploadProps {
  images: File[];
  onImagesChange: (images: File[]) => void;
  maxImages?: number;
}

function ColorDot({ hex, name, usage }: { hex: string; name: string; usage: string }) {
  return (
    <div
      className="h-5 w-5 rounded-md border border-white/10 shrink-0 cursor-default"
      style={{ backgroundColor: hex }}
      title={`${hex} — ${name} (${usage})`}
    />
  );
}

export default function MultiImageUpload({
  images,
  onImagesChange,
  maxImages = 5,
}: MultiImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [analysis, setAnalysis] = useState<DesignAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisKey, setAnalysisKey] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      const accepted = Array.from(files).filter((f) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
      );
      const merged = [...images, ...accepted].slice(0, maxImages);
      onImagesChange(merged);
    },
    [images, maxImages, onImagesChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  const removeImage = (index: number) => {
    onImagesChange(images.filter((_, i) => i !== index));
  };

  // Auto-analyze when images change
  useEffect(() => {
    if (images.length === 0) {
      setAnalysis(null);
      setAnalysisKey(0);
      setShowAnalysis(false);
      return;
    }

    const key = images.map((f) => `${f.name}_${f.size}`).join('|');
    const keyHash = key.length + key.charCodeAt(0);
    if (keyHash === analysisKey) return;

    setIsAnalyzing(true);
    setAnalysisKey(keyHash);

    analyzeDesignImages(images)
      .then((res) => {
        if (res.analysis) setAnalysis(res.analysis);
      })
      .catch(() => {})
      .finally(() => setIsAnalyzing(false));
  }, [images, analysisKey]);

  const hasImages = images.length > 0;

  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
        <ImagePlus className="h-3 w-3 text-teal-400" />
        Reference Images
        <span className="text-slate-600 font-normal">({images.length}/{maxImages})</span>
      </label>

      {/* Unified drop zone — images live inside */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
        onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        className={`border-2 border-dashed rounded-lg transition-all ${
          dragOver
            ? 'border-teal-400 bg-teal-500/10'
            : 'border-slate-700/60 hover:border-teal-500/30'
        }`}
      >
        {hasImages ? (
          /* Thumbnails grid inside the drop zone */
          <div className="p-2">
            <div className="grid grid-cols-4 gap-1.5">
              {images.map((file, i) => (
                <motion.div
                  key={`${file.name}-${i}`}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="relative group rounded-md overflow-hidden bg-slate-800/50 aspect-square"
                >
                  <img
                    src={URL.createObjectURL(file)}
                    alt={file.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={(e) => { e.stopPropagation(); removeImage(i); }}
                    className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-red-600/80 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </motion.div>
              ))}

              {/* Add more button — inside the grid */}
              {images.length < maxImages && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="aspect-square rounded-md border border-dashed border-slate-700/50 flex items-center justify-center hover:border-teal-500/40 hover:bg-teal-500/5 transition-all"
                >
                  <ImagePlus className="h-4 w-4 text-slate-600" />
                </button>
              )}
            </div>

            {/* Analyzing indicator — compact */}
            <AnimatePresence>
              {isAnalyzing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 mt-2 px-1"
                >
                  <Loader2 className="h-3 w-3 text-teal-400 animate-spin" />
                  <span className="text-[10px] text-teal-400/70">Analyzing design...</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Design Analysis — collapsible color strip */}
            <AnimatePresence>
              {analysis && !isAnalyzing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-2"
                >
                  {/* Color strip + toggle */}
                  <button
                    type="button"
                    onClick={() => setShowAnalysis(!showAnalysis)}
                    className="w-full flex items-center gap-2 group"
                  >
                    {/* Color strip preview */}
                    <div className="flex h-2.5 flex-1 rounded-full overflow-hidden">
                      <div className="flex-3" style={{ backgroundColor: analysis.colors.dominant.hex }} />
                      <div className="flex-2" style={{ backgroundColor: analysis.colors.secondary.hex }} />
                      <div className="flex-1" style={{ backgroundColor: analysis.colors.accent.hex }} />
                      <div className="flex-1" style={{ backgroundColor: analysis.colors.text_primary.hex }} />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Palette className="h-2.5 w-2.5 text-slate-600" />
                      <ChevronDown className={`h-2.5 w-2.5 text-slate-600 transition-transform ${showAnalysis ? 'rotate-180' : ''}`} />
                    </div>
                  </button>

                  {/* Expanded analysis details */}
                  <AnimatePresence>
                    {showAnalysis && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-2 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-medium text-teal-400/70">Design Analysis</span>
                            <span className="text-[9px] text-slate-600">{analysis.theme} · {analysis.mood}</span>
                          </div>
                          {/* Compact color dots row */}
                          <div className="flex items-center gap-1">
                            <ColorDot {...analysis.colors.dominant} />
                            <ColorDot {...analysis.colors.secondary} />
                            <ColorDot {...analysis.colors.accent} />
                            <ColorDot {...analysis.colors.text_primary} />
                            <ColorDot {...analysis.colors.text_secondary} />
                            {analysis.colors.additional?.map((c, i) => (
                              <ColorDot key={i} {...c} />
                            ))}
                          </div>
                          <p className="text-[9px] text-slate-600 leading-snug">
                            {analysis.typography.heading_style} · {analysis.layout.style} · {analysis.layout.columns} cols
                          </p>
                          {analysis.summary && (
                            <p className="text-[9px] text-slate-600/70 italic">{analysis.summary}</p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          /* Empty state — click to browse */
          <div
            onClick={() => inputRef.current?.click()}
            className="p-4 cursor-pointer text-center hover:bg-teal-500/5 transition-all rounded-md"
          >
            {dragOver ? (
              <>
                <Upload className="h-5 w-5 text-teal-400 mx-auto mb-1" />
                <p className="text-xs text-teal-400 font-medium">Drop images here</p>
              </>
            ) : (
              <>
                <Upload className="h-5 w-5 text-slate-500 mx-auto mb-1" />
                <p className="text-xs text-slate-400">Drop design references or click to browse</p>
                <p className="text-[10px] text-slate-600 mt-0.5">AI studies these to imitate the style</p>
              </>
            )}
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          aria-label="Upload reference images"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
      </div>
    </div>
  );
}
