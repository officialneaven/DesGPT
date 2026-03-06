import { useBuilderStore } from './builderStore';
import { RULER_SIZE } from './Rulers';

export default function SmartGuides() {
  const guides = useBuilderStore((s) => s.activeGuides);
  const canvas = useBuilderStore((s) => s.canvas);

  if (!canvas || guides.length === 0) return null;

  const vpt = canvas.viewportTransform;
  if (!vpt) return null;

  const offsetX = vpt[4];
  const offsetY = vpt[5];
  const z = vpt[0];

  return (
    <div
      className="absolute pointer-events-none z-[15]"
      style={{ top: RULER_SIZE, left: RULER_SIZE, right: 0, bottom: 0 }}
    >
      <svg className="w-full h-full overflow-visible">
        {guides.map((guide, i) => {
          const color = guide.type === 'center' ? '#f43f5e'
            : guide.type === 'spacing' ? '#a855f7'
            : '#3b82f6';
          const dashArr = guide.type === 'center' ? '4,4'
            : guide.type === 'spacing' ? '3,3'
            : '2,2';
          if (guide.orientation === 'vertical') {
            const x = guide.position * z + offsetX;
            return (
              <line
                key={i}
                x1={x} y1={0} x2={x} y2="100%"
                stroke={color} strokeWidth={1}
                strokeDasharray={dashArr}
                opacity={0.7}
              />
            );
          } else {
            const y = guide.position * z + offsetY;
            return (
              <line
                key={i}
                x1={0} y1={y} x2="100%" y2={y}
                stroke={color} strokeWidth={1}
                strokeDasharray={dashArr}
                opacity={0.7}
              />
            );
          }
        })}
      </svg>
    </div>
  );
}
