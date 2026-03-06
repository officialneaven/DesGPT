import { useState, useRef, useCallback, useEffect, type PointerEvent as RPointerEvent } from 'react';

// =====================================================================
//  HSV <-> RGB <-> Hex  (pure math, no external library)
// =====================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  v = clamp(v, 0, 1);
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60)       { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else              { r = c; g = 0; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r)      h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else                h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length !== 6) return [0, 0, 0];
  const n = parseInt(h, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
}

function hexToHsv(hex: string): [number, number, number] {
  return rgbToHsv(...hexToRgb(hex));
}

function hsvToHex(h: number, s: number, v: number): string {
  return rgbToHex(...hsvToRgb(h, s, v));
}

function isValidHex(hex: string): boolean {
  return /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex);
}

/** The pure hue color for a given hue degree (full saturation, full value). */
function pureHueHex(h: number): string {
  return rgbToHex(...hsvToRgb(h, 1, 1));
}

// =====================================================================
//  Props
// =====================================================================

export interface ColorPickerProps {
  color: string;           // hex like '#ff0000'
  opacity?: number;        // 0-1, default 1
  onChange: (color: string, opacity: number) => void;
  onClose: () => void;
  pageColors?: string[];   // colors used on current canvas page
}

// =====================================================================
//  Constants
// =====================================================================

const SV_SIZE = 192;      // saturation-value square (px)
const CURSOR_R = 6;       // SV cursor radius
const CHECKERBOARD_SIZE = 6;

// =====================================================================
//  Saturation/Value Canvas
// =====================================================================

function useSVCanvas(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  hue: number,
) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Layer 1: horizontal white -> hue
    const hGrad = ctx.createLinearGradient(0, 0, w, 0);
    hGrad.addColorStop(0, '#ffffff');
    hGrad.addColorStop(1, pureHueHex(hue));
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, w, h);

    // Layer 2: vertical transparent -> black
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
  }, [canvasRef, hue]);
}

// =====================================================================
//  ColorPicker component
// =====================================================================

