import { useEffect, useRef } from 'react';
import { useBuilderStore } from './builderStore';

/**
 * Ungroup a Fabric.js group, placing children back on the canvas with correct absolute positions.
 * In Fabric.js v6, children positions are relative to the group CENTER, so we must
 * transform through the group's matrix to get absolute canvas coords.
 */
export async function ungroupOnCanvas(canvas: any, groupObj: any) {
  const { util, Point } = await import('fabric');
  const items = groupObj.getObjects();
  const matrix = groupObj.calcTransformMatrix();
  const groupAngle = groupObj.angle || 0;
  const groupScaleX = groupObj.scaleX || 1;
  const groupScaleY = groupObj.scaleY || 1;

  canvas.remove(groupObj);
  items.forEach((item: any) => {
    const pos = util.transformPoint(new Point(item.left || 0, item.top || 0), matrix);
    item.set({
      left: pos.x,
      top: pos.y,
      scaleX: (item.scaleX || 1) * groupScaleX,
      scaleY: (item.scaleY || 1) * groupScaleY,
      angle: (item.angle || 0) + groupAngle,
    });
    item.setCoords();
    if (!item.id) item.id = crypto.randomUUID();
    canvas.add(item);
  });
  canvas.discardActiveObject();
  canvas.requestRenderAll();
  useBuilderStore.getState().syncLayers();
  useBuilderStore.getState().pushHistory();
}

/**
 * Serialize objects for clipboard.
 * CRITICAL: Never serialize an ActiveSelection directly — it can't be deserialized.
 * Always extract individual objects and serialize each separately as an array.
 */
const EXTRA_PROPS = ['id', 'name', 'isArrow', 'isFrame', 'selectable', 'evented'];

export async function serializeObjects(canvas: any, active: any): Promise<string> {
  const isMulti = active.type === 'activeSelection' || active.type === 'activeselection';

  if (isMulti) {
    // Multi-select: discard selection to get absolute coords, clone each, re-select
    const objects = canvas.getActiveObjects();
    canvas.discardActiveObject();
    const clones = await Promise.all(objects.map((o: any) => o.clone()));
    const data = clones.map((c: any) => c.toObject(EXTRA_PROPS));

    // Re-select the originals
    const { ActiveSelection } = await import('fabric');
    const sel = new ActiveSelection(objects, { canvas });
    canvas.setActiveObject(sel);
    canvas.requestRenderAll();

    return JSON.stringify(data);
  } else {
    // Single object
    const cloned = await active.clone();
    return JSON.stringify([cloned.toObject(EXTRA_PROPS)]);
  }
}

export async function pasteFromClipboard(canvas: any, json: string) {
  const parsed = JSON.parse(json);
  const items: any[] = Array.isArray(parsed) ? parsed : [parsed];

  // Filter out activeSelection type entries (should not exist with new code, but safety net)
  const validItems = items.filter((d: any) => d.type !== 'activeSelection' && d.type !== 'activeselection');
  if (validItems.length === 0) return;

  const { util, ActiveSelection } = await import('fabric');

  let created: any[];
  try {
    created = await util.enlivenObjects(validItems);
  } catch (err) {
    console.warn('[Builder] Failed to paste objects:', err);
    return;
  }

  created.forEach((obj: any) => {
    obj.set({ left: (obj.left || 0) + 20, top: (obj.top || 0) + 20 });
    obj.id = crypto.randomUUID();
    obj.name = (obj.name || 'Object') + ' copy';
    canvas.add(obj);
  });

  if (created.length === 0) return;

  if (created.length === 1) {
    canvas.setActiveObject(created[0]);
  } else {
    canvas.discardActiveObject();
    const sel = new ActiveSelection(created, { canvas });
    canvas.setActiveObject(sel);
  }
  canvas.requestRenderAll();
  useBuilderStore.getState().syncLayers();
  useBuilderStore.getState().pushHistory();
}

