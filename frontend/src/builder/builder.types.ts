// ================= Template Builder Types =================

export type ActiveTool =
  | 'select' | 'rect' | 'ellipse' | 'text' | 'polygon'
  | 'image' | 'pan' | 'line' | 'arrow' | 'pen' | 'frame';

export type LayerType = 'rect' | 'ellipse' | 'polygon' | 'text' | 'image' | 'group' | 'line' | 'path' | 'frame';

export interface LayerInfo {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  groupId: string | null;
}

export interface PaperSize {
  key: string;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const BUILDER_PAPER_SIZES: PaperSize[] = [
  { key: 'a4-portrait', label: 'A4 Portrait', widthMm: 210, heightMm: 297 },
  { key: 'a4-landscape', label: 'A4 Landscape', widthMm: 297, heightMm: 210 },
  { key: 'a5', label: 'A5', widthMm: 148, heightMm: 210 },
  { key: 'dl', label: 'DL', widthMm: 99, heightMm: 210 },
  { key: 'bifold', label: 'Bifold', widthMm: 279, heightMm: 216 },
  { key: 'trifold', label: 'Trifold', widthMm: 279, heightMm: 216 },
  { key: '1080p', label: '1920x1080', widthMm: 508, heightMm: 285.75 },
  { key: 'instagram', label: 'Instagram Post', widthMm: 286.93, heightMm: 286.93 },
  { key: 'facebook-cover', label: 'Facebook Cover', widthMm: 219.08, heightMm: 83.34 },
  { key: 'presentation', label: 'Presentation 16:9', widthMm: 338.67, heightMm: 190.5 },
  { key: 'custom', label: 'Custom', widthMm: 210, heightMm: 297 },
];

/** Convert mm to canvas pixels at 96 DPI (1mm = 3.7795px) */
export const MM_TO_PX = 3.7795;

// Snap & Grid
export interface SnapConfig {
  enabled: boolean;
  gridSize: number;
  showGrid: boolean;
  snapToObjects: boolean;
  snapThreshold: number;
}

export interface GuideLine {
  orientation: 'horizontal' | 'vertical';
  position: number;
  type: 'edge' | 'center' | 'spacing';
}

// Alignment
export type AlignAction =
  | 'align-left' | 'align-center-h' | 'align-right'
  | 'align-top' | 'align-center-v' | 'align-bottom'
  | 'distribute-h' | 'distribute-v'
  | 'bring-front' | 'bring-forward' | 'send-backward' | 'send-back'
  | 'flip-h' | 'flip-v';

// Context menu
export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  targetId: string | null;
}

// Clipboard
export interface ClipboardItem {
  json: string;
  type: 'cut' | 'copy';
}

// Shadow
export interface ShadowConfig {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

// Gradient
export type GradientType = 'none' | 'linear' | 'radial';
export interface GradientConfig {
  type: GradientType;
  angle: number;
  colors: Array<{ color: string; offset: number }>;
}

// Image filters
export interface ImageFilters {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  grayscale: boolean;
  sepia: boolean;
  invert: boolean;
}

// Multi-page
export interface PageInfo {
  id: string;
  name: string;
  json: string;
  face?: 'front' | 'back';
}

/** Paper sizes that represent bifold/trifold layouts with fixed face count */
export const BIFOLD_KEYS = ['bifold'];
export const TRIFOLD_KEYS = ['trifold'];

// Text extras
export type TextDecoration = 'none' | 'underline' | 'line-through' | 'overline';
export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize';

// Blend mode
export type BlendMode =
  | 'normal' | 'multiply' | 'screen' | 'overlay'
  | 'darken' | 'lighten' | 'color-dodge' | 'color-burn'
  | 'hard-light' | 'soft-light' | 'difference' | 'exclusion';

// Color swatch
export interface ColorSwatch { name: string; color: string; }

export const DEFAULT_SWATCHES: ColorSwatch[] = [
  { name: 'Black', color: '#000000' }, { name: 'White', color: '#ffffff' },
  { name: 'Red', color: '#ef4444' }, { name: 'Orange', color: '#f97316' },
  { name: 'Yellow', color: '#eab308' }, { name: 'Green', color: '#22c55e' },
  { name: 'Teal', color: '#14b8a6' }, { name: 'Blue', color: '#3b82f6' },
  { name: 'Indigo', color: '#6366f1' }, { name: 'Purple', color: '#a855f7' },
  { name: 'Pink', color: '#ec4899' }, { name: 'Slate', color: '#64748b' },
  { name: 'Navy', color: '#1e293b' }, { name: 'Crimson', color: '#dc2626' },
  { name: 'Emerald', color: '#059669' }, { name: 'Amber', color: '#d97706' },
  { name: 'Sky', color: '#0ea5e9' }, { name: 'Violet', color: '#8b5cf6' },
  { name: 'Rose', color: '#f43f5e' }, { name: 'Gray', color: '#9ca3af' },
];
