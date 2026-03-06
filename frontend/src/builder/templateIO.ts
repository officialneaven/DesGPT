/**
 * Template I/O — .art format (ZIP with custom extension)
 *
 * .art file structure:
 *   manifest.json     — metadata, paper size, page info
 *   canvas.json       — Fabric.js canvas state (re-editable)
 *   pages/            — additional pages (page_0.json, page_1.json, ...)
 *   assets/           — images (image_1.png, image_2.png, ...)
 *   preview.png       — thumbnail preview
 *   index.html        — standalone HTML export
 */
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import type { Canvas as FabricCanvas } from 'fabric';
import type { PaperSize, PageInfo } from './builder.types';

// ==================== MANIFEST ====================

interface ArtManifest {
  format: 'autodocument-art';
  version: 3;
  name: string;
  paperSize: PaperSize;
  pageCount: number;
  currentPageIndex: number;
  createdAt: string;
  updatedAt: string;
  tool: 'AutoDocument Builder v1';
}

// ==================== SAVE .art ====================

export async function saveArtFile(
  canvas: FabricCanvas,
  paperSize: PaperSize,
  pages: PageInfo[],
  currentPageIndex: number,
  name: string = 'Untitled',
): Promise<void> {
  const zip = new JSZip();

  // 1. Save current page state first
  const currentCanvasJson = canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']);

  // 2. Manifest
  const manifest: ArtManifest = {
    format: 'autodocument-art',
    version: 3,
    name,
    paperSize,
    pageCount: Math.max(pages.length, 1),
    currentPageIndex,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tool: 'AutoDocument Builder v1',
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  // 3. Main canvas JSON
  zip.file('canvas.json', JSON.stringify(currentCanvasJson, null, 2));

  // 4. Additional pages
  if (pages.length > 0) {
    const pagesFolder = zip.folder('pages')!;
    const updatedPages = [...pages];
    // Update current page with latest state
    if (updatedPages[currentPageIndex]) {
      updatedPages[currentPageIndex] = {
        ...updatedPages[currentPageIndex],
        json: JSON.stringify(currentCanvasJson),
      };
    }
    updatedPages.forEach((page, i) => {
      if (page.json) {
        pagesFolder.file(`page_${i}.json`, page.json);
      }
    });
    // Save page names/ids
    pagesFolder.file('index.json', JSON.stringify(
      updatedPages.map((p, i) => ({ id: p.id, name: p.name, file: `page_${i}.json` }))
    ));
  }

  // 5. Extract images from canvas objects as assets
  const assetsFolder = zip.folder('assets')!;
  const objects = canvas.getObjects();
  let imgIdx = 0;
  for (const obj of objects) {
    if (obj.type === 'image') {
      try {
        const dataUrl = (obj as any).toDataURL({ format: 'png' });
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          imgIdx++;
          assetsFolder.file(`image_${imgIdx}.png`, base64, { base64: true });
        }
      } catch {
        // CORS — skip
      }
    }
  }

  // 6. Preview thumbnail
  try {
    const dataUrl = canvas.toDataURL({
      format: 'png',
      multiplier: 0.3,
    });
    const base64 = dataUrl.split(',')[1];
    if (base64) {
      zip.file('preview.png', base64, { base64: true });
    }
  } catch {
    // Skip preview if it fails
  }

  // 7. HTML export
  const { canvasToHtml } = await import('./canvasToHtml');
  const { html, images } = canvasToHtml(canvas, paperSize);
  zip.file('index.html', html);
  // Also save HTML images
  for (const img of images) {
    const base64 = img.dataUrl.split(',')[1];
    if (base64) {
      assetsFolder.file(img.filename, base64, { base64: true });
    }
  }

  // 8. Generate and download
  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${name.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'template'}.art`;
  saveAs(blob, filename);
}

// ==================== LOAD .art ====================

export interface LoadedTemplate {
  manifest: ArtManifest;
  canvasJson: any;
  pages: Array<{ id: string; name: string; json: string }>;
  html?: string;
  previewUrl?: string;
}

export async function loadArtFile(file: File): Promise<LoadedTemplate> {
  const zip = await JSZip.loadAsync(file);

  // 1. Read manifest
  const manifestStr = await zip.file('manifest.json')?.async('string');
  if (!manifestStr) throw new Error('Invalid .art file: missing manifest.json');
  const manifest: ArtManifest = JSON.parse(manifestStr);

  // Validate format
  if (manifest.format !== 'autodocument-art') {
    throw new Error(`Unknown format: ${manifest.format}`);
  }

  // 2. Read canvas JSON
  const canvasStr = await zip.file('canvas.json')?.async('string');
  if (!canvasStr) throw new Error('Invalid .art file: missing canvas.json');
  const canvasJson = JSON.parse(canvasStr);

  // 3. Read pages
  const pages: Array<{ id: string; name: string; json: string }> = [];
  const pagesIndexStr = await zip.file('pages/index.json')?.async('string');
  if (pagesIndexStr) {
    const pagesIndex: Array<{ id: string; name: string; file: string }> = JSON.parse(pagesIndexStr);
    for (const pageInfo of pagesIndex) {
      const pageStr = await zip.file(`pages/${pageInfo.file}`)?.async('string');
      if (pageStr) {
        pages.push({ id: pageInfo.id, name: pageInfo.name, json: pageStr });
      }
    }
  }

  // 4. Read HTML
  const html = await zip.file('index.html')?.async('string');

  // 5. Read preview
  let previewUrl: string | undefined;
  const previewData = await zip.file('preview.png')?.async('base64');
  if (previewData) {
    previewUrl = `data:image/png;base64,${previewData}`;
  }

  return { manifest, canvasJson, pages, html, previewUrl };
}

export async function applyTemplateToCanvas(
  canvas: FabricCanvas,
  template: LoadedTemplate,
): Promise<void> {
  await canvas.loadFromJSON(template.canvasJson);
  canvas.getObjects().forEach((o) => o.setCoords());
  canvas.requestRenderAll();
}

// ==================== HTML → Canvas (Import HTML) ====================

interface ParsedElement {
  type: 'rect' | 'ellipse' | 'text' | 'image';
  left: number;
  top: number;
  width: number;
  height: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderRadius?: number;
  opacity?: number;
  angle?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  color?: string;
  textAlign?: string;
  imgSrc?: string;
}

function parseMmValue(val: string): number {
  const match = val.match(/([\d.]+)\s*mm/);
  return match ? parseFloat(match[1]) * 3.7795 : parseFloat(val) || 0;
}

function parseStyleProp(style: string, prop: string): string {
  const regex = new RegExp(`${prop}\\s*:\\s*([^;]+)`, 'i');
  const match = style.match(regex);
  return match ? match[1].trim() : '';
}

export function parseHtmlToElements(html: string): ParsedElement[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const elements: ParsedElement[] = [];

  const page = doc.querySelector('.page') || doc.querySelector('section') || doc.body;
  if (!page) return elements;

  for (let i = 0; i < page.children.length; i++) {
    const el = page.children[i] as HTMLElement;
    const style = el.getAttribute('style') || '';
    const tag = el.tagName.toLowerCase();

    const left = parseMmValue(parseStyleProp(style, 'left'));
    const top = parseMmValue(parseStyleProp(style, 'top'));
    const width = parseMmValue(parseStyleProp(style, 'width'));
    const height = parseMmValue(parseStyleProp(style, 'height'));
    const opacity = parseFloat(parseStyleProp(style, 'opacity')) || 1;
    const angleMatch = style.match(/rotate\(([\d.-]+)deg\)/);
    const angle = angleMatch ? parseFloat(angleMatch[1]) : 0;

    if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span'].includes(tag)) {
      elements.push({
        type: 'text', left, top, width, height, opacity, angle,
        text: el.textContent || '',
        fontSize: parseMmValue(parseStyleProp(style, 'font-size')) || 16,
        fontFamily: parseStyleProp(style, 'font-family') || 'sans-serif',
        fontWeight: parseStyleProp(style, 'font-weight') || 'normal',
        color: parseStyleProp(style, 'color') || '#000000',
        textAlign: parseStyleProp(style, 'text-align') || 'left',
      });
    } else if (tag === 'img') {
      elements.push({
        type: 'image', left, top, width, height, opacity, angle,
        imgSrc: (el as HTMLImageElement).src || el.getAttribute('src') || '',
      });
    } else if (tag === 'div') {
      const bg = parseStyleProp(style, 'background') || parseStyleProp(style, 'background-color');
      const borderRadius = parseStyleProp(style, 'border-radius');
      const isEllipse = borderRadius === '50%';
      const border = parseStyleProp(style, 'border');
      let strokeColor = '', strokeWidth = 0;
      const borderParts = border.match(/([\d.]+)px\s+\w+\s+(#\w+|rgba?\([^)]+\))/);
      if (borderParts) { strokeWidth = parseFloat(borderParts[1]); strokeColor = borderParts[2]; }
      const rxMatch = borderRadius?.match(/([\d.]+)/);

      elements.push({
        type: isEllipse ? 'ellipse' : 'rect',
        left, top, width: width || 100, height: height || 100,
        fill: bg || 'transparent', stroke: strokeColor, strokeWidth,
        borderRadius: isEllipse ? undefined : (rxMatch ? parseFloat(rxMatch[1]) : 0),
        opacity, angle,
      });
    }
  }
  return elements;
}

export async function importHtmlToCanvas(
  canvas: FabricCanvas,
  html: string,
  offsetX: number = 0,
  offsetY: number = 0,
): Promise<void> {
  const elements = parseHtmlToElements(html);
  const { Rect, Ellipse, Textbox, FabricImage } = await import('fabric');

  for (const el of elements) {
    const base = { left: el.left + offsetX, top: el.top + offsetY, opacity: el.opacity, angle: el.angle };

    if (el.type === 'rect') {
      const rect = new Rect({ ...base, width: el.width, height: el.height, fill: el.fill, stroke: el.stroke, strokeWidth: el.strokeWidth, rx: el.borderRadius || 0, ry: el.borderRadius || 0 });
      (rect as any).id = crypto.randomUUID();
      (rect as any).name = 'Imported Rect';
      canvas.add(rect);
    } else if (el.type === 'ellipse') {
      const ellipse = new Ellipse({ ...base, rx: (el.width || 100) / 2, ry: (el.height || 100) / 2, fill: el.fill, stroke: el.stroke, strokeWidth: el.strokeWidth });
      (ellipse as any).id = crypto.randomUUID();
      (ellipse as any).name = 'Imported Ellipse';
      canvas.add(ellipse);
    } else if (el.type === 'text') {
      const text = new Textbox(el.text || 'Text', { ...base, width: el.width || 200, fontSize: el.fontSize, fontFamily: el.fontFamily, fontWeight: el.fontWeight as any, fill: el.color, textAlign: el.textAlign as any });
      (text as any).id = crypto.randomUUID();
      (text as any).name = 'Imported Text';
      canvas.add(text);
    } else if (el.type === 'image' && el.imgSrc) {
      try {
        const img = await FabricImage.fromURL(el.imgSrc);
        img.set({ ...base, scaleX: el.width / (img.width || 1), scaleY: el.height / (img.height || 1) });
        (img as any).id = crypto.randomUUID();
        (img as any).name = 'Imported Image';
        img.setCoords();
        canvas.add(img);
      } catch { /* skip */ }
    }
  }
  canvas.requestRenderAll();
}

// ==================== Import Brochure into Canvas ====================

export interface BrochureImportOptions {
  brochureId: string;
  html: string;
  paperSize: PaperSize;
  images: string[]; // filenames in img/ folder, e.g. ["1.png", "2.png"]
}

/**
 * Import a generated brochure into the Fabric.js canvas.
 *
 * Strategy: Load each image from the brochure's img/ folder as a separate
 * Fabric.Image object on the canvas. Images are positioned in a grid layout
 * and are individually selectable for AI editing.
 *
 * The brochure HTML itself is loaded as a background reference via screenshot
 * (if available) or skipped.
 */
export async function importBrochureToCanvas(
  canvas: FabricCanvas,
  options: BrochureImportOptions,
): Promise<void> {
  const { FabricImage, Rect, Textbox } = await import('fabric');
  const { getBrochureAssetUrl, getBrochureScreenshotUrl } = await import('../api/brochure');

  const { brochureId, html, paperSize, images } = options;
  const MM_TO_PX = 3.7795;

  // Find paper background for positioning
  const paperBg = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
  const offsetX = paperBg ? (paperBg as any).left || 0 : 50;
  const offsetY = paperBg ? (paperBg as any).top || 0 : 50;
  const paperW = paperSize.widthMm * MM_TO_PX;
  const paperH = paperSize.heightMm * MM_TO_PX;

  // Count pages in HTML
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const pageSections = doc.querySelectorAll('section.page');
  const pageCount = Math.max(pageSections.length, 1);

  // Try to load page 1 screenshot as background layer
  try {
    const screenshotUrl = getBrochureScreenshotUrl(brochureId, 1);
    const bgImg = await FabricImage.fromURL(screenshotUrl, { crossOrigin: 'anonymous' });
    if (bgImg.width && bgImg.height) {
      const scaleX = paperW / bgImg.width;
      const scaleY = paperH / bgImg.height;
      bgImg.set({
        left: offsetX,
        top: offsetY,
        scaleX,
        scaleY,
        selectable: false,
        evented: false,
      });
      (bgImg as any).id = '__brochure_bg_p1';
      (bgImg as any).name = 'Page 1 Background';
      canvas.add(bgImg);
      // Move behind everything except paper bg
      bgImg.moveTo(1);
    }
  } catch {
    // Screenshot not available — skip background
  }

  // Load each image from img/ as a separate selectable object
  if (images.length > 0) {
    const cols = Math.min(images.length, 4);
    const imgSize = Math.min(paperW / cols - 10, paperH / 3);

    for (let i = 0; i < images.length; i++) {
      const filename = images[i];
      const slot = parseInt(filename.split('.')[0], 10) || (i + 1);
      const imgUrl = getBrochureAssetUrl(brochureId, `img/${filename}`);

      try {
        const img = await FabricImage.fromURL(imgUrl, { crossOrigin: 'anonymous' });
        if (!img.width || !img.height) continue;

        const col = i % cols;
        const row = Math.floor(i / cols);
        const scale = imgSize / Math.max(img.width, img.height);

        img.set({
          left: offsetX + col * (imgSize + 10) + 5,
          top: offsetY + row * (imgSize + 10) + 5,
          scaleX: scale,
          scaleY: scale,
        });

        const objId = crypto.randomUUID();
        (img as any).id = objId;
        (img as any).name = `Image ${slot}`;
        (img as any).imageSlot = slot;
        (img as any).brochureId = brochureId;
        img.setCoords();
        canvas.add(img);

        // Track in store
        const { useBuilderStore } = await import('./builderStore');
        useBuilderStore.getState().setImageSlot(objId, slot);
      } catch {
        // Skip failed images
      }
    }
  }

  canvas.requestRenderAll();
}

// ==================== Send to Brochure System ====================

export async function sendTemplateToBrochure(
  canvas: FabricCanvas,
  paperSize: PaperSize,
  apiBaseUrl: string = '/api',
): Promise<{ session_id: string; template_id: string }> {
  const { canvasToHtml } = await import('./canvasToHtml');
  const { html, images } = canvasToHtml(canvas, paperSize);
  const canvasJson = JSON.stringify(canvas.toObject(['id', 'name', 'selectable', 'evented', 'isArrow', 'isFrame']));

  const formData = new FormData();
  formData.append('html', html);
  formData.append('canvas_json', canvasJson);
  formData.append('paper_width_mm', String(paperSize.widthMm));
  formData.append('paper_height_mm', String(paperSize.heightMm));
  formData.append('paper_label', paperSize.label);

  for (const img of images) {
    const base64 = img.dataUrl.split(',')[1];
    if (base64) {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      formData.append('images', new Blob([bytes], { type: 'image/png' }), img.filename);
    }
  }

  const res = await fetch(`${apiBaseUrl}/builder/save-template`, { method: 'POST', body: formData });
  if (!res.ok) throw new Error(`Failed: ${res.statusText}`);
  return res.json();
}
