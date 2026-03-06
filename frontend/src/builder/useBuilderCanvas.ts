import { useEffect, useRef, useCallback } from 'react';
import { Canvas, Rect, Ellipse, Line, Textbox, Polygon, FabricObject, Point, PencilBrush } from 'fabric';
import { useBuilderStore, loadAutoSave } from './builderStore';
import { ungroupOnCanvas } from './useBuilderKeyboard';
import { MM_TO_PX, BUILDER_PAPER_SIZES } from './builder.types';
import type { GuideLine } from './builder.types';

FabricObject.customProperties = ['id', 'name', 'isArrow', 'isFrame'];

// ---- Figma-like bounding box styling ----
FabricObject.prototype.set({
  borderColor: '#2563eb',
  borderScaleFactor: 1.5,
  cornerColor: '#ffffff',
  cornerStrokeColor: '#2563eb',
  cornerSize: 8,
  cornerStyle: 'circle',
  transparentCorners: false,
  borderOpacityWhenMoving: 0.6,
  padding: 1,
  strokeUniform: true,    // Keep stroke width constant regardless of scale/zoom
  objectCaching: false,   // Prevent blurry cache at different zoom levels
});

function getSceneCoords(canvas: Canvas, e: MouseEvent | PointerEvent): { x: number; y: number } {
  const pointer = canvas.getPointer(e as any);
  return { x: pointer.x, y: pointer.y };
}

/** Snap a value to grid */
function snapToGrid(value: number, gridSize: number): number {
  return Math.round(value / gridSize) * gridSize;
}

/** Calculate smart guides for snapping to other objects */
function calcSmartGuides(
  canvas: Canvas,
  movingObj: FabricObject,
  threshold: number,
): { guides: GuideLine[]; snapX: number | null; snapY: number | null } {
  const guides: GuideLine[] = [];
  let snapX: number | null = null;
  let snapY: number | null = null;

  const mL = movingObj.left || 0;
  const mT = movingObj.top || 0;
  const mW = movingObj.getScaledWidth();
  const mH = movingObj.getScaledHeight();
  const mCX = mL + mW / 2;
  const mCY = mT + mH / 2;
  const mR = mL + mW;
  const mB = mT + mH;

  const objects = canvas.getObjects().filter((o: any) =>
    o !== movingObj && !o.id?.startsWith('__') && o.visible !== false
  );

  for (const obj of objects) {
    const oL = obj.left || 0;
    const oT = obj.top || 0;
    const oW = obj.getScaledWidth();
    const oH = obj.getScaledHeight();
    const oCX = oL + oW / 2;
    const oCY = oT + oH / 2;
    const oR = oL + oW;
    const oB = oT + oH;

    // Vertical guides (X axis)
    const xChecks = [
      { moving: mL, target: oL, type: 'edge' as const },
      { moving: mR, target: oR, type: 'edge' as const },
      { moving: mL, target: oR, type: 'edge' as const },
      { moving: mR, target: oL, type: 'edge' as const },
      { moving: mCX, target: oCX, type: 'center' as const },
    ];
    for (const check of xChecks) {
      if (Math.abs(check.moving - check.target) < threshold) {
        if (snapX === null) snapX = check.target - (check.moving - mL);
        guides.push({ orientation: 'vertical', position: check.target, type: check.type });
      }
    }

    // Horizontal guides (Y axis)
    const yChecks = [
      { moving: mT, target: oT, type: 'edge' as const },
      { moving: mB, target: oB, type: 'edge' as const },
      { moving: mT, target: oB, type: 'edge' as const },
      { moving: mB, target: oT, type: 'edge' as const },
      { moving: mCY, target: oCY, type: 'center' as const },
    ];
    for (const check of yChecks) {
      if (Math.abs(check.moving - check.target) < threshold) {
        if (snapY === null) snapY = check.target - (check.moving - mT);
        guides.push({ orientation: 'horizontal', position: check.target, type: check.type });
      }
    }
  }

  // --- Spacing guides: detect equal gaps between objects ---
  // Sort objects by X position for horizontal spacing
  const allObjs = [...objects, movingObj];
  const sortedX = allObjs.map((o) => ({
    obj: o, l: o.left || 0, r: (o.left || 0) + o.getScaledWidth(),
    cx: (o.left || 0) + o.getScaledWidth() / 2,
  })).sort((a, b) => a.l - b.l);

  // Check for equal horizontal spacing
  if (sortedX.length >= 3) {
    const gaps: number[] = [];
    for (let i = 1; i < sortedX.length; i++) {
      gaps.push(sortedX[i].l - sortedX[i - 1].r);
    }
    // Find if there are any ~equal gaps
    for (let i = 0; i < gaps.length - 1; i++) {
      if (Math.abs(gaps[i] - gaps[i + 1]) < threshold) {
        // Equal spacing found — add guides at gap centers
        const g1x = (sortedX[i].r + sortedX[i + 1].l) / 2;
        const g2x = (sortedX[i + 1].r + sortedX[i + 2].l) / 2;
        guides.push({ orientation: 'vertical', position: g1x, type: 'spacing' });
        guides.push({ orientation: 'vertical', position: g2x, type: 'spacing' });
      }
    }
  }

  // Sort objects by Y position for vertical spacing
  const sortedY = allObjs.map((o) => ({
    obj: o, t: o.top || 0, b: (o.top || 0) + o.getScaledHeight(),
    cy: (o.top || 0) + o.getScaledHeight() / 2,
  })).sort((a, b) => a.t - b.t);

  if (sortedY.length >= 3) {
    const gaps: number[] = [];
    for (let i = 1; i < sortedY.length; i++) {
      gaps.push(sortedY[i].t - sortedY[i - 1].b);
    }
    for (let i = 0; i < gaps.length - 1; i++) {
      if (Math.abs(gaps[i] - gaps[i + 1]) < threshold) {
        const g1y = (sortedY[i].b + sortedY[i + 1].t) / 2;
        const g2y = (sortedY[i + 1].b + sortedY[i + 2].t) / 2;
        guides.push({ orientation: 'horizontal', position: g1y, type: 'spacing' });
        guides.push({ orientation: 'horizontal', position: g2y, type: 'spacing' });
      }
    }
  }

  return { guides, snapX, snapY };
}

