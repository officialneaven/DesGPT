import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Library, Moon, Sun, Layers } from 'lucide-react';
import type { SkeletonTemplate, TemplateCategory } from '../../types';
import { getTemplatePreviewUrl } from '../../api/brochure';

interface TemplateLibraryModalProps {
  open: boolean;
  onClose: () => void;
  templates: SkeletonTemplate[];
  selectedId: number | null;
  onSelect: (template: SkeletonTemplate) => void;
}

const CATEGORIES: { key: TemplateCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'bifold', label: 'Bifold' },
  { key: 'trifold', label: 'Trifold' },
  { key: 'catalogue', label: 'Catalogue' },
  { key: 'flyer', label: 'Flyer' },
];

function deriveCategory(t: SkeletonTemplate): TemplateCategory {
  if (t.category) return t.category;
  if (t.filename.includes('bifold')) return 'bifold';
  if (t.filename.includes('trifold')) return 'trifold';
  if (t.filename.includes('catalogue')) return 'catalogue';
  return 'flyer';
}

export default function TemplateLibraryModal({
  open,
  onClose,
  templates,
  selectedId,
  onSelect,
}: TemplateLibraryModalProps) {
  const [activeCategory, setActiveCategory] = useState<TemplateCategory | 'all'>('all');

  const categorized = useMemo(
    () => templates.map((t) => ({ ...t, category: deriveCategory(t) })),
    [templates],
  );

  const filtered = useMemo(
    () => activeCategory === 'all' ? categorized : categorized.filter((t) => t.category === activeCategory),
    [categorized, activeCategory],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: categorized.length };
    for (const t of categorized) counts[t.category] = (counts[t.category] || 0) + 1;
    return counts;
  }, [categorized]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0d0d14] border border-slate-700/50 rounded-xl w-[900px] max-h-[85vh] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/50">
              <div className="flex items-center gap-2">
                <Library className="h-4 w-4 text-teal-400" />
                <h2 className="text-sm font-medium text-slate-200">Template Library</h2>
                <span className="text-[10px] text-slate-500 ml-1">{templates.length} templates</span>
              </div>
              <button
                type="button"
                title="Close"
                onClick={onClose}
                className="text-slate-500 hover:text-slate-300 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Category Tabs */}
            <div className="flex gap-1.5 px-5 py-3 border-b border-slate-800/30">
              {CATEGORIES.map(({ key, label }) => {
                const count = categoryCounts[key] || 0;
                const isActive = activeCategory === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveCategory(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-teal-500/15 text-teal-400 border border-teal-500/25'
                        : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/40 border border-transparent'
                    }`}
                  >
                    {label}
                    {count > 0 && (
                      <span className={`ml-1.5 text-[10px] ${isActive ? 'text-teal-400/70' : 'text-slate-600'}`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Template Grid */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
              {filtered.length > 0 ? (
                <div className="grid grid-cols-3 gap-4">
                  {filtered.map((t) => (
                    <TemplateCard
                      key={t.id}
                      template={t}
                      isSelected={selectedId === t.id}
                      onSelect={() => {
                        onSelect(t);
                        onClose();
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Layers className="h-10 w-10 mb-3 opacity-30" />
                  <p className="text-sm font-medium">Coming Soon</p>
                  <p className="text-xs mt-1 opacity-60">
                    {activeCategory.charAt(0).toUpperCase() + activeCategory.slice(1)} templates are being designed
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ─── Template Card with iframe preview ─── */

function TemplateCard({
  template,
  isSelected,
  onSelect,
}: {
  template: SkeletonTemplate & { category: TemplateCategory };
  isSelected: boolean;
  onSelect: () => void;
}) {
  const previewUrl = getTemplatePreviewUrl(template.style, template.id);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group rounded-lg overflow-hidden border transition-all text-left ${
        isSelected
          ? 'border-teal-500/50 ring-1 ring-teal-500/20 bg-teal-500/5'
          : 'border-slate-800/50 hover:border-slate-600/50 bg-[#0a0a12]'
      }`}
    >
      {/* Preview iframe container */}
      <div className="relative w-full overflow-hidden bg-slate-900/50" style={{ height: 180 }}>
        <iframe
          src={previewUrl}
          title={`Template ${template.id}`}
          sandbox="allow-same-origin"
          loading="lazy"
          className="absolute top-0 left-0 border-0 pointer-events-none origin-top-left"
          style={{
            width: 1057,
            height: 816,
            transform: 'scale(0.26)',
            transformOrigin: 'top left',
          }}
        />
        {/* Hover overlay */}
        <div className="absolute inset-0 bg-teal-500/0 group-hover:bg-teal-500/5 transition-colors flex items-center justify-center">
          <span className="opacity-0 group-hover:opacity-100 transition-opacity text-xs font-medium text-teal-400 bg-black/60 px-3 py-1.5 rounded-full">
            Use Template
          </span>
        </div>
      </div>

      {/* Info */}
      <div className="px-3 py-2.5 border-t border-slate-800/30">
        <div className="flex items-center gap-2">
          {template.theme === 'dark' ? (
            <Moon className="h-3 w-3 text-indigo-400 shrink-0" />
          ) : (
            <Sun className="h-3 w-3 text-amber-400 shrink-0" />
          )}
          <span className="text-[11px] font-medium text-slate-300 truncate">{template.name}</span>
        </div>
        <p className="text-[10px] text-slate-500 mt-1 truncate leading-tight">{template.layout}</p>
      </div>
    </button>
  );
}
