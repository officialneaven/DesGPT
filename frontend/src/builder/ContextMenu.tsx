import { useEffect, useRef } from 'react';
import {
  Copy, Clipboard, Scissors, Trash2, CopyPlus, ArrowUpToLine, ArrowUp,
  ArrowDown, ArrowDownToLine, Lock, Unlock, Eye, EyeOff, Group, Ungroup,
  Sparkles,
} from 'lucide-react';
import { useBuilderStore } from './builderStore';
import { serializeObjects, pasteFromClipboard, duplicateObjects, ungroupOnCanvas } from './useBuilderKeyboard';

interface MenuItem {
  label: string;
  icon: typeof Copy;
  shortcut?: string;
  action: () => void;
  dividerAfter?: boolean;
  disabled?: boolean;
}

export default function ContextMenu() {
  const ref = useRef<HTMLDivElement>(null);
  const { visible, x, y } = useBuilderStore((s) => s.contextMenu);
  const hideContextMenu = useBuilderStore((s) => s.hideContextMenu);
  const canvas = useBuilderStore((s) => s.canvas);
  const alignObjects = useBuilderStore((s) => s.alignObjects);

  useEffect(() => {
    if (!visible) return;
    // Delay adding listeners to avoid the same event that opened the menu from closing it
    const timeout = setTimeout(() => {
      const handler = (e: Event) => {
        if (ref.current && ref.current.contains(e.target as Node)) return;
        hideContextMenu();
      };
      window.addEventListener('click', handler, { capture: true });
      window.addEventListener('contextmenu', handler, { capture: true });
      window.addEventListener('keydown', (e: Event) => {
        if ((e as KeyboardEvent).key === 'Escape') hideContextMenu();
      }, { once: true });
      // Store cleanup refs
      (ref as any)._cleanup = () => {
        window.removeEventListener('click', handler, { capture: true });
        window.removeEventListener('contextmenu', handler, { capture: true });
      };
    }, 50);
    return () => {
      clearTimeout(timeout);
      if ((ref as any)._cleanup) { (ref as any)._cleanup(); (ref as any)._cleanup = null; }
    };
  }, [visible, hideContextMenu]);

  if (!visible || !canvas) return null;

  const active = canvas.getActiveObject();
  const hasSelection = !!active;
  const isGroup = active?.type === 'group';
  const isImage = active?.type === 'image';
  const isLocked = active && !active.selectable;
  const isVisible = active?.visible !== false;

  const handleCopy = () => {
    if (!active) return;
    serializeObjects(canvas, active).then((json) => {
      useBuilderStore.getState().setClipboard({ json, type: 'copy' });
    });
    hideContextMenu();
  };

  const handleCut = () => {
    if (!active) return;
    const toRemove = canvas.getActiveObjects();
    serializeObjects(canvas, active).then((json) => {
      useBuilderStore.getState().setClipboard({ json, type: 'cut' });
      toRemove.forEach((o: any) => canvas.remove(o));
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      useBuilderStore.getState().syncLayers();
      useBuilderStore.getState().pushHistory();
    });
    hideContextMenu();
  };

  const handlePaste = async () => {
    const clip = useBuilderStore.getState().clipboard;
    if (!clip) return;
    await pasteFromClipboard(canvas, clip.json);
    hideContextMenu();
  };

  const handleDuplicate = () => {
    if (!active) return;
    duplicateObjects(canvas, active);
    hideContextMenu();
  };

  const handleDelete = () => {
    if (!active) return;
    const selected = canvas.getActiveObjects();
    selected.forEach((o) => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    useBuilderStore.getState().syncLayers();
    useBuilderStore.getState().pushHistory();
    hideContextMenu();
  };

  const handleGroup = async () => {
    const objects = canvas.getActiveObjects();
    if (objects.length < 2) return;
    const { Group: FabricGroup } = await import('fabric');
    canvas.discardActiveObject();
    const group = new FabricGroup(objects);
    (group as any).id = crypto.randomUUID();
    (group as any).name = 'Group';
    objects.forEach((o) => canvas.remove(o));
    canvas.add(group);
    canvas.setActiveObject(group);
    canvas.requestRenderAll();
    useBuilderStore.getState().syncLayers();
    useBuilderStore.getState().pushHistory();
    hideContextMenu();
  };

  const handleUngroup = () => {
    if (!active || active.type !== 'group') return;
    ungroupOnCanvas(canvas, active);
    hideContextMenu();
  };

  const items: MenuItem[] = [
    ...(isImage ? [{
      label: 'AI Edit Image', icon: Sparkles, action: () => {
        if (active) { useBuilderStore.getState().openAIModal((active as any).id); }
        hideContextMenu();
      }, dividerAfter: true,
    }] : []),
    { label: 'Copy', icon: Copy, shortcut: 'Ctrl+C', action: handleCopy, disabled: !hasSelection },
    { label: 'Cut', icon: Scissors, shortcut: 'Ctrl+X', action: handleCut, disabled: !hasSelection },
    { label: 'Paste', icon: Clipboard, shortcut: 'Ctrl+V', action: handlePaste, dividerAfter: true },
    { label: 'Duplicate', icon: CopyPlus, shortcut: 'Ctrl+D', action: handleDuplicate, disabled: !hasSelection, dividerAfter: true },
    { label: 'Bring to Front', icon: ArrowUpToLine, shortcut: ']', action: () => { alignObjects('bring-front'); hideContextMenu(); }, disabled: !hasSelection },
    { label: 'Bring Forward', icon: ArrowUp, action: () => { alignObjects('bring-forward'); hideContextMenu(); }, disabled: !hasSelection },
    { label: 'Send Backward', icon: ArrowDown, action: () => { alignObjects('send-backward'); hideContextMenu(); }, disabled: !hasSelection },
    { label: 'Send to Back', icon: ArrowDownToLine, shortcut: '[', action: () => { alignObjects('send-back'); hideContextMenu(); }, disabled: !hasSelection, dividerAfter: true },
    ...(hasSelection && canvas.getActiveObjects().length >= 2 ? [
      { label: 'Group', icon: Group, shortcut: 'Ctrl+G', action: handleGroup },
    ] : []),
    ...(isGroup ? [
      { label: 'Ungroup', icon: Ungroup, shortcut: 'Ctrl+Shift+G', action: handleUngroup, dividerAfter: true },
    ] : []),
    { label: isLocked ? 'Unlock' : 'Lock', icon: isLocked ? Unlock : Lock, action: () => {
      if (active) { useBuilderStore.getState().toggleLock((active as any).id); } hideContextMenu();
    }, disabled: !hasSelection },
    { label: isVisible ? 'Hide' : 'Show', icon: isVisible ? EyeOff : Eye, action: () => {
      if (active) { useBuilderStore.getState().toggleVisibility((active as any).id); } hideContextMenu();
    }, disabled: !hasSelection, dividerAfter: true },
    { label: 'Delete', icon: Trash2, shortcut: 'Del', action: handleDelete, disabled: !hasSelection },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-[100] min-w-[220px] bg-[#0d0d14]/95 border border-slate-700/50 rounded-lg shadow-2xl py-1 text-[13px] backdrop-blur-sm"
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item, i) => (
        <div key={i}>
          <button
            type="button"
            disabled={item.disabled}
            onClick={item.action}
            className="w-full flex items-center gap-3 px-3 py-1.5 text-left text-slate-300 hover:bg-teal-500/10 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <item.icon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="flex-1">{item.label}</span>
            {item.shortcut && <span className="text-[10px] text-slate-600">{item.shortcut}</span>}
          </button>
          {item.dividerAfter && <div className="border-t border-slate-700/50 my-1" />}
        </div>
      ))}
    </div>
  );
}
