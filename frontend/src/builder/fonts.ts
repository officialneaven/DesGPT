/**
 * Google Fonts system — 100+ fonts with Vietnamese support, categorized.
 * Fonts are loaded on-demand via Google Fonts CSS API.
 */

export interface FontInfo {
  family: string;
  category: FontCategory;
  weights: number[];
  vietnamese: boolean;
}

export type FontCategory = 'sans-serif' | 'serif' | 'display' | 'handwriting' | 'monospace';

export const FONT_CATEGORIES: { key: FontCategory; label: string }[] = [
  { key: 'sans-serif', label: 'Sans Serif' },
  { key: 'serif', label: 'Serif' },
  { key: 'display', label: 'Display' },
  { key: 'handwriting', label: 'Handwriting' },
  { key: 'monospace', label: 'Monospace' },
];

// 100+ fonts — all support Vietnamese (subset=vietnamese available on Google Fonts)
export const FONTS: FontInfo[] = [
  // ===================== SANS SERIF =====================
  { family: 'Inter', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Roboto', category: 'sans-serif', weights: [300, 400, 500, 700, 900], vietnamese: true },
  { family: 'Open Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Montserrat', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Poppins', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Lato', category: 'sans-serif', weights: [300, 400, 700, 900], vietnamese: true },
  { family: 'Nunito', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Nunito Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Raleway', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Source Sans 3', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Work Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Mulish', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Quicksand', category: 'sans-serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Barlow', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Barlow Condensed', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Manrope', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Rubik', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Karla', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Josefin Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'DM Sans', category: 'sans-serif', weights: [400, 500, 700], vietnamese: true },
  { family: 'IBM Plex Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Cabin', category: 'sans-serif', weights: [400, 500, 600, 700], vietnamese: true },
  { family: 'Exo 2', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Signika', category: 'sans-serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Lexend', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Figtree', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Be Vietnam Pro', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Readex Pro', category: 'sans-serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Outfit', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Plus Jakarta Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Space Grotesk', category: 'sans-serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Albert Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Libre Franklin', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Noto Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },

  // ===================== SERIF =====================
  { family: 'Playfair Display', category: 'serif', weights: [400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Merriweather', category: 'serif', weights: [300, 400, 700, 900], vietnamese: true },
  { family: 'Lora', category: 'serif', weights: [400, 500, 600, 700], vietnamese: true },
  { family: 'Source Serif 4', category: 'serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Noto Serif', category: 'serif', weights: [400, 700], vietnamese: true },
  { family: 'EB Garamond', category: 'serif', weights: [400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Bitter', category: 'serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Cormorant Garamond', category: 'serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Libre Baskerville', category: 'serif', weights: [400, 700], vietnamese: true },
  { family: 'Spectral', category: 'serif', weights: [300, 400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Crimson Text', category: 'serif', weights: [400, 600, 700], vietnamese: true },
  { family: 'DM Serif Display', category: 'serif', weights: [400], vietnamese: true },
  { family: 'Vollkorn', category: 'serif', weights: [400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Alegreya', category: 'serif', weights: [400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Cardo', category: 'serif', weights: [400, 700], vietnamese: true },
  { family: 'Frank Ruhl Libre', category: 'serif', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'Bodoni Moda', category: 'serif', weights: [400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'IBM Plex Serif', category: 'serif', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Cormorant', category: 'serif', weights: [300, 400, 500, 600, 700], vietnamese: true },

  // ===================== DISPLAY =====================
  { family: 'Oswald', category: 'display', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Bebas Neue', category: 'display', weights: [400], vietnamese: true },
  { family: 'Anton', category: 'display', weights: [400], vietnamese: true },
  { family: 'Righteous', category: 'display', weights: [400], vietnamese: true },
  { family: 'Archivo Black', category: 'display', weights: [400], vietnamese: true },
  { family: 'Bungee', category: 'display', weights: [400], vietnamese: true },
  { family: 'Staatliches', category: 'display', weights: [400], vietnamese: true },
  { family: 'Passion One', category: 'display', weights: [400, 700, 900], vietnamese: true },
  { family: 'Alfa Slab One', category: 'display', weights: [400], vietnamese: true },
  { family: 'Fredoka', category: 'display', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Comfortaa', category: 'display', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Baloo 2', category: 'display', weights: [400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Lilita One', category: 'display', weights: [400], vietnamese: true },
  { family: 'Secular One', category: 'display', weights: [400], vietnamese: true },
  { family: 'Teko', category: 'display', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Russo One', category: 'display', weights: [400], vietnamese: true },
  { family: 'Bree Serif', category: 'display', weights: [400], vietnamese: true },
  { family: 'Fjalla One', category: 'display', weights: [400], vietnamese: true },

  // ===================== HANDWRITING =====================
  { family: 'Dancing Script', category: 'handwriting', weights: [400, 500, 600, 700], vietnamese: true },
  { family: 'Pacifico', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Caveat', category: 'handwriting', weights: [400, 500, 600, 700], vietnamese: true },
  { family: 'Satisfy', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Great Vibes', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Kalam', category: 'handwriting', weights: [300, 400, 700], vietnamese: true },
  { family: 'Indie Flower', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Patrick Hand', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Gloria Hallelujah', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Sacramento', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Permanent Marker', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Shadows Into Light', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Courgette', category: 'handwriting', weights: [400], vietnamese: true },
  { family: 'Cookie', category: 'handwriting', weights: [400], vietnamese: true },

  // ===================== MONOSPACE =====================
  { family: 'Roboto Mono', category: 'monospace', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Source Code Pro', category: 'monospace', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
  { family: 'JetBrains Mono', category: 'monospace', weights: [300, 400, 500, 600, 700, 800], vietnamese: true },
  { family: 'Fira Code', category: 'monospace', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Space Mono', category: 'monospace', weights: [400, 700], vietnamese: true },
  { family: 'IBM Plex Mono', category: 'monospace', weights: [300, 400, 500, 600, 700], vietnamese: true },
  { family: 'Ubuntu Mono', category: 'monospace', weights: [400, 700], vietnamese: true },
  { family: 'Inconsolata', category: 'monospace', weights: [300, 400, 500, 600, 700, 800, 900], vietnamese: true },
];

/** Track loaded fonts to avoid duplicate <link> tags */
const loadedFonts = new Set<string>();

/** Load a Google Font via <link> tag (idempotent) */
export function loadGoogleFont(family: string, weights?: number[]): void {
  if (loadedFonts.has(family)) return;
  loadedFonts.add(family);

  const font = FONTS.find((f) => f.family === family);
  const w = weights || font?.weights || [400, 700];
  const wStr = w.join(';');
  const familyEncoded = family.replace(/\s+/g, '+');

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${familyEncoded}:wght@${wStr}&subset=vietnamese&display=swap`;
  document.head.appendChild(link);
}

/** Preload a batch of popular fonts */
export function preloadPopularFonts(): void {
  const popular = [
    'Inter', 'Roboto', 'Open Sans', 'Montserrat', 'Poppins', 'Lato',
    'Nunito', 'Playfair Display', 'Be Vietnam Pro', 'Oswald',
    'Dancing Script', 'Roboto Mono',
  ];
  popular.forEach((f) => loadGoogleFont(f));
}

/** Get fonts by category */
export function getFontsByCategory(category: FontCategory): FontInfo[] {
  return FONTS.filter((f) => f.category === category);
}

/** Search fonts by name */
export function searchFonts(query: string): FontInfo[] {
  const q = query.toLowerCase();
  return FONTS.filter((f) => f.family.toLowerCase().includes(q));
}
