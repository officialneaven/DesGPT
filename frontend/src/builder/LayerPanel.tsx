import { useRef, useCallback, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useBuilderStore } from './builderStore';
import { ungroupOnCanvas } from './useBuilderKeyboard';
import LayerItem from './LayerItem';

export default function LayerPanel() {
  const layers = useBuilderStore((s) => s.layers);
  const canvas = useBuilderStore((s) => s.canvas);
  const reorderLayer = useBuilderStore((s) => s.reorderLayer);
  const syncLayers = useBuilderStore((s) => s.syncLayers);
  const pushHistory = useBuilderStore((s) => s.pushHistory);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const pages = useBuilderStore((s) => s.pages);
  const currentPageIndex = useBuilderStore((s) => s.currentPageIndex);
  const addPage = useBuilderStore((s) => s.addPage);
  const deletePage = useBuilderStore((s) => s.deletePage);
  const switchPage = useBuilderStore((s) => s.switchPage);
  const renamePage = useBuilderStore((s) => s.renamePage);

  const [editingPageIndex, setEditingPageIndex] = useState<number | null>(null);
  const [editPageName, setEditPageName] = useState('');
  const pageInputRef = useRef<HTMLInputElement>(null);

  const dragFromRef = useRef<number | null>(null);
  const dragToRef = useRef<number | null>(null);

  const handleDragStart = useCallback((index: number) => {
    dragFromRef.current = index;
  }, []);

  const handleDragOver = useCallback((index: number) => {
    dragToRef.current = index;
  }, []);

  const handleDragEnd = useCallback(() => {
    const from = dragFromRef.current;
    const to = dragToRef.current;
    if (from !== null && to !== null && from !== to) {
      reorderLayer(from, to);
    }
    dragFromRef.current = null;
    dragToRef.current = null;
  }, [reorderLayer]);

  const handleGroup = () => {
    if (!canvas || selectedIds.length < 2) return;
    import('fabric').then(({ Group: FabricGroup }) => {
      const objects = canvas.getActiveObjects();
      if (objects.length < 2) return;
      canvas.discardActiveObject();
      const group = new FabricGroup(objects);
      (group as any).id = crypto.randomUUID();
      (group as any).name = `Group ${layers.length + 1}`;
      objects.forEach((o) => canvas.remove(o));
      canvas.add(group);
      canvas.setActiveObject(group);
      canvas.requestRenderAll();
      syncLayers();
      pushHistory();
    });
  };

  const handleUngroup = () => {
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active || active.type !== 'group') return;
    ungroupOnCanvas(canvas, active);
  };

  const startPageRename = (index: number, currentName: string) => {
    setEditingPageIndex(index);
    setEditPageName(currentName);
    setTimeout(() => pageInputRef.current?.focus(), 0);
  };

  const commitPageRename = () => {
    if (editingPageIndex !== null && editPageName.trim()) {
      renamePage(editingPageIndex, editPageName.trim());
    }
    setEditingPageIndex(null);
  };

  // Display layers in reverse order (highest z-index at top, like Figma)
  const reversedLayers = [...layers].reverse();

  return (
    <div className="w-[240px] shrink-0 bg-[#0d0d14] flex flex-col h-full overflow-hidden select-none font-sans">

      {/* ===== Pages Section ===== */}
      <div className="border-b border-slate-700/50">
        {/* Pages Header */}
        <div className="h-10 flex items-center justify-between px-3">
          <span className="text-[11px] font-medium text-slate-300 tracking-wide">Pages</span>
          <button
            type="button"
            onClick={addPage}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-slate-700/50 text-slate-400 hover:text-white transition-colors"
            title="Add page"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
        {/* Page List */}
        <div className="pb-1">
          {(pages.length === 0 ? [{ id: 'default', name: 'Page 1', json: '' }] : pages).map((page, i) => {
            const isActive = pages.length === 0 ? true : i === currentPageIndex;
            const isEditing = editingPageIndex === i;
            return (
              <div
                key={page.id}
                onClick={() => pages.length > 0 && switchPage(i)}
                onDoubleClick={() => startPageRename(i, page.name)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (pages.length > 1) deletePage(i);
                }}
                className={`group flex items-center h-7 px-3 gap-2 cursor-pointer transition-colors ${
                  isActive ? 'bg-teal-500/20 text-white' : 'text-slate-400 hover:bg-slate-700/50'
                }`}
              >
                {/* Page icon */}
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="shrink-0 opacity-60">
                  <rect x="1.5" y="1.5" width="9" height="9" rx="1" stroke="currentColor" strokeWidth="1"/>
                </svg>
                {isEditing ? (
                  <input
                    ref={pageInputRef}
                    type="text"
                    value={editPageName}
                    title="Page name"
                    placeholder="Page name"
                    onChange={(e) => setEditPageName(e.target.value)}
                    onBlur={commitPageRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitPageRename();
                      if (e.key === 'Escape') setEditingPageIndex(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 bg-slate-900 border border-teal-500/50 rounded px-1 py-0 text-[11px] text-white focus:outline-none min-w-0"
                  />
                ) : (
                  <span className="text-[11px] truncate flex-1">{page.name}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ===== Layers Section ===== */}
      {/* Layers Header */}
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-700/50">
        <span className="text-[11px] font-medium text-slate-300 tracking-wide">Layers</span>
        <div className="flex items-center gap-0.5">
          {/* Group button */}
          <button
            type="button"
            title="Group (Ctrl+G)"
            onClick={handleGroup}
            disabled={selectedIds.length < 2}
            className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:bg-slate-700/50 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <rect x="1" y="1" width="5" height="5" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
              <rect x="8" y="1" width="5" height="5" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
              <rect x="1" y="8" width="5" height="5" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
              <rect x="8" y="8" width="5" height="5" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
            </svg>
          </button>
          {/* Ungroup button */}
          <button
            type="button"
            title="Ungroup (Ctrl+Shift+G)"
            onClick={handleUngroup}
            className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:bg-slate-700/50 hover:text-white transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <rect x="2" y="2" width="10" height="10" rx="0.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2"/>
            </svg>
          </button>
          {/* Filter icon */}
          <button
            type="button"
            className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:bg-slate-700/50 hover:text-white transition-colors"
            title="Filter layers"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 3.5h10M4 7h6M5.5 10.5h3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Layer list */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <AnimatePresence>
          {reversedLayers.length === 0 ? (
            <div className="text-[11px] text-slate-600 text-center pt-8 px-4">
              Add elements to see layers
            </div>
          ) : (
            reversedLayers.map((layer, i) => (
              <LayerItem
                key={layer.id}
                layer={layer}
                index={layers.length - 1 - i}
                depth={0}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
              />
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
