import type { Layout } from '../domain/catalog.ts';

// The drawing is 20 units wide, and as high as the paper.
const VIEW_WIDTH = 20;

export function LayoutIcon(props: {
  layout: Layout;
  heightToWidthRatio: number;
  width: number;
  height: number;
}) {
  const viewHeight = VIEW_WIDTH * props.heightToWidthRatio;
  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${viewHeight}`}
      style={{ width: props.width, height: props.height }}
      aria-hidden="true"
    >
      {props.layout.cellRectsLayoutFraction.map((rect, cellIndex) => (
        <rect
          key={cellIndex}
          x={rect.x * VIEW_WIDTH + 0.7}
          y={rect.y * viewHeight + 0.7}
          width={rect.width * VIEW_WIDTH - 1.4}
          height={rect.height * viewHeight - 1.4}
          rx={0.8}
          fill="currentColor"
          opacity={0.55}
        />
      ))}
    </svg>
  );
}
