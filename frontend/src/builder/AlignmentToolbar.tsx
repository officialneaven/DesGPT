import {
  AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
  ArrowUpToLine, ArrowDownToLine, Rows3, Columns3,
  FlipHorizontal2, FlipVertical2,
} from 'lucide-react';
import { useBuilderStore } from './builderStore';
import type { AlignAction } from './builder.types';

const alignActions: Array<{ action: AlignAction; icon: typeof AlignStartVertical; label: string }> = [
  { action: 'align-left', icon: AlignStartVertical, label: 'Align Left' },
  { action: 'align-center-h', icon: AlignCenterVertical, label: 'Center Horizontally' },
  { action: 'align-right', icon: AlignEndVertical, label: 'Align Right' },
  { action: 'align-top', icon: AlignStartHorizontal, label: 'Align Top' },
  { action: 'align-center-v', icon: AlignCenterHorizontal, label: 'Center Vertically' },
  { action: 'align-bottom', icon: AlignEndHorizontal, label: 'Align Bottom' },
  { action: 'distribute-h', icon: Columns3, label: 'Distribute Horizontally' },
  { action: 'distribute-v', icon: Rows3, label: 'Distribute Vertically' },
];

const flipActions: Array<{ action: AlignAction; icon: typeof FlipHorizontal2; label: string }> = [
  { action: 'flip-h', icon: FlipHorizontal2, label: 'Flip Horizontal' },
  { action: 'flip-v', icon: FlipVertical2, label: 'Flip Vertical' },
];

const zActions: Array<{ action: AlignAction; icon: typeof ArrowUpToLine; label: string }> = [
  { action: 'bring-front', icon: ArrowUpToLine, label: 'Bring to Front' },
  { action: 'send-back', icon: ArrowDownToLine, label: 'Send to Back' },
];

export default function AlignmentToolbar() {
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const alignObjects = useBuilderStore((s) => s.alignObjects);

  if (selectedIds.length === 0) return null;

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Alignment</h3>
      <div className="flex flex-wrap gap-1">
        {alignActions.map(({ action, icon: Icon, label }) => (
          <button
            key={action}
            type="button"
            title={label}
            onClick={() => alignObjects(action)}
            className="flex items-center justify-center h-7 w-7 rounded bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-teal-400 hover:border-teal-500/30 transition-all"
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {flipActions.map(({ action, icon: Icon, label }) => (
          <button
            key={action}
            type="button"
            title={label}
            onClick={() => alignObjects(action)}
            className="flex items-center justify-center h-7 w-7 rounded bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-teal-400 hover:border-teal-500/30 transition-all"
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>
      <div className="flex gap-1">
        {zActions.map(({ action, icon: Icon, label }) => (
          <button
            key={action}
            type="button"
            title={label}
            onClick={() => alignObjects(action)}
            className="flex items-center justify-center h-7 flex-1 gap-1 rounded bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-teal-400 hover:border-teal-500/30 text-[10px] transition-all"
          >
            <Icon className="h-3 w-3" />
            {label.split(' ').slice(-1)}
          </button>
        ))}
      </div>
    </div>
  );
}
