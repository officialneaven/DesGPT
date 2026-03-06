import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileImage,
  ImagePlus,
  Sparkles,
  Brain,
  Code,
  Merge,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { PipelineStep } from '../../types';

interface BrochurePreviewProps {
  previewUrl: string | null;
  brochureId: string | null;
  refreshKey?: number;
  steps?: PipelineStep[];
  isRunning?: boolean;
  error?: string | null;
}

const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5];

/** Map step icon strings to Lucide components */
const STEP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  image: ImagePlus,
  sparkles: Sparkles,
  brain: Brain,
  code: Code,
  merge: Merge,
};

const fade = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12 },
  transition: { duration: 0.35, ease: 'easeInOut' },
};

export default function BrochurePreview({
  previewUrl,
  brochureId,
  refreshKey = 0,
  steps = [],
  isRunning = false,
  error = null,
}: BrochurePreviewProps) {
  const [zoomIndex, setZoomIndex] = useState(2);
  const zoom = ZOOM_LEVELS[zoomIndex];

  const zoomIn = () => setZoomIndex((i) => Math.min(i + 1, ZOOM_LEVELS.length - 1));
  const zoomOut = () => setZoomIndex((i) => Math.max(i - 1, 0));
  const resetZoom = () => setZoomIndex(2);

  const hasPreview = !!(previewUrl && brochureId);
  const hasActivity = isRunning || error || steps.some((s) => s.status !== 'idle' && s.status !== 'pending');

  // Determine which view to show
  const view = hasPreview ? 'preview' : hasActivity ? 'pipeline' : 'empty';

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#0c0c14]">
      {/* Zoom Toolbar — only when preview is visible */}
      <AnimatePresence>
        {view === 'preview' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center justify-center gap-1 px-3 py-1.5 border-b border-slate-800/20"
          >
            <button
              type="button"
              onClick={zoomOut}
              disabled={zoomIndex === 0}
              className="p-1 rounded text-slate-500 hover:text-slate-300 disabled:opacity-30 transition-all"
              title="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[11px] text-slate-500 min-w-10 text-center font-mono">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={zoomIn}
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              className="p-1 rounded text-slate-500 hover:text-slate-300 disabled:opacity-30 transition-all"
              title="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              className="p-1 rounded text-slate-500 hover:text-slate-300 transition-all"
              title="Reset zoom"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
            <div className="w-px h-3.5 bg-slate-800/40 mx-2" />
            <a
              href={`${window.location.origin}/api${previewUrl}${refreshKey ? `?t=${refreshKey}` : ''}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] text-teal-500/70 hover:text-teal-400 transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              Open
            </a>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main content area */}
      <div className="flex-1 overflow-auto relative">
        <AnimatePresence mode="wait">
          {/* ═══ Empty state ═══ */}
          {view === 'empty' && (
            <motion.div
              key="empty"
              {...fade}
              className="absolute inset-0 flex items-center justify-center"
            >
              <div className="text-center">
                <div className="h-20 w-16 rounded-lg border-2 border-dashed border-slate-800/60 flex items-center justify-center mx-auto mb-4">
                  <FileImage className="h-6 w-6 text-slate-700" />
                </div>
                <p className="text-sm text-slate-500 font-medium">Preview Canvas</p>
                <p className="text-xs text-slate-600 mt-1">
                  Your brochure will appear here after generation
                </p>
              </div>
            </motion.div>
          )}

          {/* ═══ Pipeline progress ═══ */}
          {view === 'pipeline' && (
            <motion.div
              key="pipeline"
              {...fade}
              className="absolute inset-0 flex items-center justify-center"
            >
              <div className="w-80">
                {/* Header */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.1 }}
                  className="text-center mb-8"
                >
                  <div className="h-10 w-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center mx-auto mb-3">
                    {isRunning ? (
                      <Loader2 className="h-5 w-5 text-teal-400 animate-spin" />
                    ) : error ? (
                      <AlertCircle className="h-5 w-5 text-red-400" />
                    ) : (
                      <Check className="h-5 w-5 text-emerald-400" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-300">
                    {isRunning ? 'Generating Brochure' : error ? 'Generation Failed' : 'Complete'}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {isRunning
                      ? 'Processing pipeline steps...'
                      : error
                        ? 'An error occurred during generation'
                        : 'All steps completed'}
                  </p>
                </motion.div>

                {/* Pipeline steps */}
                <div className="space-y-0">
                  {steps.map((step, idx) => {
                    const Icon = STEP_ICONS[step.icon] || Sparkles;
                    const isCompleted = step.status === 'completed';
                    const isActive = step.status === 'running';
                    const isError = step.status === 'error';
                    const isPending = step.status === 'pending' || step.status === 'idle';
                    const isLast = idx === steps.length - 1;
                    const elapsed =
                      step.completedAt && step.startedAt
                        ? ((step.completedAt - step.startedAt) / 1000).toFixed(1)
                        : null;

                    return (
                      <motion.div
                        key={step.step}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.15 + idx * 0.08, duration: 0.3 }}
                      >
                        <div className="flex items-start gap-3">
                          {/* Indicator column */}
                          <div className="flex flex-col items-center shrink-0">
                            {/* Circle */}
                            <div
                              className={`h-8 w-8 rounded-lg flex items-center justify-center transition-all duration-500 ${
                                isCompleted
                                  ? 'bg-emerald-500/15 border border-emerald-500/30'
                                  : isActive
                                    ? 'bg-teal-500/15 border border-teal-500/30 shadow-lg shadow-teal-500/10'
                                    : isError
                                      ? 'bg-red-500/15 border border-red-500/30'
                                      : 'bg-slate-800/40 border border-slate-700/30'
                              }`}
                            >
                              {isCompleted ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : isActive ? (
                                <Icon className="h-3.5 w-3.5 text-teal-400 animate-pulse" />
                              ) : isError ? (
                                <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                              ) : (
                                <Icon className="h-3.5 w-3.5 text-slate-600" />
                              )}
                            </div>
                            {/* Connector line */}
                            {!isLast && (
                              <div className="relative w-px h-5 my-0.5">
                                <div
                                  className={`absolute inset-0 transition-all duration-500 ${
                                    isCompleted
                                      ? 'bg-emerald-500/40'
                                      : isActive
                                        ? 'bg-linear-to-b from-teal-500/40 to-slate-700/20'
                                        : 'bg-slate-700/20'
                                  }`}
                                />
                                {isActive && (
                                  <motion.div
                                    className="absolute top-0 left-0 w-full bg-teal-400/60"
                                    animate={{ height: ['0%', '100%'] }}
                                    transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                                  />
                                )}
                              </div>
                            )}
                          </div>

                          {/* Content */}
                          <div className="pt-1 pb-3 min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-medium transition-colors duration-300 ${
                                  isCompleted
                                    ? 'text-emerald-400/90'
                                    : isActive
                                      ? 'text-teal-300'
                                      : isError
                                        ? 'text-red-400'
                                        : 'text-slate-500'
                                }`}
                              >
                                {step.label}
                              </span>
                              {elapsed && (
                                <span className="text-[10px] text-slate-600 font-mono shrink-0">
                                  {elapsed}s
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-[10px] mt-0.5 transition-colors duration-300 ${
                                isActive ? 'text-teal-400/60' : 'text-slate-600'
                              }`}
                            >
                              {step.sublabel}
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Error message */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-4 p-3 rounded-lg bg-red-500/8 border border-red-500/15"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-3.5 w-3.5 text-red-400 mt-0.5 shrink-0" />
                        <p className="text-xs text-red-400/90">{error}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {/* ═══ Brochure preview ═══ */}
          {view === 'preview' && (
            <motion.div
              key="preview"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="p-8 brochure-canvas h-full"
            >
              <motion.div
                animate={{ scale: zoom }}
                transition={{ type: 'spring', damping: 20 }}
                className="mx-auto origin-top"
              >
                <iframe
                  src={`${window.location.origin}/api${previewUrl}${refreshKey ? `?t=${refreshKey}` : ''}`}
                  title="Brochure Preview"
                  className="w-full bg-white rounded shadow-2xl shadow-black/40 ring-1 ring-white/5 brochure-iframe"
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
