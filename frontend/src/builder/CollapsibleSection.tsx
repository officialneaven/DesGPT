import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface Props {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export default function CollapsibleSection({ title, defaultOpen = true, children }: Props) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors select-none"
      >
        {open
          ? <ChevronDown className="h-3 w-3 text-slate-500" />
          : <ChevronRight className="h-3 w-3 text-slate-500" />
        }
        <span className="uppercase tracking-wider text-[10px]">{title}</span>
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}