/** Paste in place — no +20px offset (Ctrl+Shift+V) */
export async function pasteInPlace(canvas: any, json: string) {
  const parsed = JSON.parse(json);
  const items: any[] = Array.isArray(parsed) ? parsed : [parsed];
  const validItems = items.filter((d: any) => d.type !== 'activeSelection' && d.type !== 'activeselection');
  if (validItems.length === 0) return;

  const { util, ActiveSelection } = await import('fabric');
  let created: any[];
  try {
    created = await util.enlivenObjects(validItems);
  } catch (err) {
    console.warn('[Builder] Failed to paste in place:', err);
    return;
  }

  created.forEach((obj: any) => {
    obj.id = crypto.randomUUID();
    obj.name = (obj.name || 'Object') + ' copy';
    canvas.add(obj);
  });

  if (created.length === 0) return;
  if (created.length === 1) {
    canvas.setActiveObject(created[0]);
  } else {
    canvas.discardActiveObject();
    const sel = new ActiveSelection(created, { canvas });
    canvas.setActiveObject(sel);
  }
  canvas.requestRenderAll();
  useBuilderStore.getState().syncLayers();
  useBuilderStore.getState().pushHistory();
}

export async function duplicateObjects(canvas: any, active: any) {
  const isMulti = active.type === 'activeSelection' || active.type === 'activeselection';
  const objects = isMulti ? canvas.getActiveObjects() : [active];

  if (isMulti) {
    canvas.discardActiveObject();
  }

  const clones = await Promise.all(objects.map((o: any) => o.clone()));
  const { ActiveSelection } = await import('fabric');

  clones.forEach((cloned: any) => {
    cloned.set({ left: (cloned.left || 0) + 20, top: (cloned.top || 0) + 20 });
    cloned.id = crypto.randomUUID();
    cloned.name = (cloned.name || 'Object') + ' copy';
    canvas.add(cloned);
  });

  if (clones.length === 1) {
    canvas.setActiveObject(clones[0]);
  } else {
    canvas.discardActiveObject();
    const sel = new ActiveSelection(clones, { canvas });
    canvas.setActiveObject(sel);
  }
  canvas.requestRenderAll();
  useBuilderStore.getState().syncLayers();
  useBuilderStore.getState().pushHistory();
}

/** Zoom to fit the paper in viewport */
function zoomToFit(canvas: any, state: any) {
  const paper = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
  if (!paper) return;
  const z = Math.min((canvas.width! - 100) / paper.getScaledWidth(), (canvas.height! - 100) / paper.getScaledHeight());
  canvas.setZoom(z);
  const c = paper.getCenterPoint();
  const vpt = canvas.viewportTransform!;
  vpt[4] = canvas.width! / 2 - c.x * z;
  vpt[5] = canvas.height! / 2 - c.y * z;
  canvas.requestRenderAll();
  state.setZoom(z);
}

/** Zoom to fit selection in viewport */
function zoomToSelection(canvas: any, state: any) {
  const active = canvas.getActiveObject();
  if (!active) { zoomToFit(canvas, state); return; }
  const bound = active.getBoundingRect();
  const pad = 80;
  const z = Math.min((canvas.width! - pad * 2) / bound.width, (canvas.height! - pad * 2) / bound.height);
  canvas.setZoom(z);
  const vpt = canvas.viewportTransform!;
  vpt[4] = canvas.width! / 2 - (bound.left + bound.width / 2) * z;
  vpt[5] = canvas.height! / 2 - (bound.top + bound.height / 2) * z;
  canvas.requestRenderAll();
  state.setZoom(z);
}

/** Get text objects from active selection for text shortcuts */
function getActiveTexts(canvas: any): any[] {
  const active = canvas.getActiveObject();
  if (!active) return [];
  const t = ((active.type || '') as string).toLowerCase();
  if (t.includes('text')) return [active];
  if (t === 'activeselection') {
    return canvas.getActiveObjects().filter((o: any) => ((o.type || '') as string).toLowerCase().includes('text'));
  }
  return [];
}

/** Font size steps for Ctrl+Shift+>/< */
const FONT_SIZE_STEPS = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96, 128];

