import { create } from 'zustand';
import type { Canvas as FabricCanvas } from 'fabric';
import type {
  ActiveTool, LayerInfo, PaperSize, SnapConfig, GuideLine,
  ContextMenuState, ClipboardItem, PageInfo, AlignAction,
} from './builder.types';
import { BUILDER_PAPER_SIZES, BIFOLD_KEYS } from './builder.types';

// --- Auto-save helpers ---
const AUTOSAVE_KEY = 'builder_autosave';
const AUTOSAVE_DELAY = 1500; // ms
let _autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

interface AutoSaveData {
  canvasJson: string;
  paperSizeKey: string;
  pages: PageInfo[];
  currentPageIndex: number;
  savedAt: number;
}

function scheduleAutoSave(get: () => BuilderState) {
  if (_autoSaveTimer) clearTimeout(_autoSaveTimer);
  _autoSaveTimer = setTimeout(() => {
    const { canvas, paperSize, pages, currentPageIndex } = get();
    if (!canvas) return;
    try {
      const data: AutoSaveData = {
        canvasJson: JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame'])),
        paperSizeKey: paperSize.key,
        pages,
        currentPageIndex,
        savedAt: Date.now(),
      };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
    } catch { /* localStorage full or unavailable */ }
  }, AUTOSAVE_DELAY);
}

export function loadAutoSave(): AutoSaveData | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as AutoSaveData;
    // Discard saves older than 7 days
    if (Date.now() - data.savedAt > 7 * 24 * 60 * 60 * 1000) return null;
    return data;
  } catch { return null; }
}

export function clearAutoSave() {
  localStorage.removeItem(AUTOSAVE_KEY);
}

interface BuilderState {
  canvas: FabricCanvas | null;
  setCanvas: (c: FabricCanvas | null) => void;
  activeTool: ActiveTool;
  setActiveTool: (tool: ActiveTool) => void;
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  layers: LayerInfo[];
  syncLayers: () => void;
  renameLayer: (id: string, name: string) => void;
  toggleVisibility: (id: string) => void;
  toggleLock: (id: string) => void;
  reorderLayer: (fromIndex: number, toIndex: number) => void;
  paperSize: PaperSize;
  setPaperSize: (ps: PaperSize) => void;
  zoom: number;
  setZoom: (z: number) => void;
  undoStack: string[];
  redoStack: string[];
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  polygonPoints: Array<{ x: number; y: number }>;
  isDrawingPolygon: boolean;
  setIsDrawingPolygon: (v: boolean) => void;
  addPolygonPoint: (pt: { x: number; y: number }) => void;
  clearPolygonPoints: () => void;
  aiModalOpen: boolean;
  aiTargetObjectId: string | null;
  openAIModal: (objectId: string) => void;
  closeAIModal: () => void;
  exportModalOpen: boolean;
  setExportModalOpen: (open: boolean) => void;
  // Snap & Grid
  snapConfig: SnapConfig;
  setSnapConfig: (cfg: Partial<SnapConfig>) => void;
  activeGuides: GuideLine[];
  setActiveGuides: (guides: GuideLine[]) => void;
  // Context menu
  contextMenu: ContextMenuState;
  showContextMenu: (x: number, y: number, targetId: string | null) => void;
  hideContextMenu: () => void;
  // Clipboard
  clipboard: ClipboardItem | null;
  setClipboard: (item: ClipboardItem | null) => void;
  // Multi-page
  pages: PageInfo[];
  currentPageIndex: number;
  addPage: () => void;
  deletePage: (index: number) => void;
  switchPage: (index: number) => void;
  renamePage: (index: number, name: string) => void;
  duplicatePage: (index: number) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  // Page thumbnails (real-time)
  pageThumbnails: Record<string, string>;
  setPageThumbnail: (pageId: string, dataUrl: string) => void;
  // Alignment
  alignObjects: (action: AlignAction) => void;
  // Brochure editing
  brochureId: string | null;
  imageSlots: Record<string, number>; // objectId → slot number
  setBrochureId: (id: string | null) => void;
  setImageSlot: (objectId: string, slot: number) => void;
  // Internal loading guard (prevents concurrent async ops)
  _loading: boolean;
}

