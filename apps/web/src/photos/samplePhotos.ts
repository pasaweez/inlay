// The Samples are drawn in code, so the app ships no photo of anyone.
const SAMPLE_SIDE_PHOTO_PX = 1500;
const SAMPLE_SHORT_SIDE_PHOTO_PX = 1000;
const HILL_STEP_PHOTO_PX = 50;

// Sky top, sky bottom, far hill, near hill.
const PALETTES = [
  ['#f6c28b', '#e2725b', '#5b3a4f', '#2f2235'],
  ['#bfe3f0', '#7fb3d5', '#3d6e8f', '#1f3b4d'],
  ['#f3e7c4', '#a7c48a', '#5e8c5a', '#2f4a35'],
  ['#f8d5e0', '#c792b5', '#6b5b95', '#2e2a4f'],
];

export const SAMPLE_COUNT = PALETTES.length;

/** Every second Sample is wide, so the Layouts show how they crop. */
export function drawSample(sampleIndex: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIDE_PHOTO_PX;
  canvas.height =
    sampleIndex % 2 ? SAMPLE_SHORT_SIDE_PHOTO_PX : SAMPLE_SIDE_PHOTO_PX;
  const context = canvas.getContext('2d')!;
  const [skyTop, skyBottom, farHill, nearHill] = PALETTES[sampleIndex];
  const { width, height } = canvas;

  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyBottom);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.fillStyle = 'rgba(255,250,235,.85)';
  context.beginPath();
  context.arc(
    width * (0.3 + 0.15 * sampleIndex),
    height * 0.35,
    height * 0.12,
    0,
    7,
  );
  context.fill();

  drawHill(context, height * 0.62, farHill, 180, sampleIndex);
  drawHill(context, height * 0.78, nearHill, 270, sampleIndex);
  return canvas;
}

function drawHill(
  context: CanvasRenderingContext2D,
  middleYPhotoPx: number,
  color: string,
  waveWidthPhotoPx: number,
  phaseRad: number,
): void {
  const { width, height } = context.canvas;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, height);
  for (let x = 0; x <= width; x += HILL_STEP_PHOTO_PX)
    context.lineTo(
      x,
      middleYPhotoPx -
        Math.sin(x / waveWidthPhotoPx + phaseRad) * height * 0.06,
    );
  context.lineTo(width, height);
  context.fill();
}
