import { useRef } from 'react';
import { Plus, ChevronDown } from 'lucide-react';
import { useBuilderStore } from './builderStore';
import { BIFOLD_KEYS } from './builder.types';

export default function PageBar() {
  const pages = useBuilderStore((s) => s.pages);
  const currentPageIndex = useBuilderStore((s) => s.currentPageIndex);
  const paperSize = useBuilderStore((s) => s.paperSize);
  const pageThumbnails = useBuilderStore((s) => s.pageThumbnails);
  const addPage = useBuilderStore((s) => s.addPage);
  const switchPage = useBuilderStore((s) => s.switchPage);
  const duplicatePage = useBuilderStore((s) => s.duplicatePage);

  const dragIndexRef = useRef<number | null>(null);
  const isBifold = BIFOLD_KEYS.includes(paperSize.key);

  // Thumbnail size (proportional to paper, Canva-like)
  const thumbH = 72;
  const aspect = paperSize.widthMm / paperSize.heightMm;
  const thumbW = Math.round(thumbH * aspect);

  const handleDragStart = (i: number) => { dragIndexRef.current = i; };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
  const handleDrop = (e: React.DragEvent, to: number) => {
    e.preventDefault();
    const from = dragIndexRef.current;
    if (from !== null && from !== to) useBuilderStore.getState().reorderPages(from, to);
    dragIndexRef.current = null;
  };

  return (
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-3 z-10 bg-[#1a1a25]/90 backdrop-blur-sm rounded-xl px-3 py-2 border border-slate-700/40 shadow-2xl">
      {pages.map((page, i) => {
        const isActive = i === currentPageIndex;
        const thumb = pageThumbnails[page.id];

        return (
          <div
            key={page.id}
            draggable={!isBifold}
            onDragStart={() => handleDragStart(i)}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, i)}
            onClick={() => switchPage(i)}
            className="relative flex flex-col items-center cursor-pointer select-none group"
          >
            {/* Face chip for bifold */}
            {page.face && (
              <span className={`absolute -top-3 left-1/2 -translate-x-1/2 z-10 px-1.5 py-px rounded text-[7px] font-bold uppercase tracking-widest whitespace-nowrap ${
                page.face === 'front'
                  ? 'bg-teal-500/20 text-teal-400 border border-teal-500/40'
                  : 'bg-violet-500/20 text-violet-400 border border-violet-500/40'
              }`}>
                {page.face}
              </span>
            )}

            {/* Thumbnail */}
            <div
              className={`relative rounded-md overflow-hidden transition-all ${
                isActive
                  ? 'ring-2 ring-teal-500 ring-offset-1 ring-offset-[#1a1a25]'
                  : 'ring-1 ring-slate-600/40 opacity-70 hover:opacity-100 hover:ring-slate-500/60'
              }`}
              style={{ width: thumbW, height: thumbH }}
            >
              {thumb ? (
                <img src={thumb} alt={page.name} className="w-full h-full object-cover" draggable={false} />
              ) : (
                <div className="w-full h-full bg-white" />
              )}

              {/* Page number overlay */}
              <span className={`absolute bottom-0.5 left-1 text-[9px] font-bold ${
                isActive ? 'text-slate-700' : 'text-slate-500'
              }`}>
                {i + 1}
              </span>
            </div>
          </div>
        );
      })}

      {/* Add page + menu buttons (Canva-style) */}
      {!isBifold && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Add Page"
            onClick={addPage}
            className="flex items-center justify-center h-8 w-8 rounded-lg bg-slate-700/40 text-slate-400 hover:text-white hover:bg-slate-600/50 transition-all"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Page options"
            onClick={() => {
              if (pages[currentPageIndex]) duplicatePage(currentPageIndex);
            }}
            className="flex items-center justify-center h-8 w-6 rounded-lg bg-slate-700/40 text-slate-400 hover:text-white hover:bg-slate-600/50 transition-all"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
