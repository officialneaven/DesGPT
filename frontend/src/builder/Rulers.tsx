import { useEffect, useRef, useCallback } from 'react';
import { useBuilderStore } from './builderStore';

const RULER_SIZE = 24; // px height/width of ruler bar
const TICK_COLOR = '#475569';
const LABEL_COLOR = '#94a3b8';
const RULER_BG = '#0d0d14';
const MAJOR_TICK = 100; // px between major ticks (with label)
const MINOR_TICK = 10;  // px between minor ticks

function drawRuler(
  ctx: CanvasRenderingContext2D,
  length: number,
  zoom: number,
  offset: number,
  horizontal: boolean,
) {
  ctx.clearRect(0, 0, horizontal ? length : RULER_SIZE, horizontal ? RULER_SIZE : length);
  ctx.fillStyle = RULER_BG;
  ctx.fillRect(0, 0, horizontal ? length : RULER_SIZE, horizontal ? RULER_SIZE : length);

  // Bottom/right border line
  ctx.strokeStyle = 'rgba(51,65,85,0.4)';
  ctx.lineWidth = 1;
  if (horizontal) {
    ctx.beginPath();
    ctx.moveTo(0, RULER_SIZE - 0.5);
    ctx.lineTo(length, RULER_SIZE - 0.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(RULER_SIZE - 0.5, 0);
    ctx.lineTo(RULER_SIZE - 0.5, length);
    ctx.stroke();
  }

  // Calculate tick step based on zoom
  let step = MAJOR_TICK;
  if (zoom < 0.2) step = 500;
  else if (zoom < 0.5) step = 200;
  else if (zoom > 2) step = 50;
  else if (zoom > 4) step = 20;

  const minorStep = step / 10;

  // Find start position in scene coords
  const sceneStart = -offset / zoom;
  const sceneEnd = (length - offset) / zoom;

  // Draw minor ticks
  ctx.strokeStyle = 'rgba(71,85,105,0.3)';
  ctx.lineWidth = 1;
  const minorStart = Math.floor(sceneStart / minorStep) * minorStep;
  for (let s = minorStart; s <= sceneEnd; s += minorStep) {
    const screenPos = s * zoom + offset;
    if (screenPos < 0 || screenPos > length) continue;

    const isMajor = Math.abs(s % step) < 0.01;
    if (isMajor) continue; // draw major separately

    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(screenPos, RULER_SIZE - 4);
      ctx.lineTo(screenPos, RULER_SIZE);
    } else {
      ctx.moveTo(RULER_SIZE - 4, screenPos);
      ctx.lineTo(RULER_SIZE, screenPos);
    }
    ctx.stroke();
  }

  // Draw major ticks + labels
  ctx.strokeStyle = TICK_COLOR;
  ctx.fillStyle = LABEL_COLOR;
  ctx.font = '9px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'top';

  const majorStart = Math.floor(sceneStart / step) * step;
  for (let s = majorStart; s <= sceneEnd; s += step) {
    const screenPos = s * zoom + offset;
    if (screenPos < 0 || screenPos > length) continue;

    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(screenPos, RULER_SIZE - 8);
      ctx.lineTo(screenPos, RULER_SIZE);
      ctx.stroke();
      ctx.fillText(`${Math.round(s)}`, screenPos + 2, 3);
    } else {
      ctx.moveTo(RULER_SIZE - 8, screenPos);
      ctx.lineTo(RULER_SIZE, screenPos);
      ctx.stroke();
      ctx.save();
      ctx.translate(3, screenPos + 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${Math.round(s)}`, 0, 0);
      ctx.restore();
    }
  }
}

export default function Rulers() {
  const hRulerRef = useRef<HTMLCanvasElement>(null);
  const vRulerRef = useRef<HTMLCanvasElement>(null);
  const canvas = useBuilderStore((s) => s.canvas);
  const zoom = useBuilderStore((s) => s.zoom);

  const draw = useCallback(() => {
    if (!canvas) return;
    const vpt = canvas.viewportTransform;
    if (!vpt) return;
    const offsetX = vpt[4];
    const offsetY = vpt[5];
    const z = vpt[0]; // zoom factor

    const hEl = hRulerRef.current;
    const vEl = vRulerRef.current;

    if (hEl) {
      const ctx = hEl.getContext('2d');
      if (ctx) {
        hEl.width = hEl.parentElement?.clientWidth || 800;
        hEl.height = RULER_SIZE;
        drawRuler(ctx, hEl.width, z, offsetX, true);
      }
    }
    if (vEl) {
      const ctx = vEl.getContext('2d');
      if (ctx) {
        vEl.width = RULER_SIZE;
        vEl.height = vEl.parentElement?.clientHeight || 600;
        drawRuler(ctx, vEl.height, z, offsetY, false);
      }
    }
  }, [canvas]);

  // Redraw on zoom/pan
  useEffect(() => {
    draw();
  }, [draw, zoom]);

  // Redraw on canvas events
  useEffect(() => {
    if (!canvas) return;

    const handler = () => draw();
    canvas.on('after:render', handler);

    // Initial draw
    draw();

    return () => {
      canvas.off('after:render', handler);
    };
  }, [canvas, draw]);

  // Resize
  useEffect(() => {
    const ro = new ResizeObserver(() => draw());
    if (hRulerRef.current?.parentElement) ro.observe(hRulerRef.current.parentElement);
    if (vRulerRef.current?.parentElement) ro.observe(vRulerRef.current.parentElement);
    return () => ro.disconnect();
  }, [draw]);

  return (
    <>
      {/* Corner square */}
      <div
        className="absolute top-0 left-0 z-30"
        style={{ width: RULER_SIZE, height: RULER_SIZE, backgroundColor: RULER_BG, borderRight: '1px solid rgba(51,65,85,0.4)', borderBottom: '1px solid rgba(51,65,85,0.4)' }}
      />
      {/* Horizontal ruler */}
      <div className="absolute top-0 z-20" style={{ left: RULER_SIZE, right: 0, height: RULER_SIZE }}>
        <canvas ref={hRulerRef} style={{ width: '100%', height: RULER_SIZE, display: 'block' }} />
      </div>
      {/* Vertical ruler */}
      <div className="absolute left-0 z-20" style={{ top: RULER_SIZE, bottom: 0, width: RULER_SIZE }}>
        <canvas ref={vRulerRef} style={{ width: RULER_SIZE, height: '100%', display: 'block' }} />
      </div>
    </>
  );
}

export { RULER_SIZE };