function getLayerType(obj: { type?: string }): LayerInfo['type'] {
  const t = (obj.type || '').toLowerCase();
  if (t === 'rect') return 'rect';
  if (t === 'ellipse') return 'ellipse';
  if (t === 'polygon') return 'polygon';
  if (t.includes('text')) return 'text';
  if (t === 'image') return 'image';
  if (t === 'line') return 'line';
  if (t === 'path') return 'path';
  if (t === 'group' || t === 'activeselection') return 'group';
  return 'rect';
}

export const useBuilderStore = create<BuilderState>((set, get) => ({
  _loading: false,
  canvas: null,
  setCanvas: (c) => set({ canvas: c }),
  activeTool: 'select' as ActiveTool,

  // Brochure editing
  brochureId: null,
  imageSlots: {},
  setBrochureId: (id) => set({ brochureId: id }),
  setImageSlot: (objectId, slot) => set((s) => ({
    imageSlots: { ...s.imageSlots, [objectId]: slot },
  })),
  setActiveTool: (tool) => set({ activeTool: tool }),
  selectedIds: [],
  setSelectedIds: (ids) => set({ selectedIds: ids }),

  // Layers
  layers: [],
  syncLayers: () => {
    const { canvas } = get();
    if (!canvas) return;
    const layers: LayerInfo[] = canvas.getObjects()
      .filter((o: any) => !o.id?.startsWith('__'))
      .map((o: any) => ({
        id: o.id || '',
        name: o.name || o.type || 'Object',
        type: getLayerType(o),
        visible: o.visible !== false,
        locked: !o.selectable,
        groupId: null,
      }));
    set({ layers });
  },
  renameLayer: (id, name) => {
    const { canvas } = get();
    if (!canvas) return;
    const obj = canvas.getObjects().find((o: any) => o.id === id);
    if (obj) { (obj as any).name = name; get().syncLayers(); }
  },
  toggleVisibility: (id) => {
    const { canvas } = get();
    if (!canvas) return;
    const obj = canvas.getObjects().find((o: any) => o.id === id);
    if (obj) { obj.visible = !obj.visible; canvas.requestRenderAll(); get().syncLayers(); }
  },
  toggleLock: (id) => {
    const { canvas } = get();
    if (!canvas) return;
    const obj = canvas.getObjects().find((o: any) => o.id === id);
    if (obj) {
      const locked = obj.selectable !== false;
      obj.selectable = !locked;
      obj.evented = !locked;
      canvas.requestRenderAll();
      get().syncLayers();
    }
  },
  reorderLayer: (fromIndex, toIndex) => {
    const { canvas } = get();
    if (!canvas) return;
    const objects = canvas.getObjects().filter((o: any) => !o.id?.startsWith('__'));
    const obj = objects[fromIndex];
    if (!obj) return;
    const offset = canvas.getObjects().findIndex((o: any) => !o.id?.startsWith('__'));
    canvas.remove(obj);
    canvas.insertAt(toIndex + offset, obj);
    canvas.requestRenderAll();
    get().syncLayers();
    get().pushHistory();
  },

  paperSize: BUILDER_PAPER_SIZES[0],
  setPaperSize: (ps) => {
    set({ paperSize: ps });
    // Auto-create Front/Back pages for bifold layouts
    if (BIFOLD_KEYS.includes(ps.key)) {
      const { pages, canvas } = get();
      const hasFaces = pages.some((p) => p.face);
      if (!hasFaces) {
        // Save current canvas to first page, create 2-page bifold
        const currentJson = canvas
          ? JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']))
          : '';
        set({
          pages: [
            { id: crypto.randomUUID(), name: 'Front', json: currentJson, face: 'front' as const },
            { id: crypto.randomUUID(), name: 'Back', json: '', face: 'back' as const },
          ],
          currentPageIndex: 0,
        });
      }
    }
  },
  zoom: 1,
  setZoom: (z) => set({ zoom: z }),

  // History
  undoStack: [],
  redoStack: [],
  pushHistory: () => {
    const { canvas } = get();
    if (!canvas) return;
    const json = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    set((s) => ({ undoStack: [...s.undoStack.slice(-49), json], redoStack: [] }));
    scheduleAutoSave(get);
  },
  undo: () => {
    const { canvas, undoStack, _loading } = get();
    if (!canvas || undoStack.length === 0 || _loading) return;
    const cur = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    const prev = undoStack[undoStack.length - 1];
    set((s) => ({ undoStack: s.undoStack.slice(0, -1), redoStack: [...s.redoStack, cur], _loading: true }));
    canvas.loadFromJSON(JSON.parse(prev)).then(() => {
      canvas.getObjects().forEach((o) => o.setCoords());
      canvas.requestRenderAll();
      set({ _loading: false });
      get().syncLayers();
    });
  },
  redo: () => {
    const { canvas, redoStack, _loading } = get();
    if (!canvas || redoStack.length === 0 || _loading) return;
    const cur = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    const next = redoStack[redoStack.length - 1];
    set((s) => ({ redoStack: s.redoStack.slice(0, -1), undoStack: [...s.undoStack, cur], _loading: true }));
    canvas.loadFromJSON(JSON.parse(next)).then(() => {
      canvas.getObjects().forEach((o) => o.setCoords());
      canvas.requestRenderAll();
      set({ _loading: false });
      get().syncLayers();
    });
  },

  // Polygon
  polygonPoints: [],
  isDrawingPolygon: false,
  setIsDrawingPolygon: (v) => set({ isDrawingPolygon: v }),
  addPolygonPoint: (pt) => set((s) => ({ polygonPoints: [...s.polygonPoints, pt] })),
  clearPolygonPoints: () => set({ polygonPoints: [], isDrawingPolygon: false }),

  // AI Modal
  aiModalOpen: false,
  aiTargetObjectId: null,
  openAIModal: (objectId) => set({ aiModalOpen: true, aiTargetObjectId: objectId }),
  closeAIModal: () => set({ aiModalOpen: false, aiTargetObjectId: null }),

  // Export
  exportModalOpen: false,
  setExportModalOpen: (open) => set({ exportModalOpen: open }),

  // --- Snap & Grid ---
  snapConfig: { enabled: true, gridSize: 10, showGrid: true, snapToObjects: true, snapThreshold: 5 },
  setSnapConfig: (cfg) => set((s) => ({ snapConfig: { ...s.snapConfig, ...cfg } })),
  activeGuides: [],
  setActiveGuides: (guides) => set({ activeGuides: guides }),

  // --- Context menu ---
  contextMenu: { visible: false, x: 0, y: 0, targetId: null },
  showContextMenu: (x, y, targetId) => set({ contextMenu: { visible: true, x, y, targetId } }),
  hideContextMenu: () => set({ contextMenu: { visible: false, x: 0, y: 0, targetId: null } }),

  // --- Clipboard ---
  clipboard: null,
  setClipboard: (item) => set({ clipboard: item }),

  // --- Multi-page ---
  pages: [],
  currentPageIndex: 0,
  addPage: () => {
    const { canvas, pages, currentPageIndex } = get();
    if (!canvas) return;
    const currentJson = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    const updated = [...pages];
    if (updated[currentPageIndex]) {
      updated[currentPageIndex] = { ...updated[currentPageIndex], json: currentJson };
    } else {
      updated.push({ id: crypto.randomUUID(), name: `Page ${currentPageIndex + 1}`, json: currentJson });
    }
    updated.push({ id: crypto.randomUUID(), name: `Page ${updated.length + 1}`, json: '' });
    set({ pages: updated, currentPageIndex: updated.length - 1 });
    const objs = canvas.getObjects().filter((o: any) => !o.id?.startsWith('__'));
    objs.forEach((o) => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    get().syncLayers();
  },
  deletePage: (index) => {
    const { pages, canvas, _loading } = get();
    if (pages.length <= 1 || _loading) return;
    const updated = pages.filter((_, i) => i !== index);
    const newIdx = Math.min(index, updated.length - 1);
    set({ pages: updated, currentPageIndex: newIdx, _loading: true });
    if (canvas && updated[newIdx]?.json) {
      canvas.loadFromJSON(JSON.parse(updated[newIdx].json)).then(() => {
        canvas.getObjects().forEach((o) => o.setCoords());
        canvas.requestRenderAll();
        set({ _loading: false });
        get().syncLayers();
      });
    } else {
      set({ _loading: false });
    }
  },
  switchPage: (index) => {
    const { canvas, pages, currentPageIndex, _loading } = get();
    if (!canvas || index === currentPageIndex || _loading) return;
    const currentJson = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    const updated = [...pages];
    if (updated[currentPageIndex]) updated[currentPageIndex] = { ...updated[currentPageIndex], json: currentJson };
    set({ pages: updated, currentPageIndex: index, _loading: true });

    // Update face label on canvas
    const faceLabel = canvas.getObjects().find((o: any) => o.id === '__face_label') as any;
    const targetPage = updated[index];
    if (targetPage?.face) {
      if (faceLabel) {
        faceLabel.set({
          text: targetPage.face.toUpperCase(),
          fill: targetPage.face === 'front' ? '#2dd4bf' : '#a78bfa',
        });
      }
    } else if (faceLabel) {
      canvas.remove(faceLabel);
    }

    if (updated[index]?.json) {
      canvas.loadFromJSON(JSON.parse(updated[index].json)).then(() => {
        canvas.getObjects().forEach((o) => o.setCoords());
        canvas.requestRenderAll();
        set({ _loading: false });
        get().syncLayers();
      });
    } else {
      set({ _loading: false });
    }
  },
  renamePage: (index, name) => {
    set((s) => {
      const pages = [...s.pages];
      if (pages[index]) pages[index] = { ...pages[index], name };
      return { pages };
    });
  },
  duplicatePage: (index) => {
    const { canvas, pages, currentPageIndex, _loading } = get();
    if (!canvas || _loading) return;
    const currentJson = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    const updated = [...pages];
    if (updated[currentPageIndex]) {
      updated[currentPageIndex] = { ...updated[currentPageIndex], json: currentJson };
    }
    const source = updated[index];
    if (!source) return;
    const dup: PageInfo = {
      id: crypto.randomUUID(),
      name: `${source.name} (copy)`,
      json: index === currentPageIndex ? currentJson : source.json,
    };
    updated.splice(index + 1, 0, dup);
    set({ pages: updated, currentPageIndex: index + 1, _loading: true });
    if (dup.json) {
      canvas.loadFromJSON(JSON.parse(dup.json)).then(() => {
        canvas.getObjects().forEach((o) => o.setCoords());
        canvas.requestRenderAll();
        set({ _loading: false });
        get().syncLayers();
        scheduleAutoSave(get);
      });
    } else {
      set({ _loading: false });
    }
  },
  reorderPages: (fromIndex, toIndex) => {
    const { canvas, pages, currentPageIndex } = get();
    if (!canvas || fromIndex === toIndex) return;
    // Save current canvas to current page first
    const currentJson = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));
    const updated = [...pages];
    if (updated[currentPageIndex]) {
      updated[currentPageIndex] = { ...updated[currentPageIndex], json: currentJson };
    }
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    // Track where current page moved to
    let newCurrent = currentPageIndex;
    if (currentPageIndex === fromIndex) {
      newCurrent = toIndex;
    } else {
      if (currentPageIndex > fromIndex) newCurrent--;
      if (currentPageIndex >= toIndex) newCurrent++;
    }
    set({ pages: updated, currentPageIndex: Math.max(0, Math.min(newCurrent, updated.length - 1)) });
    scheduleAutoSave(get);
  },

  // --- Page thumbnails ---
  pageThumbnails: {},
  setPageThumbnail: (pageId, dataUrl) => set((s) => ({
    pageThumbnails: { ...s.pageThumbnails, [pageId]: dataUrl },
  })),

  // --- Alignment ---
  alignObjects: (action) => {
    const { canvas } = get();
    if (!canvas) return;
    const selected = canvas.getActiveObjects();
    if (selected.length === 0) return;

    const paperObj = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
    const pL = paperObj?.left || 0, pT = paperObj?.top || 0;
    const pW = paperObj?.getScaledWidth() || canvas.width!;
    const pH = paperObj?.getScaledHeight() || canvas.height!;

    if (selected.length === 1) {
      const obj = selected[0];
      const w = obj.getScaledWidth(), h = obj.getScaledHeight();
      switch (action) {
        case 'align-left': obj.set('left', pL); break;
        case 'align-center-h': obj.set('left', pL + (pW - w) / 2); break;
        case 'align-right': obj.set('left', pL + pW - w); break;
        case 'align-top': obj.set('top', pT); break;
        case 'align-center-v': obj.set('top', pT + (pH - h) / 2); break;
        case 'align-bottom': obj.set('top', pT + pH - h); break;
      }
      obj.setCoords();
    } else {
      const bounds = {
        left: Math.min(...selected.map((o) => o.left || 0)),
        top: Math.min(...selected.map((o) => o.top || 0)),
        right: Math.max(...selected.map((o) => (o.left || 0) + o.getScaledWidth())),
        bottom: Math.max(...selected.map((o) => (o.top || 0) + o.getScaledHeight())),
      };
      switch (action) {
        case 'align-left': selected.forEach((o) => { o.set('left', bounds.left); o.setCoords(); }); break;
        case 'align-center-h': { const cx = (bounds.left + bounds.right) / 2; selected.forEach((o) => { o.set('left', cx - o.getScaledWidth() / 2); o.setCoords(); }); break; }
        case 'align-right': selected.forEach((o) => { o.set('left', bounds.right - o.getScaledWidth()); o.setCoords(); }); break;
        case 'align-top': selected.forEach((o) => { o.set('top', bounds.top); o.setCoords(); }); break;
        case 'align-center-v': { const cy = (bounds.top + bounds.bottom) / 2; selected.forEach((o) => { o.set('top', cy - o.getScaledHeight() / 2); o.setCoords(); }); break; }
        case 'align-bottom': selected.forEach((o) => { o.set('top', bounds.bottom - o.getScaledHeight()); o.setCoords(); }); break;
        case 'distribute-h': {
          if (selected.length < 3) break;
          const sorted = [...selected].sort((a, b) => (a.left || 0) - (b.left || 0));
          const tw = sorted.reduce((s, o) => s + o.getScaledWidth(), 0);
          const gap = (bounds.right - bounds.left - tw) / (sorted.length - 1);
          let x = bounds.left;
          sorted.forEach((o) => { o.set('left', x); o.setCoords(); x += o.getScaledWidth() + gap; });
          break;
        }
        case 'distribute-v': {
          if (selected.length < 3) break;
          const sorted = [...selected].sort((a, b) => (a.top || 0) - (b.top || 0));
          const th = sorted.reduce((s, o) => s + o.getScaledHeight(), 0);
          const gap = (bounds.bottom - bounds.top - th) / (sorted.length - 1);
          let y = bounds.top;
          sorted.forEach((o) => { o.set('top', y); o.setCoords(); y += o.getScaledHeight() + gap; });
          break;
        }
      }
    }

    // Flip
    if (action === 'flip-h') { selected.forEach((o) => { o.set('flipX', !o.flipX); o.setCoords(); }); }
    else if (action === 'flip-v') { selected.forEach((o) => { o.set('flipY', !o.flipY); o.setCoords(); }); }

    // Z-index
    else if (action === 'bring-front') selected.forEach((o) => canvas.bringObjectToFront(o));
    else if (action === 'bring-forward') selected.forEach((o) => canvas.bringObjectForward(o));
    else if (action === 'send-backward') selected.forEach((o) => canvas.sendObjectBackwards(o));
    else if (action === 'send-back') selected.forEach((o) => canvas.sendObjectToBack(o));

    canvas.requestRenderAll();
    get().syncLayers();
    get().pushHistory();
  },
}));