export default function ColorPicker({
  color,
  opacity: opacityProp = 1,
  onChange,
  onClose,
  pageColors,
}: ColorPickerProps) {
  // ---- State ----
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(color));
  const [alpha, setAlpha] = useState(opacityProp);
  const [hexInput, setHexInput] = useState(() => color.replace('#', '').toUpperCase());
  const [opacityInput, setOpacityInput] = useState(() => String(Math.round(opacityProp * 100)));

  // Refs
  const rootRef = useRef<HTMLDivElement>(null);
  const svCanvasRef = useRef<HTMLCanvasElement>(null);
  const hueTrackRef = useRef<HTMLDivElement>(null);
  const alphaTrackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<'sv' | 'hue' | 'alpha' | null>(null);

  // Derived
  const [h, s, v] = hsv;
  const currentHex = hsvToHex(h, s, v);
  const [cr, cg, cb] = hsvToRgb(h, s, v);

  // ---- Draw SV canvas when hue changes ----
  useSVCanvas(svCanvasRef, h);

  // ---- Sync outward ----
  const emitChange = useCallback((hex: string, a: number) => {
    onChange(hex, a);
  }, [onChange]);

  // ---- Click outside ----
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [onClose]);

  // ---- Sync when external props change ----
  useEffect(() => {
    const newHsv = hexToHsv(color);
    setHsv(newHsv);
    setHexInput(color.replace('#', '').toUpperCase());
  }, [color]);

  useEffect(() => {
    setAlpha(opacityProp);
    setOpacityInput(String(Math.round(opacityProp * 100)));
  }, [opacityProp]);

  // ======================= Interaction helpers =======================

  const setSVFromPointer = useCallback((clientX: number, clientY: number) => {
    const canvas = svCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clamp(clientX - rect.left, 0, rect.width);
    const y = clamp(clientY - rect.top, 0, rect.height);
    const newS = x / rect.width;
    const newV = 1 - y / rect.height;
    setHsv((prev) => {
      const next: [number, number, number] = [prev[0], newS, newV];
      const hex = hsvToHex(...next);
      setHexInput(hex.replace('#', '').toUpperCase());
      emitChange(hex, alpha);
      return next;
    });
  }, [alpha, emitChange]);

  const setHueFromPointer = useCallback((clientX: number) => {
    const track = hueTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const x = clamp(clientX - rect.left, 0, rect.width);
    const newH = (x / rect.width) * 360;
    setHsv((prev) => {
      const next: [number, number, number] = [newH, prev[1], prev[2]];
      const hex = hsvToHex(...next);
      setHexInput(hex.replace('#', '').toUpperCase());
      emitChange(hex, alpha);
      return next;
    });
  }, [alpha, emitChange]);

  const setAlphaFromPointer = useCallback((clientX: number) => {
    const track = alphaTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const x = clamp(clientX - rect.left, 0, rect.width);
    const newAlpha = x / rect.width;
    setAlpha(newAlpha);
    setOpacityInput(String(Math.round(newAlpha * 100)));
    emitChange(currentHex, newAlpha);
  }, [currentHex, emitChange]);

  // ---- Unified pointer handlers ----
  const onPointerDown = useCallback((e: RPointerEvent, area: 'sv' | 'hue' | 'alpha') => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragging.current = area;
    if (area === 'sv') setSVFromPointer(e.clientX, e.clientY);
    else if (area === 'hue') setHueFromPointer(e.clientX);
    else setAlphaFromPointer(e.clientX);
  }, [setSVFromPointer, setHueFromPointer, setAlphaFromPointer]);

  const onPointerMove = useCallback((e: RPointerEvent) => {
    if (!dragging.current) return;
    e.preventDefault();
    if (dragging.current === 'sv') setSVFromPointer(e.clientX, e.clientY);
    else if (dragging.current === 'hue') setHueFromPointer(e.clientX);
    else setAlphaFromPointer(e.clientX);
  }, [setSVFromPointer, setHueFromPointer, setAlphaFromPointer]);

  const onPointerUp = useCallback(() => {
    dragging.current = null;
  }, []);

  // ---- Hex input ----
  const handleHexChange = (val: string) => {
    const cleaned = val.replace('#', '').toUpperCase();
    setHexInput(cleaned);
    const withHash = '#' + cleaned;
    if (isValidHex(withHash)) {
      const newHsv = hexToHsv(withHash);
      setHsv(newHsv);
      emitChange(hsvToHex(...newHsv), alpha);
    }
  };

  const handleHexBlur = () => {
    // Normalize back to 6-char hex
    const withHash = '#' + hexInput;
    if (isValidHex(withHash)) {
      const rgb = hexToRgb(withHash);
      const normalized = rgbToHex(...rgb);
      setHexInput(normalized.replace('#', '').toUpperCase());
    } else {
      // Revert to current valid color
      setHexInput(currentHex.replace('#', '').toUpperCase());
    }
  };

  // ---- Opacity input ----
  const handleOpacityChange = (val: string) => {
    setOpacityInput(val);
    const n = parseInt(val, 10);
    if (!isNaN(n)) {
      const clamped = clamp(n, 0, 100) / 100;
      setAlpha(clamped);
      emitChange(currentHex, clamped);
    }
  };

  const handleOpacityBlur = () => {
    setOpacityInput(String(Math.round(alpha * 100)));
  };

  // ---- Apply a swatch ----
  const applySwatch = (hex: string) => {
    const newHsv = hexToHsv(hex);
    setHsv(newHsv);
    setHexInput(hex.replace('#', '').toUpperCase());
    emitChange(hex, alpha);
  };

  // ---- SV cursor position ----
  const svCursorX = s * SV_SIZE;
  const svCursorY = (1 - v) * SV_SIZE;

  // ---- Hue thumb position ----
  const hueThumbX = (h / 360) * 100;

  // ---- Alpha thumb position ----
  const alphaThumbX = alpha * 100;

  // ---- Page colors (max 12 shown) ----
  const MAX_SWATCHES = 12;
  const uniquePageColors = pageColors
    ? Array.from(new Set(pageColors.map((c) => c.toLowerCase())))
    : [];
  const visibleSwatches = uniquePageColors.slice(0, MAX_SWATCHES);
  const overflowCount = Math.max(0, uniquePageColors.length - MAX_SWATCHES);

  // ===================================================================
  //  Render
  // ===================================================================

  return (
    <div
      ref={rootRef}
      className="absolute z-50 w-58 rounded-lg border border-slate-700/50 bg-[#1a1a25] shadow-xl shadow-black/40 select-none"
      style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {/* ============ Saturation / Value square ============ */}
      <div
        className="relative m-3 mb-2 cursor-crosshair overflow-hidden rounded"
        style={{ width: SV_SIZE, height: SV_SIZE }}
      >
        <canvas
          ref={svCanvasRef}
          width={SV_SIZE}
          height={SV_SIZE}
          className="block rounded"
          onPointerDown={(e) => onPointerDown(e, 'sv')}
        />
        {/* Cursor circle */}
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
          style={{
            width: CURSOR_R * 2,
            height: CURSOR_R * 2,
            left: svCursorX,
            top: svCursorY,
            boxShadow: '0 0 0 1px rgba(0,0,0,0.3), inset 0 0 0 1px rgba(0,0,0,0.2)',
          }}
        />
      </div>

      {/* ============ Hue slider ============ */}
      <div className="mx-3 mb-2">
        <div
          ref={hueTrackRef}
          className="relative h-3 cursor-pointer rounded-full"
          style={{
            background:
              'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
          }}
          onPointerDown={(e) => onPointerDown(e, 'hue')}
        >
          <div
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
            style={{
              width: 14,
              height: 14,
              left: `${hueThumbX}%`,
              backgroundColor: pureHueHex(h),
              boxShadow: '0 0 0 1px rgba(0,0,0,0.3)',
            }}
          />
        </div>
      </div>

      {/* ============ Opacity slider ============ */}
      <div className="mx-3 mb-3">
        <div
          ref={alphaTrackRef}
          className="relative h-3 cursor-pointer rounded-full overflow-hidden"
          style={{
            backgroundImage: `
              linear-gradient(45deg, #ccc 25%, transparent 25%),
              linear-gradient(-45deg, #ccc 25%, transparent 25%),
              linear-gradient(45deg, transparent 75%, #ccc 75%),
              linear-gradient(-45deg, transparent 75%, #ccc 75%)
            `,
            backgroundSize: `${CHECKERBOARD_SIZE * 2}px ${CHECKERBOARD_SIZE * 2}px`,
            backgroundPosition: `0 0, 0 ${CHECKERBOARD_SIZE}px, ${CHECKERBOARD_SIZE}px -${CHECKERBOARD_SIZE}px, -${CHECKERBOARD_SIZE}px 0`,
          }}
          onPointerDown={(e) => onPointerDown(e, 'alpha')}
        >
          {/* Gradient overlay */}
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: `linear-gradient(to right, transparent, ${currentHex})`,
            }}
          />
          {/* Thumb */}
          <div
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
            style={{
              width: 14,
              height: 14,
              left: `${alphaThumbX}%`,
              backgroundColor: currentHex,
              boxShadow: '0 0 0 1px rgba(0,0,0,0.3)',
            }}
          />
        </div>
      </div>

      {/* ============ Hex + Opacity inputs ============ */}
      <div className="mx-3 mb-2 flex items-center gap-1.5">
        {/* Swatch preview */}
        <div
          className="h-7 w-7 shrink-0 rounded border border-slate-700/50"
          style={{ backgroundColor: currentHex, opacity: alpha }}
        />
        {/* Hex */}
        <div className="flex items-center gap-0 flex-1 min-w-0 h-7 rounded bg-slate-800/50 border border-slate-700/30">
          <span className="text-[10px] text-slate-500 pl-1.5 select-none">#</span>
          <input
            type="text"
            title="Hex color value"
            value={hexInput}
            maxLength={6}
            onChange={(e) => handleHexChange(e.target.value)}
            onBlur={handleHexBlur}
            className="bg-transparent border-none text-[11px] text-slate-300 w-full px-0.5 py-0 h-full focus:outline-none"
          />
        </div>
        {/* Opacity */}
        <div className="flex items-center gap-0 shrink-0 h-7 rounded bg-slate-800/50 border border-slate-700/30 w-16">
          <input
            type="text"
            title="Opacity percentage"
            value={opacityInput}
            maxLength={3}
            onChange={(e) => handleOpacityChange(e.target.value)}
            onBlur={handleOpacityBlur}
            className="bg-transparent border-none text-[11px] text-slate-300 text-right w-full px-1.5 py-0 h-full focus:outline-none"
          />
          <span className="text-[10px] text-slate-500 pr-1.5 select-none">%</span>
        </div>
      </div>

      {/* ============ RGB readout (compact) ============ */}
      <div className="mx-3 mb-2 flex items-center gap-2 text-[10px] text-slate-500">
        <span>R {cr}</span>
        <span>G {cg}</span>
        <span>B {cb}</span>
      </div>

      {/* ============ Page colors swatches ============ */}
      {uniquePageColors.length > 0 && (
        <>
          <div className="h-px bg-slate-700/40 mx-3" />
          <div className="mx-3 mt-2 mb-3">
            <span className="text-[10px] font-medium text-slate-500 block mb-1.5 select-none">
              On this page
            </span>
            <div className="flex flex-wrap gap-1 items-center">
              {visibleSwatches.map((c) => (
                <button
                  key={c}
                  type="button"
                  title={c.toUpperCase()}
                  onClick={() => applySwatch(c)}
                  className={`h-5 w-5 rounded-sm border cursor-pointer transition-transform hover:scale-110 ${
                    c.toLowerCase() === currentHex.toLowerCase()
                      ? 'border-teal-500 ring-1 ring-teal-500/50'
                      : 'border-slate-700/50'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              {overflowCount > 0 && (
                <span className="text-[10px] text-slate-500 ml-0.5 select-none">
                  +{overflowCount}
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// =====================================================================
//  ColorPickerTrigger  —  Swatch button that toggles the picker
// =====================================================================

export interface ColorPickerTriggerProps {
  color: string;
  opacity?: number;
  onChange: (color: string, opacity: number) => void;
  pageColors?: string[];
  /** Extra classes on the outer wrapper */
  className?: string;
  /** Size of the swatch button in px (default 24) */
  size?: number;
}

export function ColorPickerTrigger({
  color,
  opacity = 1,
  onChange,
  pageColors,
  className = '',
  size = 24,
}: ColorPickerTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        title="Pick color"
        onClick={() => setOpen((v) => !v)}
        className="rounded border border-slate-700/50 cursor-pointer hover:ring-1 hover:ring-teal-500/40 transition-shadow"
        style={{
          width: size,
          height: size,
          backgroundColor: color,
          opacity,
        }}
      />
      {open && (
        <ColorPicker
          color={color}
          opacity={opacity}
          onChange={onChange}
          onClose={() => setOpen(false)}
          pageColors={pageColors}
        />
      )}
    </div>
  );
}