export function useBuilderCanvas(containerRef: React.RefObject<HTMLDivElement | null>) {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const isPanningRef = useRef(false);
  const lastPanPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isSpaceDownRef = useRef(false);
  const drawStartRef = useRef<{ x: number; y: number } | null>(null);
  const tempObjRef = useRef<FabricObject | null>(null);

  const store = useBuilderStore;

  const cleanup = useCallback(() => {
    if (fabricRef.current) {
      fabricRef.current.dispose();
      fabricRef.current = null;
    }
    if (canvasElRef.current) {
      canvasElRef.current.remove();
      canvasElRef.current = null;
    }
    store.getState().setCanvas(null);
  }, [store]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initTimeout = setTimeout(() => {
      cleanup();

      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      const el = document.createElement('canvas');
      el.id = 'builder-fabric-canvas';
      container.appendChild(el);
      canvasElRef.current = el;

      const { paperSize } = store.getState();
      const docW = paperSize.widthMm * MM_TO_PX;
      const docH = paperSize.heightMm * MM_TO_PX;

      const canvas = new Canvas(el, {
        width: w,
        height: h,
        backgroundColor: '#1a1a25',
        selection: true,
        preserveObjectStacking: true,
        stopContextMenu: true,
      });
      fabricRef.current = canvas;
      store.getState().setCanvas(canvas);

      // --- Paper background ---
      const paperRect = new Rect({
        left: (w - docW) / 2,
        top: (h - docH) / 2,
        width: docW,
        height: docH,
        fill: '#ffffff',
        selectable: false,
        evented: false,
        rx: 2,
        ry: 2,
      });
      import('fabric').then(({ Shadow }) => {
        paperRect.shadow = new Shadow({ color: 'rgba(0,0,0,0.25)', blur: 20, offsetX: 0, offsetY: 4 });
        canvas.requestRenderAll();
      });
      (paperRect as any).id = '__paper_bg';
      (paperRect as any).name = 'Paper';
      canvas.add(paperRect);

      // --- Face label (FRONT / BACK for bifold) ---
      const currentPage = store.getState().pages[store.getState().currentPageIndex];
      if (currentPage?.face) {
        const faceLabel = new Textbox(currentPage.face.toUpperCase(), {
          left: (w - docW) / 2,
          top: (h - docH) / 2 - 24,
          width: 80,
          fontSize: 11,
          fontFamily: 'Inter, system-ui, sans-serif',
          fontWeight: '700',
          fill: currentPage.face === 'front' ? '#2dd4bf' : '#a78bfa',
          textAlign: 'left',
          selectable: false,
          evented: false,
          editable: false,
        });
        (faceLabel as any).id = '__face_label';
        (faceLabel as any).name = 'Face Label';
        canvas.add(faceLabel);
      }

      // --- Selection events ---
      canvas.on('selection:created', (e) => {
        const ids = (e.selected || []).map((o: any) => o.id as string).filter(Boolean);
        store.getState().setSelectedIds(ids);
      });
      canvas.on('selection:updated', (e) => {
        const ids = (e.selected || []).map((o: any) => o.id as string).filter(Boolean);
        store.getState().setSelectedIds(ids);
      });
      canvas.on('selection:cleared', () => {
        store.getState().setSelectedIds([]);
      });
      canvas.on('object:modified', (e) => {
        store.getState().setActiveGuides([]);
        // Normalize Textbox scaling → convert scale to width, reset scaleX/Y
        const obj = e.target;
        if (obj && obj.type === 'textbox') {
          const sx = obj.scaleX || 1;
          const sy = obj.scaleY || 1;
          if (sx !== 1 || sy !== 1) {
            obj.set({
              width: obj.width! * sx,
              scaleX: 1,
              scaleY: 1,
            });
            obj.setCoords();
            canvas.requestRenderAll();
          }
        }
        store.getState().syncLayers();
        store.getState().pushHistory();
      });

      // --- Pen tool (freehand drawing) ---
      const penBrush = new PencilBrush(canvas);
      penBrush.color = '#3b82f6';
      penBrush.width = 2;
      canvas.freeDrawingBrush = penBrush;

      // Listen for tool changes to toggle freeDrawing mode
      const unsubTool = useBuilderStore.subscribe((state) => {
        const isPen = state.activeTool === 'pen';
        if (canvas.isDrawingMode !== isPen) {
          canvas.isDrawingMode = isPen;
          if (isPen) canvas.freeDrawingBrush = penBrush;
        }
      });

      // When freehand path is created, assign id/name
      canvas.on('path:created', (opt: any) => {
        const path = opt.path;
        if (path) {
          path.id = crypto.randomUUID();
          path.name = `Path ${store.getState().layers.length + 1}`;
          store.getState().syncLayers();
          store.getState().pushHistory();
          store.getState().setActiveTool('select');
        }
      });

      // --- Draw arrowheads on canvas for arrow lines ---
      canvas.on('after:render', () => {
        const ctx = canvas.getContext();
        const zoom = canvas.getZoom();
        const vpt = canvas.viewportTransform!;
        const arrowLines = canvas.getObjects().filter((o: any) => o.isArrow && o.type === 'line');
        for (const obj of arrowLines) {
          const line = obj as Line;
          if (!line.visible) continue;
          // Transform line coords to screen coords
          const x1 = ((line.x1 || 0) + (line.left || 0)) * zoom + vpt[4];
          const y1 = ((line.y1 || 0) + (line.top || 0)) * zoom + vpt[5];
          const x2 = ((line.x2 || 0) + (line.left || 0)) * zoom + vpt[4];
          const y2 = ((line.y2 || 0) + (line.top || 0)) * zoom + vpt[5];
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const headLen = 12 * zoom;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
          ctx.closePath();
          ctx.fillStyle = (line.stroke as string) || '#f97316';
          ctx.fill();
          ctx.restore();
        }
      });

      // --- Double-click: enter text editing or drill into group ---
      canvas.on('mouse:dblclick', (opt) => {
        const target = opt.target;
        if (!target) return;
        // Double-click text = enter editing
        if (target.type === 'textbox' || target.type === 'i-text') {
          (target as any).enterEditing();
          (target as any).selectAll();
          return;
        }
        // Double-click image = open AI edit modal
        if (target.type === 'image' && (target as any).id) {
          store.getState().openAIModal((target as any).id);
          return;
        }
        // Double-click group = ungroup (expand children onto canvas)
        if (target.type === 'group') {
          ungroupOnCanvas(canvas, target);
        }
      });

      // --- Zoom (mouse wheel) ---
      canvas.on('mouse:wheel', (opt) => {
        const e = opt.e as WheelEvent;
        let zoom = canvas.getZoom();
        zoom *= 0.999 ** e.deltaY;
        zoom = Math.min(Math.max(0.1, zoom), 5);
        canvas.zoomToPoint(new Point(e.offsetX, e.offsetY), zoom);
        store.getState().setZoom(zoom);
        e.preventDefault();
        e.stopPropagation();
      });

      // --- Mouse down (unified: context menu + tool handler) ---
      canvas.on('mouse:down', (opt) => {
        const e = opt.e as MouseEvent;

        // Right-click → context menu
        if (e.button === 2) {
          e.preventDefault();
          e.stopPropagation();
          const target = canvas.findTarget(e as any);
          if (target && (target as any).id) {
            canvas.setActiveObject(target);
          }
          store.getState().showContextMenu(e.clientX, e.clientY, target ? (target as any).id : null);
          return;
        }

        // Left/middle click → hide context menu
        store.getState().hideContextMenu();
        const state = store.getState();

        // Pan
        if (e.button === 1 || isSpaceDownRef.current || state.activeTool === 'pan') {
          isPanningRef.current = true;
          lastPanPosRef.current = { x: e.clientX, y: e.clientY };
          canvas.selection = false;
          return;
        }

        if (state.activeTool === 'select') return;

        const pointer = getSceneCoords(canvas, e);

        // Rect / Ellipse
        if (state.activeTool === 'rect' || state.activeTool === 'ellipse') {
          drawStartRef.current = pointer;
          if (state.activeTool === 'rect') {
            const rect = new Rect({
              left: pointer.x, top: pointer.y, width: 1, height: 1,
              fill: '#4a90d9', stroke: '#2c6fbb', strokeWidth: 1, opacity: 0.9,
            });
            (rect as any).id = crypto.randomUUID();
            (rect as any).name = `Rectangle ${state.layers.length + 1}`;
            tempObjRef.current = rect;
            canvas.add(rect);
          } else {
            const ellipse = new Ellipse({
              left: pointer.x, top: pointer.y, rx: 1, ry: 1,
              fill: '#d94a7b', stroke: '#bb2c5f', strokeWidth: 1, opacity: 0.9,
            });
            (ellipse as any).id = crypto.randomUUID();
            (ellipse as any).name = `Ellipse ${state.layers.length + 1}`;
            tempObjRef.current = ellipse;
            canvas.add(ellipse);
          }
          canvas.selection = false;
          return;
        }

        // Line / Arrow
        if (state.activeTool === 'line' || state.activeTool === 'arrow') {
          drawStartRef.current = pointer;
          const line = new Line([pointer.x, pointer.y, pointer.x, pointer.y], {
            stroke: state.activeTool === 'arrow' ? '#f97316' : '#3b82f6',
            strokeWidth: 2,
            selectable: true,
          });
          (line as any).id = crypto.randomUUID();
          (line as any).name = state.activeTool === 'arrow' ? `Arrow ${state.layers.length + 1}` : `Line ${state.layers.length + 1}`;
          (line as any).isArrow = state.activeTool === 'arrow';
          tempObjRef.current = line;
          canvas.add(line);
          canvas.selection = false;
          return;
        }

        // Frame tool — creates a container rect
        if (state.activeTool === 'frame') {
          drawStartRef.current = pointer;
          const frame = new Rect({
            left: pointer.x, top: pointer.y, width: 1, height: 1,
            fill: 'transparent', stroke: '#6366f1', strokeWidth: 2,
            strokeDashArray: [5, 5], opacity: 1,
          });
          (frame as any).id = crypto.randomUUID();
          (frame as any).name = `Frame ${state.layers.length + 1}`;
          (frame as any).isFrame = true;
          tempObjRef.current = frame;
          canvas.add(frame);
          canvas.selection = false;
          return;
        }

        // Text (Textbox for resizable text frames)
        if (state.activeTool === 'text') {
          const text = new Textbox('Type here', {
            left: pointer.x, top: pointer.y,
            width: 200,
            fontSize: 24, fontFamily: 'Inter, sans-serif', fill: '#1a1a2e',
            splitByGrapheme: false,
          });
          (text as any).id = crypto.randomUUID();
          (text as any).name = `Text ${state.layers.length + 1}`;
          canvas.add(text);
          canvas.setActiveObject(text);
          text.enterEditing();
          text.selectAll();
          store.getState().syncLayers();
          store.getState().pushHistory();
          store.getState().setActiveTool('select');
          return;
        }

        // Polygon
        if (state.activeTool === 'polygon') {
          const points = store.getState().polygonPoints;
          if (points.length >= 3) {
            const first = points[0];
            const dist = Math.sqrt((pointer.x - first.x) ** 2 + (pointer.y - first.y) ** 2);
            if (dist < 15 / canvas.getZoom()) {
              const poly = new Polygon(points.map((p) => new Point(p.x, p.y)), {
                fill: '#6c5ce7', stroke: '#5a4bd1', strokeWidth: 1, opacity: 0.9,
              });
              (poly as any).id = crypto.randomUUID();
              (poly as any).name = `Polygon ${state.layers.length + 1}`;
              poly.setCoords();
              canvas.add(poly);
              canvas.setActiveObject(poly);
              canvas.requestRenderAll();
              store.getState().clearPolygonPoints();
              store.getState().syncLayers();
              store.getState().pushHistory();
              store.getState().setActiveTool('select');
              return;
            }
          }
          if (!state.isDrawingPolygon) store.getState().setIsDrawingPolygon(true);
          store.getState().addPolygonPoint(pointer);
          return;
        }
      });

      // --- Mouse move ---
      canvas.on('mouse:move', (opt) => {
        const e = opt.e as MouseEvent;

        if (isPanningRef.current) {
          const vpt = canvas.viewportTransform!;
          vpt[4] += e.clientX - lastPanPosRef.current.x;
          vpt[5] += e.clientY - lastPanPosRef.current.y;
          lastPanPosRef.current = { x: e.clientX, y: e.clientY };
          canvas.requestRenderAll();
          return;
        }

        if (drawStartRef.current && tempObjRef.current) {
          const pointer = getSceneCoords(canvas, e);
          const sx = drawStartRef.current.x;
          const sy = drawStartRef.current.y;
          const obj = tempObjRef.current;

          if (obj.type === 'line') {
            (obj as Line).set({ x2: pointer.x, y2: pointer.y });
          } else {
            const w = Math.abs(pointer.x - sx);
            const h = Math.abs(pointer.y - sy);
            const left = Math.min(pointer.x, sx);
            const top = Math.min(pointer.y, sy);
            if (obj.type === 'rect') {
              obj.set({ left, top, width: w, height: h });
            } else if (obj.type === 'ellipse') {
              (obj as Ellipse).set({ left, top, rx: w / 2, ry: h / 2 });
            }
          }
          canvas.requestRenderAll();
        }
      });

      // --- Rotation snap (Shift = 15° increments) ---
      canvas.on('object:rotating', (opt) => {
        const e = opt.e as MouseEvent;
        if (e && e.shiftKey) {
          const obj = opt.target;
          if (obj) {
            obj.angle = Math.round((obj.angle || 0) / 15) * 15;
          }
        }
      });

      // --- Shift+drag = constrain to H/V axis ---
      let moveStartPos: { left: number; top: number } | null = null;

      // --- Snapping on object:moving ---
      canvas.on('object:moving', (opt) => {
        const obj = opt.target;
        if (!obj) return;

        // Shift+drag = constrain to H/V axis
        const moveEvt = opt.e as MouseEvent;
        if (!moveStartPos) {
          moveStartPos = { left: obj.left || 0, top: obj.top || 0 };
        }
        if (moveEvt && moveEvt.shiftKey && moveStartPos) {
          const dx = Math.abs((obj.left || 0) - moveStartPos.left);
          const dy = Math.abs((obj.top || 0) - moveStartPos.top);
          if (dx > dy) {
            obj.set('top', moveStartPos.top);
          } else {
            obj.set('left', moveStartPos.left);
          }
        }

        const state = store.getState();
        const { snapConfig } = state;

        if (!snapConfig.enabled) {
          store.getState().setActiveGuides([]);
          return;
        }

        let newLeft = obj.left || 0;
        let newTop = obj.top || 0;

        // Grid snap
        if (snapConfig.gridSize > 0) {
          newLeft = snapToGrid(newLeft, snapConfig.gridSize);
          newTop = snapToGrid(newTop, snapConfig.gridSize);
        }

        // Smart guides (snap to other objects)
        if (snapConfig.snapToObjects) {
          obj.set({ left: newLeft, top: newTop });
          const { guides, snapX, snapY } = calcSmartGuides(canvas, obj, snapConfig.snapThreshold / canvas.getZoom());
          if (snapX !== null) newLeft = snapX;
          if (snapY !== null) newTop = snapY;
          store.getState().setActiveGuides(guides);
        }

        obj.set({ left: newLeft, top: newTop });
        obj.setCoords();
      });

      // Clear guides on mouse up
      canvas.on('mouse:up', () => {
        moveStartPos = null;
        if (isPanningRef.current) {
          isPanningRef.current = false;
          if (store.getState().activeTool !== 'pan') canvas.selection = true;
          return;
        }

        store.getState().setActiveGuides([]);

        if (drawStartRef.current && tempObjRef.current) {
          const obj = tempObjRef.current;

          if (obj.type === 'line') {
            const line = obj as Line;
            const dx = (line.x2 || 0) - (line.x1 || 0);
            const dy = (line.y2 || 0) - (line.y1 || 0);
            if (Math.sqrt(dx * dx + dy * dy) < 5) {
              (line as Line).set({ x2: (line.x1 || 0) + 100, y2: line.y1 });
            }
          } else {
            const w = obj.type === 'ellipse' ? (obj as Ellipse).rx! * 2 : (obj as Rect).width!;
            const h = obj.type === 'ellipse' ? (obj as Ellipse).ry! * 2 : (obj as Rect).height!;
            if (w < 5 && h < 5) {
              if (obj.type === 'rect') {
                obj.set({ width: 120, height: 80 });
              } else if (obj.type === 'ellipse') {
                (obj as Ellipse).set({ rx: 60, ry: 40 });
              }
            }
          }
          obj.setCoords();
          canvas.setActiveObject(obj);
          canvas.requestRenderAll();
          store.getState().syncLayers();
          store.getState().pushHistory();
          store.getState().setActiveTool('select');
          canvas.selection = true;
          drawStartRef.current = null;
          tempObjRef.current = null;
        }
      });

      // --- Resize observer ---
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            canvas.setDimensions({ width, height });
            canvas.requestRenderAll();
          }
        }
      });
      resizeObserver.observe(container);

      // --- Auto-save recovery ---
      const saved = loadAutoSave();
      if (saved && saved.canvasJson) {
        try {
          // Restore paper size
          const savedPaper = BUILDER_PAPER_SIZES.find((p) => p.key === saved.paperSizeKey);
          if (savedPaper) store.getState().setPaperSize(savedPaper);
          // Restore pages
          if (saved.pages?.length > 0) {
            useBuilderStore.setState({ pages: saved.pages, currentPageIndex: saved.currentPageIndex || 0 });
          }
          // Restore canvas content
          canvas.loadFromJSON(JSON.parse(saved.canvasJson)).then(() => {
            canvas.requestRenderAll();
            store.getState().syncLayers();
            store.getState().pushHistory();
          });
        } catch {
          // Recovery failed — start fresh
          store.getState().pushHistory();
          store.getState().syncLayers();
          canvas.requestRenderAll();
        }
      } else {
        // Initial state — no saved session
        store.getState().pushHistory();
        store.getState().syncLayers();
        canvas.requestRenderAll();
      }

      // --- Real-time page thumbnail capture (debounced) ---
      let thumbTimer: ReturnType<typeof setTimeout> | null = null;
      canvas.on('after:render', () => {
        if (thumbTimer) return; // debounce
        thumbTimer = setTimeout(() => {
          thumbTimer = null;
          try {
            const s = store.getState();
            const pg = s.pages[s.currentPageIndex];
            if (!pg) return;
            const paperBg = canvas.getObjects().find((o: any) => (o as any).id === '__paper_bg');
            if (!paperBg) return;
            const url = canvas.toDataURL({
              left: paperBg.left! - 1,
              top: paperBg.top! - 1,
              width: paperBg.getScaledWidth() + 2,
              height: paperBg.getScaledHeight() + 2,
              multiplier: 0.12,
              format: 'png',
            });
            s.setPageThumbnail(pg.id, url);
          } catch { /* ignore */ }
        }, 500);
      });

      return () => {
        if (thumbTimer) clearTimeout(thumbTimer);
        resizeObserver.disconnect();
        unsubTool();
        cleanup();
      };
    }, 50);

    return () => {
      clearTimeout(initTimeout);
      cleanup();
    };
  }, [containerRef, cleanup]);

  // Space key for panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        isSpaceDownRef.current = true;
        const c = store.getState().canvas;
        if (c) { c.defaultCursor = 'grab'; c.selection = false; }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpaceDownRef.current = false;
        const c = store.getState().canvas;
        if (c) { c.defaultCursor = 'default'; c.selection = true; }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [store]);
}
