import type { Canvas as FabricCanvas } from 'fabric';
import type { PaperSize } from './builder.types';
import { MM_TO_PX } from './builder.types';

interface ExportImage {
  filename: string;
  dataUrl: string;
}

interface ExportResult {
  html: string;
  images: ExportImage[];
}

export interface CanvasToHtmlOptions {
  /** When true, brochure images use img/{slot}.png paths instead of assets/ with base64 */
  useRelativePaths?: boolean;
  /** Map of canvas object id → image slot number (for brochure sessions) */
  imageSlots?: Record<string, number>;
}

function colorToString(fill: any): string {
  if (!fill) return 'transparent';
  if (typeof fill === 'string') return fill;
  return '#cccccc';
}

export function canvasToHtml(
  canvas: FabricCanvas,
  paperSize: PaperSize,
  options?: CanvasToHtmlOptions,
): ExportResult {
  const useRelative = options?.useRelativePaths ?? false;
  const imageSlots = options?.imageSlots ?? {};

  const objects = canvas.getObjects().filter((o: any) => !o.id?.startsWith('__'));
  const images: ExportImage[] = [];
  const elements: string[] = [];

  const docW = paperSize.widthMm;
  const docH = paperSize.heightMm;

  const paperObj = canvas.getObjects().find((o: any) => o.id === '__paper_bg');
  const offsetX = paperObj?.left || 0;
  const offsetY = paperObj?.top || 0;

  let imgCounter = 0;

  for (const obj of objects) {
    const left = ((obj.left || 0) - offsetX) / MM_TO_PX;
    const top = ((obj.top || 0) - offsetY) / MM_TO_PX;
    const type = (obj.type || '').toLowerCase();
    const angle = obj.angle ? `transform: rotate(${obj.angle}deg);` : '';
    const opacity = obj.opacity !== undefined && obj.opacity < 1 ? `opacity: ${obj.opacity};` : '';

    // Shadow
    let shadowCss = '';
    if (obj.shadow) {
      const s = obj.shadow as any;
      shadowCss = `box-shadow: ${s.offsetX || 0}px ${s.offsetY || 0}px ${s.blur || 0}px ${s.color || 'rgba(0,0,0,0.3)'};`;
    }

    // Blend mode
    let blendCss = '';
    if ((obj as any).globalCompositeOperation && (obj as any).globalCompositeOperation !== 'source-over') {
      blendCss = `mix-blend-mode: ${(obj as any).globalCompositeOperation};`;
    }

    if (type === 'rect') {
      const w = obj.getScaledWidth() / MM_TO_PX;
      const h = obj.getScaledHeight() / MM_TO_PX;
      const fill = colorToString(obj.fill);
      const stroke = obj.stroke ? `border: ${obj.strokeWidth || 1}px solid ${obj.stroke};` : '';
      const rx = (obj as any).rx || 0;
      const radius = rx > 0 ? `border-radius: ${(rx / MM_TO_PX).toFixed(2)}mm;` : '';
      const dashArray = (obj as any).strokeDashArray;
      const dash = dashArray ? `border-style: dashed;` : '';

      elements.push(
        `  <div style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm; background:${fill}; ${stroke} ${radius} ${opacity} ${angle} ${shadowCss} ${blendCss} ${dash}"></div>`
      );
    } else if (type === 'ellipse') {
      const w = obj.getScaledWidth() / MM_TO_PX;
      const h = obj.getScaledHeight() / MM_TO_PX;
      const fill = colorToString(obj.fill);
      const stroke = obj.stroke ? `border: ${obj.strokeWidth || 1}px solid ${obj.stroke};` : '';

      elements.push(
        `  <div style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm; background:${fill}; border-radius:50%; ${stroke} ${opacity} ${shadowCss} ${blendCss}"></div>`
      );
    } else if (type === 'line') {
      const line = obj as any;
      const x1 = ((line.x1 || 0) + (line.left || 0) - offsetX) / MM_TO_PX;
      const y1 = ((line.y1 || 0) + (line.top || 0) - offsetY) / MM_TO_PX;
      const x2 = ((line.x2 || 0) + (line.left || 0) - offsetX) / MM_TO_PX;
      const y2 = ((line.y2 || 0) + (line.top || 0) - offsetY) / MM_TO_PX;
      const stroke = line.stroke || '#000';
      const sw = line.strokeWidth || 1;
      const isArrow = line.isArrow;

      elements.push(
        `  <svg style="position:absolute; left:0; top:0; width:${docW}mm; height:${docH}mm; pointer-events:none; overflow:visible;">
    ${isArrow ? '<defs><marker id="arrowhead" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="' + stroke + '" /></marker></defs>' : ''}
    <line x1="${x1.toFixed(2)}mm" y1="${y1.toFixed(2)}mm" x2="${x2.toFixed(2)}mm" y2="${y2.toFixed(2)}mm" stroke="${stroke}" stroke-width="${sw}" ${isArrow ? 'marker-end="url(#arrowhead)"' : ''} ${opacity} />
  </svg>`
      );
    } else if (type.includes('text')) {
      const t = obj as any;
      const fontSize = (t.fontSize || 24) / MM_TO_PX;
      const fill = colorToString(t.fill);
      const fontFamily = t.fontFamily || 'sans-serif';
      const fontWeight = t.fontWeight || 'normal';
      const fontStyle = t.fontStyle || 'normal';
      const textAlign = t.textAlign || 'left';
      const lineHeight = t.lineHeight || 1.2;
      const charSpacing = t.charSpacing ? `letter-spacing: ${(t.charSpacing / 1000).toFixed(3)}em;` : '';
      const textDecoration = [];
      if (t.underline) textDecoration.push('underline');
      if (t.linethrough) textDecoration.push('line-through');
      if (t.overline) textDecoration.push('overline');
      const textDecorationCss = textDecoration.length ? `text-decoration: ${textDecoration.join(' ')};` : '';
      const text = t.text || '';

      elements.push(
        `  <p style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; margin:0; font-size:${fontSize.toFixed(2)}mm; color:${fill}; font-family:${fontFamily}; font-weight:${fontWeight}; font-style:${fontStyle}; text-align:${textAlign}; line-height:${lineHeight}; ${charSpacing} ${textDecorationCss} ${angle} ${shadowCss} ${blendCss}">${escapeHtml(text)}</p>`
      );
    } else if (type === 'image') {
      imgCounter++;
      const w = obj.getScaledWidth() / MM_TO_PX;
      const h = obj.getScaledHeight() / MM_TO_PX;
      const objId = (obj as any).id || '';
      const slot = imageSlots[objId] || (obj as any).imageSlot;

      // Brochure mode: use relative img/{slot}.png paths, skip base64 export
      if (useRelative && slot) {
        const src = `img/${slot}.png`;
        elements.push(
          `  <img src="${src}" alt="${(obj as any).name || 'image'}" style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm; object-fit:cover; ${angle} ${shadowCss}" />`
        );
      } else {
        const filename = `image_${imgCounter}.png`;
        try {
          const dataUrl = (obj as any).toDataURL({ format: 'png' });
          images.push({ filename, dataUrl });
        } catch { /* CORS fallback */ }

        elements.push(
          `  <img src="assets/${filename}" alt="${(obj as any).name || 'image'}" style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm; object-fit:cover; ${angle} ${shadowCss}" />`
        );
      }
    } else if (type === 'polygon') {
      const poly = obj as any;
      const points = poly.points || [];
      if (points.length < 3) continue;

      const w = obj.getScaledWidth() / MM_TO_PX;
      const h = obj.getScaledHeight() / MM_TO_PX;
      const fill = colorToString(obj.fill);
      const stroke = obj.stroke || 'none';
      const strokeWidth = obj.strokeWidth || 0;

      elements.push(
        `  <svg style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm;" viewBox="0 0 100 100" preserveAspectRatio="none">
    <polygon points="${points.map((p: { x: number; y: number }) => `${(((p.x - (poly.pathOffset?.x || 0)) / (poly.width || 1)) * 100).toFixed(1)},${(((p.y - (poly.pathOffset?.y || 0)) / (poly.height || 1)) * 100).toFixed(1)}`).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" />
  </svg>`
      );
    } else if (type === 'path') {
      const path = obj as any;
      const w = obj.getScaledWidth() / MM_TO_PX;
      const h = obj.getScaledHeight() / MM_TO_PX;
      const fill = colorToString(obj.fill);
      const stroke = path.stroke || 'none';
      const strokeWidth = path.strokeWidth || 0;
      const pathData = path.path?.map((cmd: any[]) => cmd.join(' ')).join(' ') || '';

      elements.push(
        `  <svg style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm;" viewBox="0 0 ${path.width || 100} ${path.height || 100}" preserveAspectRatio="none">
    <path d="${pathData}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" />
  </svg>`
      );
    } else if (type === 'group') {
      // Export group as image fallback
      imgCounter++;
      const w = obj.getScaledWidth() / MM_TO_PX;
      const h = obj.getScaledHeight() / MM_TO_PX;
      const filename = `group_${imgCounter}.png`;

      try {
        const dataUrl = (obj as any).toDataURL({ format: 'png' });
        images.push({ filename, dataUrl });
      } catch { /* fallback */ }

      elements.push(
        `  <img src="assets/${filename}" alt="${(obj as any).name || 'group'}" style="position:absolute; left:${left.toFixed(2)}mm; top:${top.toFixed(2)}mm; width:${w.toFixed(2)}mm; height:${h.toFixed(2)}mm; ${angle}" />`
      );
    }
  }

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Template Export</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: ${docW}mm ${docH}mm; margin: 0; }
    body { display: flex; justify-content: center; align-items: center; min-height: 100vh; background: #f5f5f5; }
    .page {
      position: relative;
      width: ${docW}mm;
      height: ${docH}mm;
      background: #ffffff;
      overflow: hidden;
      box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    }
    @media print {
      body { background: white; }
      .page { box-shadow: none; }
    }
  </style>
</head>
<body>
<section class="page">
${elements.join('\n')}
</section>
</body>
</html>`;

  return { html, images };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');
}
