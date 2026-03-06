import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Bold, Italic, Underline, Strikethrough,
  ChevronDown, Search,
} from 'lucide-react';
import { useBuilderStore } from './builderStore';
import {
  FONTS, FONT_CATEGORIES, loadGoogleFont, preloadPopularFonts,
  type FontInfo, type FontCategory,
} from './fonts';
import { ColorPickerTrigger } from './ColorPicker';

interface TextProps {
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  fontStyle: string;
  fill: string;
  textAlign: string;
  lineHeight: number;
  charSpacing: number;
  underline: boolean;
  linethrough: boolean;
  overline: boolean;
  textTransform: string;
}

const FONT_SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96, 128];

const WEIGHT_LABELS: Record<number, string> = {
  100: 'Thin',
  200: 'ExtraLight',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
  800: 'ExtraBold',
  900: 'Black',
};

/** Group fonts by category for the dropdown */
function groupedFonts(): Map<FontCategory, FontInfo[]> {
  const map = new Map<FontCategory, FontInfo[]>();
  for (const cat of FONT_CATEGORIES) {
    map.set(cat.key, FONTS.filter((f) => f.category === cat.key));
  }
  return map;
}

/**
 * Find all text objects that should be affected by text property changes.
 * - Direct text selection → that text
 * - ActiveSelection → only text objects in selection
 * - Group → text objects inside group
 * - Frame / Rect → text objects visually inside the rect bounds
 */
function getTextTargets(canvas: any): any[] {
  const active = canvas?.getActiveObject();
  if (!active) return [];
  const type = ((active.type || '') as string).toLowerCase();

  // Direct text
  if (type.includes('text')) return [active];

  // ActiveSelection / multi-select
  if (type === 'activeselection') {
    return canvas.getActiveObjects().filter((o: any) => ((o.type || '') as string).toLowerCase().includes('text'));
  }

  // Group → recurse into group objects
  if (type === 'group') {
    const collect = (group: any): any[] => {
      const result: any[] = [];
      for (const child of (group.getObjects?.() || [])) {
        if (((child.type || '') as string).toLowerCase().includes('text')) result.push(child);
        if (((child.type || '') as string).toLowerCase() === 'group') result.push(...collect(child));
      }
      return result;
    };
    return collect(active);
  }

  // Frame / Rect → find text objects visually inside bounds
  if (type === 'rect') {
    const bound = active.getBoundingRect();
    const texts: any[] = [];
    for (const obj of canvas.getObjects()) {
      if (obj === active) continue;
      if (!((obj.type || '') as string).toLowerCase().includes('text')) continue;
      const ob = obj.getBoundingRect();
      // Text center must be inside the rect
      const cx = ob.left + ob.width / 2;
      const cy = ob.top + ob.height / 2;
      if (cx >= bound.left && cx <= bound.left + bound.width &&
          cy >= bound.top && cy <= bound.top + bound.height) {
        texts.push(obj);
      }
    }
    return texts;
  }

  return [];
}

