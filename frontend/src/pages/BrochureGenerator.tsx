import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileImage,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import BrochureConfigPanel from '../components/brochure/BrochureConfigPanel';
import BrochurePreview from '../components/brochure/BrochurePreview';
import BrochureActions from '../components/brochure/BrochureActions';
import useBrochureGeneration from '../hooks/useBrochureGeneration';
import type { BrochureConfig } from '../types';

export default function BrochureGenerator() {
  const {
    steps,
    isRunning,
    result,
    error,
    chatHistory,
    refreshKey,
    startGeneration,
    editBrochure,
    reset,
  } = useBrochureGeneration();

  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Auto-collapse sidebar when brochure is generated to maximize preview
  useEffect(() => {
    if (result && !isRunning) setSidebarOpen(false);
  }, [result, isRunning]);

  const handleGenerate = (images: File[], config: BrochureConfig, contentFile?: File, logoFile?: File) => {
    startGeneration(images, config, contentFile, logoFile);
  };

  const handleEdit = (prompt: string, config: BrochureConfig) => {
    editBrochure(prompt, config);
  };

  return (
    <div className="h-screen flex flex-col bg-[#08080c]">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-teal-900/20 bg-[#0a0a10]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-400 hover:bg-teal-500/10 transition-all"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-teal-500/20">
              <FileImage className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-100 tracking-tight">
                Brochure Studio
              </h1>
              <p className="text-[10px] text-slate-500 -mt-0.5">
                Design & export professional brochures
              </p>
            </div>
          </div>
        </div>

        {/* Top bar actions when result available */}
        {result && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <BrochureActions
              brochureId={result.brochure_id}
              previewUrl={result.preview_url}
              paperSize={result.paper_size}
              onReset={reset}
              layout="horizontal"
            />
          </motion.div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar - Config */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="shrink-0 border-r border-teal-900/15 bg-[#0b0b12] overflow-hidden"
            >
              <div className="w-85 h-full overflow-y-auto custom-scrollbar p-4">
                <BrochureConfigPanel
                  onGenerate={handleGenerate}
                  onEdit={handleEdit}
                  isRunning={isRunning}
                  hasResult={!!result}
                  chatHistory={chatHistory}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center - Preview Canvas (pipeline progress + brochure preview) */}
        <div className="flex-1 flex flex-col min-w-0">
          <BrochurePreview
            previewUrl={result?.preview_url || null}
            brochureId={result?.brochure_id || null}
            refreshKey={refreshKey}
            steps={steps}
            isRunning={isRunning}
            error={error}
          />
        </div>
      </div>
    </div>
  );
}