export function useBuilderKeyboard() {
  const nudgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacityBufferRef = useRef<{ chars: string; timer: ReturnType<typeof setTimeout> | null }>({ chars: '', timer: null });

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const state = useBuilderStore.getState();
      const { canvas } = state;
      if (!canvas) return;

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const active = canvas.getActiveObject();
      if (active && (active as any).isEditing) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const alt = e.altKey;
      const key = e.key;

      // ═══════════════════════════════════════════
      // BLOCK BROWSER DEFAULTS
      // ═══════════════════════════════════════════
      // Ctrl+S = Save (block browser save dialog)
      if (ctrl && key === 's') { e.preventDefault(); return; }
      // Ctrl+P = Print (block browser print)
      if (ctrl && !shift && key === 'p') { e.preventDefault(); return; }

      // ═══════════════════════════════════════════
      // DELETE
      // ═══════════════════════════════════════════
      if (key === 'Delete' || key === 'Backspace') {
        const selected = canvas.getActiveObjects();
        if (selected.length === 0) return;
        selected.forEach((o: any) => canvas.remove(o));
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        state.syncLayers();
        state.pushHistory();
        e.preventDefault();
        return;
      }

      // ═══════════════════════════════════════════
      // UNDO / REDO
      // ═══════════════════════════════════════════
      if (ctrl && !shift && key === 'z') { state.undo(); e.preventDefault(); return; }
      if ((ctrl && shift && (key === 'z' || key === 'Z')) || (ctrl && key === 'y')) { state.redo(); e.preventDefault(); return; }

      // ═══════════════════════════════════════════
      // CLIPBOARD
      // ═══════════════════════════════════════════
      if (ctrl && !shift && key === 'c') {
        if (!active) return;
        serializeObjects(canvas, active).then((json) => state.setClipboard({ json, type: 'copy' }));
        e.preventDefault(); return;
      }
      if (ctrl && !shift && key === 'x') {
        if (!active) return;
        const toRemove = canvas.getActiveObjects();
        serializeObjects(canvas, active).then((json) => {
          state.setClipboard({ json, type: 'cut' });
          toRemove.forEach((o: any) => canvas.remove(o));
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          state.syncLayers();
          state.pushHistory();
        });
        e.preventDefault(); return;
      }
      // Ctrl+V = Paste (with offset)
      if (ctrl && !shift && key === 'v') {
        const clip = state.clipboard;
        if (!clip) return;
        pasteFromClipboard(canvas, clip.json);
        e.preventDefault(); return;
      }
      // Ctrl+Shift+V = Paste in place (no offset)
      if (ctrl && shift && (key === 'v' || key === 'V')) {
        const clip = state.clipboard;
        if (!clip) return;
        pasteInPlace(canvas, clip.json);
        e.preventDefault(); return;
      }
      // Ctrl+D = Duplicate
      if (ctrl && key === 'd') {
        if (!active) return;
        duplicateObjects(canvas, active);
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // SELECT ALL
      // ═══════════════════════════════════════════
      if (ctrl && key === 'a') {
        const objects = canvas.getObjects().filter((o: any) => !o.id?.startsWith('__'));
        if (objects.length > 0) {
          canvas.discardActiveObject();
          import('fabric').then(({ ActiveSelection }) => {
            const sel = new ActiveSelection(objects, { canvas });
            canvas.setActiveObject(sel);
            canvas.requestRenderAll();
          });
        }
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // GROUP / UNGROUP
      // ═══════════════════════════════════════════
      if (ctrl && !shift && key === 'g') {
        const objects = canvas.getActiveObjects();
        if (objects.length < 2) { e.preventDefault(); return; }
        import('fabric').then(({ Group }) => {
          canvas.discardActiveObject();
          const group = new Group(objects);
          (group as any).id = crypto.randomUUID();
          (group as any).name = 'Group';
          objects.forEach((o) => canvas.remove(o));
          canvas.add(group);
          canvas.setActiveObject(group);
          canvas.requestRenderAll();
          state.syncLayers();
          state.pushHistory();
        });
        e.preventDefault(); return;
      }
      if (ctrl && shift && (key === 'g' || key === 'G')) {
        if (!active || active.type !== 'group') { e.preventDefault(); return; }
        ungroupOnCanvas(canvas, active);
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // LOCK — Ctrl+Shift+L
      // ═══════════════════════════════════════════
      if (ctrl && shift && (key === 'l' || key === 'L') && active) {
        state.toggleLock((active as any).id);
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // TEXT FORMATTING (Ctrl+B/I/U, Ctrl+Shift+X/</>)
      // ═══════════════════════════════════════════
      if (ctrl && key === 'b') {
        const texts = getActiveTexts(canvas);
        if (texts.length === 0) return;
        const current = texts[0].fontWeight;
        const newWeight = (current === 'bold' || current >= 700) ? 'normal' : 'bold';
        texts.forEach((t: any) => t.set('fontWeight', newWeight));
        canvas.requestRenderAll(); state.pushHistory();
        e.preventDefault(); return;
      }
      if (ctrl && !shift && key === 'i') {
        const texts = getActiveTexts(canvas);
        if (texts.length === 0) return;
        const newStyle = texts[0].fontStyle === 'italic' ? 'normal' : 'italic';
        texts.forEach((t: any) => t.set('fontStyle', newStyle));
        canvas.requestRenderAll(); state.pushHistory();
        e.preventDefault(); return;
      }
      if (ctrl && key === 'u') {
        const texts = getActiveTexts(canvas);
        if (texts.length === 0) return;
        const newVal = !texts[0].underline;
        texts.forEach((t: any) => t.set('underline', newVal));
        canvas.requestRenderAll(); state.pushHistory();
        e.preventDefault(); return;
      }
      // Ctrl+Shift+X = Strikethrough
      if (ctrl && shift && (key === 'x' || key === 'X')) {
        const texts = getActiveTexts(canvas);
        if (texts.length === 0) return;
        const newVal = !texts[0].linethrough;
        texts.forEach((t: any) => t.set('linethrough', newVal));
        canvas.requestRenderAll(); state.pushHistory();
        e.preventDefault(); return;
      }
      // Ctrl+Shift+> = Increase font size
      if (ctrl && shift && (key === '>' || key === '.')) {
        const texts = getActiveTexts(canvas);
        if (texts.length === 0) return;
        texts.forEach((t: any) => {
          const cur = t.fontSize || 16;
          const next = FONT_SIZE_STEPS.find((s) => s > cur) || cur + 4;
          t.set('fontSize', next);
        });
        canvas.requestRenderAll(); state.pushHistory();
        e.preventDefault(); return;
      }
      // Ctrl+Shift+< = Decrease font size
      if (ctrl && shift && (key === '<' || key === ',')) {
        const texts = getActiveTexts(canvas);
        if (texts.length === 0) return;
        texts.forEach((t: any) => {
          const cur = t.fontSize || 16;
          const prev = [...FONT_SIZE_STEPS].reverse().find((s) => s < cur) || Math.max(4, cur - 4);
          t.set('fontSize', prev);
        });
        canvas.requestRenderAll(); state.pushHistory();
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // FLIP
      // ═══════════════════════════════════════════
      if (!ctrl && shift && (key === 'H') && active) { state.alignObjects('flip-h'); e.preventDefault(); return; }
      if (!ctrl && shift && (key === 'V') && active) { state.alignObjects('flip-v'); e.preventDefault(); return; }

      // ═══════════════════════════════════════════
      // Z-ORDER
      // ═══════════════════════════════════════════
      if (key === ']' && !ctrl && active) { state.alignObjects('bring-forward'); e.preventDefault(); return; }
      if (key === '[' && !ctrl && active) { state.alignObjects('send-backward'); e.preventDefault(); return; }
      if (ctrl && key === ']' && active) { state.alignObjects('bring-front'); e.preventDefault(); return; }
      if (ctrl && key === '[' && active) { state.alignObjects('send-back'); e.preventDefault(); return; }

      // ═══════════════════════════════════════════
      // ALIGNMENT — Alt+A/D/W/S/H/V (Figma standard)
      // ═══════════════════════════════════════════
      if (alt && !ctrl && !shift) {
        switch (key.toLowerCase()) {
          case 'a': state.alignObjects('align-left'); e.preventDefault(); return;
          case 'd': state.alignObjects('align-right'); e.preventDefault(); return;
          case 'w': state.alignObjects('align-top'); e.preventDefault(); return;
          case 's': state.alignObjects('align-bottom'); e.preventDefault(); return;
          case 'h': state.alignObjects('align-center-h'); e.preventDefault(); return;
          case 'v': state.alignObjects('align-center-v'); e.preventDefault(); return;
        }
      }
      // Ctrl+Shift+H = Distribute horizontal
      if (ctrl && shift && key === 'H') { state.alignObjects('distribute-h'); e.preventDefault(); return; }
      // Ctrl+Shift+V (without clipboard) handled above as paste-in-place

      // ═══════════════════════════════════════════
      // NUDGE — Arrow keys (1px), Shift+Arrow (10px)
      // ═══════════════════════════════════════════
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key) && active) {
        const step = shift ? 10 : 1;
        switch (key) {
          case 'ArrowLeft': active.set('left', (active.left || 0) - step); break;
          case 'ArrowRight': active.set('left', (active.left || 0) + step); break;
          case 'ArrowUp': active.set('top', (active.top || 0) - step); break;
          case 'ArrowDown': active.set('top', (active.top || 0) + step); break;
        }
        active.setCoords();
        canvas.requestRenderAll();
        canvas.fire('object:moving', { target: active, e: {} });
        if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = setTimeout(() => {
          state.pushHistory();
          nudgeTimerRef.current = null;
        }, 300);
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // ZOOM
      // ═══════════════════════════════════════════
      // Ctrl+0 or Shift+1 = Zoom to fit
      if ((ctrl && key === '0') || (!ctrl && shift && key === '!')) {
        zoomToFit(canvas, state);
        e.preventDefault(); return;
      }
      // Ctrl+1 or Shift+0 = Zoom 100%
      if ((ctrl && key === '1') || (!ctrl && shift && key === ')')) {
        canvas.setZoom(1); state.setZoom(1); canvas.requestRenderAll();
        e.preventDefault(); return;
      }
      // Shift+2 = Zoom to selection
      if (!ctrl && shift && key === '@') {
        zoomToSelection(canvas, state);
        e.preventDefault(); return;
      }
      // Ctrl+= / Ctrl++ = Zoom in
      if (ctrl && (key === '=' || key === '+')) {
        const z = Math.min(canvas.getZoom() * 1.25, 10);
        canvas.setZoom(z); state.setZoom(z); canvas.requestRenderAll();
        e.preventDefault(); return;
      }
      // Ctrl+- = Zoom out
      if (ctrl && key === '-') {
        const z = Math.max(canvas.getZoom() / 1.25, 0.05);
        canvas.setZoom(z); state.setZoom(z); canvas.requestRenderAll();
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // OPACITY — 0-9 keys (no modifier) while object selected
      // 0=100%, 1=10%, 2=20%, ..., 9=90%
      // Two-digit: type "45" quickly → 45%
      // ═══════════════════════════════════════════
      if (!ctrl && !shift && !alt && active && /^[0-9]$/.test(key)) {
        const buf = opacityBufferRef.current;
        buf.chars += key;
        if (buf.timer) clearTimeout(buf.timer);

        if (buf.chars.length >= 2) {
          // Two digits typed quickly → exact percentage
          const pct = Math.min(100, Math.max(0, parseInt(buf.chars.slice(0, 2), 10)));
          canvas.getActiveObjects().forEach((o: any) => o.set('opacity', pct / 100));
          canvas.requestRenderAll();
          state.pushHistory();
          buf.chars = '';
          buf.timer = null;
        } else {
          // Wait for potential second digit
          buf.timer = setTimeout(() => {
            const digit = parseInt(buf.chars, 10);
            const opacity = digit === 0 ? 1 : digit / 10;
            canvas.getActiveObjects().forEach((o: any) => o.set('opacity', opacity));
            canvas.requestRenderAll();
            state.pushHistory();
            buf.chars = '';
            buf.timer = null;
          }, 300);
        }
        e.preventDefault(); return;
      }

      // ═══════════════════════════════════════════
      // TOOL SHORTCUTS (no modifier)
      // ═══════════════════════════════════════════
      if (!ctrl && !shift && !alt) {
        let handled = true;
        switch (key.toLowerCase()) {
          case 'v': state.setActiveTool('select'); break;
          case 'r': state.setActiveTool('rect'); break;
          case 'o': // Figma uses O for ellipse
          case 'e': state.setActiveTool('ellipse'); break;
          case 't': state.setActiveTool('text'); break;
          case 'p': state.setActiveTool('polygon'); break;
          case 'h': state.setActiveTool('pan'); break;
          case 'l': state.setActiveTool('line'); break;
          case 'f': state.setActiveTool('frame'); break;
          case 'escape':
            if (state.isDrawingPolygon) state.clearPolygonPoints();
            canvas.discardActiveObject();
            canvas.requestRenderAll();
            state.setActiveTool('select');
            state.hideContextMenu();
            break;
          default: handled = false;
        }
        if (handled) { e.preventDefault(); return; }
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