export default function TextSection() {
  const canvas = useBuilderStore((s) => s.canvas);
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const [props, setProps] = useState<TextProps>({
    fontFamily: 'Inter',
    fontSize: 24,
    fontWeight: 'normal',
    fontStyle: 'normal',
    fill: '#1a1a2e',
    textAlign: 'left',
    lineHeight: 1.2,
    charSpacing: 0,
    underline: false,
    linethrough: false,
    overline: false,
    textTransform: 'none',
  });

  // Font picker state
  const [fontDropdownOpen, setFontDropdownOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState('');
  const fontDropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Preload popular fonts on mount
  useEffect(() => {
    preloadPopularFonts();
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (fontDropdownRef.current && !fontDropdownRef.current.contains(e.target as Node)) {
        setFontDropdownOpen(false);
        setFontSearch('');
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Focus search on dropdown open
  useEffect(() => {
    if (fontDropdownOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [fontDropdownOpen]);

  const grouped = useMemo(() => groupedFonts(), []);

  // Filtered fonts based on search
  const filteredGrouped = useMemo(() => {
    if (!fontSearch.trim()) return grouped;
    const q = fontSearch.toLowerCase();
    const result = new Map<FontCategory, FontInfo[]>();
    for (const [cat, fonts] of grouped) {
      const filtered = fonts.filter((f) => f.family.toLowerCase().includes(q));
      if (filtered.length > 0) result.set(cat, filtered);
    }
    return result;
  }, [grouped, fontSearch]);

  // Get available weights for current font
  const currentFontInfo = useMemo(() => {
    const familyClean = props.fontFamily.split(',')[0].trim();
    return FONTS.find((f) => f.family === familyClean);
  }, [props.fontFamily]);

  const availableWeights = useMemo(() => {
    if (!currentFontInfo) return [400, 700]; // fallback
    return currentFontInfo.weights;
  }, [currentFontInfo]);

  const read = useCallback(() => {
    if (!canvas || selectedIds.length === 0) return;
    const targets = getTextTargets(canvas);
    if (targets.length === 0) return;
    const t = targets[0] as any;
    setProps({
      fontFamily: t.fontFamily || 'Inter',
      fontSize: t.fontSize || 24,
      fontWeight: t.fontWeight || 'normal',
      fontStyle: t.fontStyle || 'normal',
      fill: (typeof t.fill === 'string' ? t.fill : '#1a1a2e') || '#1a1a2e',
      textAlign: t.textAlign || 'left',
      lineHeight: t.lineHeight ?? 1.2,
      charSpacing: t.charSpacing ?? 0,
      underline: t.underline || false,
      linethrough: t.linethrough || false,
      overline: t.overline || false,
      textTransform: t.textTransform || 'none',
    });
  }, [canvas, selectedIds]);

  useEffect(() => {
    read();
    if (!canvas) return;
    canvas.on('object:modified', read);
    canvas.on('text:changed', read);
    canvas.on('selection:created', read);
    canvas.on('selection:updated', read);
    return () => {
      canvas.off('object:modified', read);
      canvas.off('text:changed', read);
      canvas.off('selection:created', read);
      canvas.off('selection:updated', read);
    };
  }, [canvas, read]);

  const update = (key: string, value: any) => {
    if (!canvas) return;
    const targets = getTextTargets(canvas);
    if (targets.length === 0) return;
    targets.forEach((t: any) => t.set(key as any, value));
    canvas.requestRenderAll();
    setProps((prev) => ({ ...prev, [key]: value }));
  };

  const textTargets = canvas ? getTextTargets(canvas) : [];
  if (textTargets.length === 0 || selectedIds.length === 0) return null;

  const displayFamily = props.fontFamily.split(',')[0].trim();

  // Resolve numeric weight for display
  const currentWeightNum = props.fontWeight === 'bold' ? 700
    : props.fontWeight === 'normal' ? 400
    : Number(props.fontWeight) || 400;

  const handleSelectFont = (family: string) => {
    loadGoogleFont(family);
    update('fontFamily', family);
    useBuilderStore.getState().pushHistory();
    setFontDropdownOpen(false);
    setFontSearch('');
  };

  const alignButtons = [
    { value: 'left', icon: AlignLeft },
    { value: 'center', icon: AlignCenter },
    { value: 'right', icon: AlignRight },
    { value: 'justify', icon: AlignJustify },
  ];

  const inputClass = 'bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-[11px] text-slate-300 focus:border-teal-500/50 focus:outline-none';
  const toggleActive = 'bg-teal-500/15 text-teal-400 border border-teal-500/30';
  const toggleInactive = 'bg-slate-800/50 text-slate-400 border border-slate-700/50 hover:text-slate-200 hover:bg-slate-700/50';

  return (
    <div className="p-3 space-y-2.5">
      <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">Text</h3>

      {/* ── Font Family ── full-width custom dropdown with search + preview */}
      <div className="relative" ref={fontDropdownRef}>
        <button
          type="button"
          onClick={() => setFontDropdownOpen(!fontDropdownOpen)}
          className={`w-full flex items-center justify-between ${inputClass} h-8 cursor-pointer`}
          style={{ fontFamily: `"${displayFamily}", sans-serif` }}
        >
          <span className="truncate">{displayFamily}</span>
          <ChevronDown className="h-3 w-3 text-slate-500 shrink-0 ml-1" />
        </button>

        {fontDropdownOpen && (
          <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-[#0d0d14] border border-slate-700/50 rounded-lg shadow-2xl max-h-80 flex flex-col overflow-hidden">
            {/* Search bar */}
            <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-slate-700/50">
              <Search className="h-3 w-3 text-slate-500 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search fonts..."
                value={fontSearch}
                onChange={(e) => setFontSearch(e.target.value)}
                className="flex-1 bg-transparent text-[11px] text-slate-300 placeholder-slate-600 focus:outline-none"
              />
            </div>

            {/* Font list grouped by category */}
            <div className="overflow-y-auto flex-1 scrollbar-thin">
              {Array.from(filteredGrouped.entries()).map(([catKey, fonts]) => {
                const catLabel = FONT_CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
                return (
                  <div key={catKey}>
                    <div className="px-2.5 py-1 text-[9px] font-bold text-slate-500 uppercase tracking-widest bg-slate-900 sticky top-0">
                      {catLabel}
                    </div>
                    {fonts.map((f) => {
                      const isActive = displayFamily === f.family;
                      return (
                        <button
                          key={f.family}
                          type="button"
                          onClick={() => handleSelectFont(f.family)}
                          onMouseEnter={() => loadGoogleFont(f.family)}
                          className={`w-full text-left px-2.5 py-1.5 text-[12px] truncate transition-colors ${
                            isActive
                              ? 'bg-teal-500/15 text-teal-400'
                              : 'text-slate-300 hover:bg-slate-700/50'
                          }`}
                          style={{ fontFamily: `"${f.family}", ${f.category}` }}
                        >
                          {f.family}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              {filteredGrouped.size === 0 && (
                <div className="px-3 py-4 text-[11px] text-slate-500 text-center">No fonts found</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Font Size + Weight ── same row */}
      <div className="flex items-center gap-1.5">
        <select
          title="Font size"
          value={props.fontSize}
          onChange={(e) => { update('fontSize', Number(e.target.value)); useBuilderStore.getState().pushHistory(); }}
          className={`w-15 h-7 ${inputClass}`}
        >
          {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          title="Font weight"
          value={currentWeightNum}
          onChange={(e) => {
            const v = Number(e.target.value);
            update('fontWeight', v === 400 ? 'normal' : v === 700 ? 'bold' : String(v));
            useBuilderStore.getState().pushHistory();
          }}
          className={`flex-1 h-7 ${inputClass}`}
        >
          {availableWeights.map((w) => (
            <option key={w} value={w}>{WEIGHT_LABELS[w] || w}</option>
          ))}
        </select>
      </div>

      {/* ── Style toggles: B I U S ── tight group */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          title="Bold"
          onClick={() => { update('fontWeight', props.fontWeight === 'bold' || currentWeightNum === 700 ? 'normal' : 'bold'); useBuilderStore.getState().pushHistory(); }}
          className={`h-7 w-7 rounded-l flex items-center justify-center text-xs transition-colors ${
            props.fontWeight === 'bold' || currentWeightNum === 700 ? toggleActive : toggleInactive
          }`}
        ><Bold className="h-3.5 w-3.5" /></button>
        <button
          type="button"
          title="Italic"
          onClick={() => { update('fontStyle', props.fontStyle === 'italic' ? 'normal' : 'italic'); useBuilderStore.getState().pushHistory(); }}
          className={`h-7 w-7 flex items-center justify-center text-xs transition-colors ${
            props.fontStyle === 'italic' ? toggleActive : toggleInactive
          }`}
        ><Italic className="h-3.5 w-3.5" /></button>
        <button
          type="button"
          title="Underline"
          onClick={() => { update('underline', !props.underline); useBuilderStore.getState().pushHistory(); }}
          className={`h-7 w-7 flex items-center justify-center text-xs transition-colors ${
            props.underline ? toggleActive : toggleInactive
          }`}
        ><Underline className="h-3.5 w-3.5" /></button>
        <button
          type="button"
          title="Strikethrough"
          onClick={() => { update('linethrough', !props.linethrough); useBuilderStore.getState().pushHistory(); }}
          className={`h-7 w-7 rounded-r flex items-center justify-center text-xs transition-colors ${
            props.linethrough ? toggleActive : toggleInactive
          }`}
        ><Strikethrough className="h-3.5 w-3.5" /></button>

        {/* spacer */}
        <div className="w-2" />

        {/* ── Alignment toggles ── tight group, same row */}
        {alignButtons.map(({ value, icon: Icon }, i) => (
          <button
            key={value}
            type="button"
            onClick={() => { update('textAlign', value); useBuilderStore.getState().pushHistory(); }}
            title={`Align ${value}`}
            className={`h-7 w-7 flex items-center justify-center text-xs transition-colors ${
              i === 0 ? 'rounded-l' : i === alignButtons.length - 1 ? 'rounded-r' : ''
            } ${props.textAlign === value ? toggleActive : toggleInactive}`}
          ><Icon className="h-3.5 w-3.5" /></button>
        ))}
      </div>

      {/* ── Color ── */}
      <div className="flex items-center gap-1.5">
        <ColorPickerTrigger
          color={props.fill}
          onChange={(c) => { update('fill', c); useBuilderStore.getState().pushHistory(); }}
          size={28}
        />
        <input
          type="text"
          title="Text color hex"
          value={props.fill}
          onChange={(e) => update('fill', e.target.value)}
          onBlur={() => useBuilderStore.getState().pushHistory()}
          className={`flex-1 h-7 ${inputClass} font-mono`}
        />
      </div>

      {/* ── Line Height + Letter Spacing ── compact inputs, same row */}
      <div className="flex items-center gap-1.5">
        <div className="flex-1 flex items-center gap-1">
          <span className="text-[9px] text-slate-500 shrink-0 w-5" title="Line height">LH</span>
          <input
            type="number"
            title="Line height"
            min={0.5}
            max={4}
            step={0.05}
            value={props.lineHeight}
            onChange={(e) => update('lineHeight', Number(e.target.value))}
            onBlur={() => useBuilderStore.getState().pushHistory()}
            className={`w-full h-7 ${inputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
          />
        </div>
        <div className="flex-1 flex items-center gap-1">
          <span className="text-[9px] text-slate-500 shrink-0 w-5" title="Letter spacing">LS</span>
          <input
            type="number"
            title="Letter spacing"
            min={-200}
            max={800}
            step={10}
            value={props.charSpacing}
            onChange={(e) => update('charSpacing', Number(e.target.value))}
            onBlur={() => useBuilderStore.getState().pushHistory()}
            className={`w-full h-7 ${inputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
          />
        </div>
      </div>

      {/* ── Text Transform ── */}
      <div className="flex items-center gap-0.5">
        {(['none', 'uppercase', 'lowercase', 'capitalize'] as const).map((v, i, arr) => (
          <button
            key={v}
            type="button"
            title={v === 'none' ? 'Normal case' : v}
            onClick={() => {
              if (!canvas) return;
              const targets = getTextTargets(canvas);
              if (targets.length === 0) return;
              targets.forEach((t: any) => {
                let text = t.text || '';
                switch (v) {
                  case 'uppercase': text = text.toUpperCase(); break;
                  case 'lowercase': text = text.toLowerCase(); break;
                  case 'capitalize': text = text.replace(/\b\w/g, (c: string) => c.toUpperCase()); break;
                  default: break;
                }
                if (v !== 'none') t.set('text', text);
              });
              canvas.requestRenderAll();
              useBuilderStore.getState().pushHistory();
            }}
            className={`h-7 px-2 text-[10px] font-medium transition-colors ${
              i === 0 ? 'rounded-l' : i === arr.length - 1 ? 'rounded-r' : ''
            } ${toggleInactive}`}
          >
            {v === 'none' ? 'Aa' : v === 'uppercase' ? 'AA' : v === 'lowercase' ? 'aa' : 'Aa+'}
          </button>
        ))}
      </div>
    </div>
  );
}
