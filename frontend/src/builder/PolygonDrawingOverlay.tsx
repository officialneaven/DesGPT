import { useBuilderStore } from './builderStore';

export default function PolygonDrawingOverlay() {
  const polygonPoints = useBuilderStore((s) => s.polygonPoints);
  const canvas = useBuilderStore((s) => s.canvas);

  if (polygonPoints.length === 0 || !canvas) return null;

  // Convert scene points to screen points
  const vpt = canvas.viewportTransform;
  const toScreen = (x: number, y: number) => {
    if (!vpt) return { sx: x, sy: y };
    return {
      sx: x * vpt[0] + vpt[4],
      sy: y * vpt[3] + vpt[5],
    };
  };

  const screenPoints = polygonPoints.map((p) => toScreen(p.x, p.y));

  // Build SVG path
  const pathD = screenPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.sx} ${p.sy}`).join(' ');

  return (
    <svg className="absolute inset-0 pointer-events-none z-10" style={{ width: '100%', height: '100%' }}>
      {/* Lines connecting vertices */}
      <path d={pathD} fill="none" stroke="#2dd4bf" strokeWidth={2} strokeDasharray="6 3" opacity={0.8} />

      {/* Vertex dots */}
      {screenPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.sx}
          cy={p.sy}
          r={i === 0 ? 6 : 4}
          fill={i === 0 ? '#2dd4bf' : '#6366f1'}
          stroke="#fff"
          strokeWidth={1.5}
          opacity={0.9}
        />
      ))}

      {/* Hint text */}
      {screenPoints.length > 0 && (
        <text
          x={screenPoints[screenPoints.length - 1].sx + 12}
          y={screenPoints[screenPoints.length - 1].sy - 8}
          fill="#94a3b8"
          fontSize={11}
          fontFamily="Inter, sans-serif"
        >
          {polygonPoints.length >= 3 ? 'Click first point to close' : `${3 - polygonPoints.length} more points needed`}
        </text>
      )}
    </svg>
  );
}
