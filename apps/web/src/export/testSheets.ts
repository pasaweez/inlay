import type { Adjustments } from '../domain/types.ts';
import { adjustPixels } from '../drawing/adjustPixels.ts';
import { get2dContext } from '../drawing/drawSheet.ts';
import { encodeAndFreeCanvas, setJpegDpi } from './exportSheet.ts';

// Both test sheets are 4×6 in at 300 dpi.
const TEST_SHEET_WIDTH_CANVAS_PX = 1200;
const TEST_SHEET_HEIGHT_CANVAS_PX = 1800;
const CANVAS_PX_PER_MM = TEST_SHEET_WIDTH_CANVAS_PX / 101.6;

const INK = '#1b1b1e';
const INK_MUTED = '#55524d';
const sansFont = (weight: number, sizeCanvasPx: number) =>
  `${weight} ${sizeCanvasPx}px system-ui,-apple-system,'Segoe UI',sans-serif`;
const monoFont = (weight: number, sizeCanvasPx: number) =>
  `${weight} ${sizeCanvasPx}px 'IBM Plex Mono',ui-monospace,monospace`;

export async function createEdgeTestSheet(): Promise<Blob> {
  return createTestSheet((context) => {
    context.fillStyle = INK;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    drawEdgeBars(context);
    drawEdgeText(context);
    drawLengthCheck(context);
  });
}

async function createTestSheet(
  drawContent: (context: CanvasRenderingContext2D) => void,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = TEST_SHEET_WIDTH_CANVAS_PX;
  canvas.height = TEST_SHEET_HEIGHT_CANVAS_PX;
  const context = get2dContext(canvas);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  drawContent(context);
  return setJpegDpi(await encodeAndFreeCanvas(canvas, 'image/jpeg'), 300);
}

/** On each edge, 13 bars that start 0 to 6 mm from the edge. The first whole one shows the cut. */
function drawEdgeBars(context: CanvasRenderingContext2D) {
  const mmToCanvasPx = (mm: number) => Math.round(mm * CANVAS_PX_PER_MM);
  const innerEndCanvasPx = mmToCanvasPx(10);
  const barWidthCanvasPx = mmToCanvasPx(4);
  const pitchCanvasPx = mmToCanvasPx(5);
  const rightEdgeCanvasPx = TEST_SHEET_WIDTH_CANVAS_PX;
  const bottomEdgeCanvasPx = TEST_SHEET_HEIGHT_CANVAS_PX;
  for (let i = 0; i <= 12; i++) {
    const startCanvasPx = mmToCanvasPx(0.5 * i);
    const lengthCanvasPx = innerEndCanvasPx - startCanvasPx;
    const label = String(i / 2);
    const x = 223 + i * pitchCanvasPx;
    const y = 523 + i * pitchCanvasPx;
    context.fillRect(x, startCanvasPx, barWidthCanvasPx, lengthCanvasPx);
    context.fillRect(
      x,
      bottomEdgeCanvasPx - innerEndCanvasPx,
      barWidthCanvasPx,
      lengthCanvasPx,
    );
    context.fillRect(startCanvasPx, y, lengthCanvasPx, barWidthCanvasPx);
    context.fillRect(
      rightEdgeCanvasPx - innerEndCanvasPx,
      y,
      lengthCanvasPx,
      barWidthCanvasPx,
    );
    context.font = monoFont(600, 24);
    context.fillText(label, x + barWidthCanvasPx / 2, mmToCanvasPx(12.5));
    context.fillText(
      label,
      x + barWidthCanvasPx / 2,
      bottomEdgeCanvasPx - mmToCanvasPx(12.5),
    );
    context.fillText(label, mmToCanvasPx(13), y + barWidthCanvasPx / 2);
    context.fillText(
      label,
      rightEdgeCanvasPx - mmToCanvasPx(13),
      y + barWidthCanvasPx / 2,
    );
  }
}

const INSTRUCTIONS = [
  '1  Print this borderless on 4×6 paper,',
  '    the same way you print your photos.',
  '2  On each edge, find the first bar with',
  '    white between it and the paper edge.',
  '3  Enter those numbers in Inlay,',
  '    under Export, Edge allowance.',
];

function drawEdgeText(context: CanvasRenderingContext2D) {
  const centerXCanvasPx = TEST_SHEET_WIDTH_CANVAS_PX / 2;
  const sideNameInsetCanvasPx = Math.round(18 * CANVAS_PX_PER_MM);
  context.font = monoFont(600, 28);
  context.fillText('TOP', centerXCanvasPx, sideNameInsetCanvasPx);
  context.fillText(
    'BOTTOM',
    centerXCanvasPx,
    TEST_SHEET_HEIGHT_CANVAS_PX - sideNameInsetCanvasPx,
  );
  context.fillText('LEFT', 230, 900);
  context.fillText('RIGHT', TEST_SHEET_WIDTH_CANVAS_PX - 230, 900);
  context.font = sansFont(600, 56);
  context.fillText('Inlay edge test', centerXCanvasPx, 640);
  context.font = monoFont(400, 24);
  context.fillStyle = INK_MUTED;
  context.fillText('4×6 in · 1200 × 1800 px · 300 dpi', centerXCanvasPx, 710);
  context.fillStyle = INK;
  context.font = "30px system-ui,-apple-system,'Segoe UI',sans-serif";
  context.textAlign = 'left';
  INSTRUCTIONS.forEach((line, i) =>
    context.fillText(line, 300, 820 + i * 48, 600),
  );
}

/** A line of 80 mm, to measure on the print. */
function drawLengthCheck(context: CanvasRenderingContext2D) {
  const lengthCanvasPx = Math.round(80 * CANVAS_PX_PER_MM);
  const startXCanvasPx = Math.round(
    (TEST_SHEET_WIDTH_CANVAS_PX - lengthCanvasPx) / 2,
  );
  context.fillRect(startXCanvasPx, 1450, lengthCanvasPx, 6);
  for (let mm = 0; mm <= 80; mm += 5) {
    const x = startXCanvasPx + Math.round(mm * CANVAS_PX_PER_MM);
    const isShort = mm % 10 !== 0;
    context.fillRect(x - 1, isShort ? 1436 : 1426, 3, isShort ? 14 : 24);
  }
  context.textAlign = 'center';
  context.font = monoFont(400, 24);
  context.fillText('80 mm in the file', TEST_SHEET_WIDTH_CANVAS_PX / 2, 1490);
}

export async function createColorTestSheet(
  templateName: string,
  adjustments: Adjustments,
  date: Date,
): Promise<Blob> {
  return createTestSheet((context) => {
    drawColorHeading(context, date);
    drawBlockLabel(context, 'A  As is', 232);
    drawColorBlock(context, 100, 256, null);
    const title = `B  ${templateName}: ${formatLevels(adjustments)}`;
    drawBlockLabel(context, title, 946);
    drawColorBlock(context, 100, 970, adjustments);
    context.textAlign = 'center';
    context.font = monoFont(400, 18);
    context.fillStyle = INK_MUTED;
    context.fillText(
      'Grey steps 100% to 0% · 24 reference colors · photograph flat in daylight',
      TEST_SHEET_WIDTH_CANVAS_PX / 2,
      1640,
    );
  });
}

function drawColorHeading(context: CanvasRenderingContext2D, date: Date) {
  const centerXCanvasPx = TEST_SHEET_WIDTH_CANVAS_PX / 2;
  context.fillStyle = '#000';
  for (const [x, y] of [
    [100, 100],
    [1060, 100],
    [100, 1660],
    [1060, 1660],
  ])
    context.fillRect(x, y, 40, 40);
  context.fillStyle = INK;
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.font = sansFont(600, 44);
  context.fillText('Inlay color test', centerXCanvasPx, 130);
  context.font = monoFont(400, 20);
  context.fillStyle = INK_MUTED;
  const day = date.toISOString().slice(0, 10);
  context.fillText(`4×6 in · 300 dpi · ${day}`, centerXCanvasPx, 178);
}

function drawBlockLabel(
  context: CanvasRenderingContext2D,
  text: string,
  y: number,
) {
  context.textAlign = 'left';
  context.fillStyle = INK;
  context.font = monoFont(600, 22);
  context.fillText(text, 100, y);
}

function formatLevels(adjustments: Adjustments): string {
  const signed = (level: number) => (level > 0 ? '+' : '') + level;
  const { contrast, brightness, blackPoint, saturation, warmth, tint } =
    adjustments;
  return `C${signed(contrast)} B${signed(brightness)} K${signed(blackPoint)} S${signed(saturation)} W${signed(warmth)} T${signed(tint)}`;
}

// The 24 patches of the usual color checker chart, as sRGB.
const REFERENCE_COLORS = [
  [115, 82, 68],
  [194, 150, 130],
  [98, 122, 157],
  [87, 108, 67],
  [133, 128, 177],
  [103, 189, 170],
  [214, 126, 44],
  [80, 91, 166],
  [193, 90, 99],
  [94, 60, 108],
  [157, 188, 64],
  [224, 163, 46],
  [56, 61, 150],
  [70, 148, 73],
  [175, 54, 60],
  [231, 199, 31],
  [187, 86, 149],
  [8, 133, 161],
  [243, 243, 242],
  [200, 200, 200],
  [160, 160, 160],
  [122, 122, 121],
  [85, 85, 85],
  [52, 52, 52],
];

/** A grey ramp and the reference colors, drawn apart so that only they get the Adjustments. */
function drawColorBlock(
  page: CanvasRenderingContext2D,
  x: number,
  y: number,
  adjustments: Adjustments | null,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 650;
  const context = get2dContext(canvas);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 1000, 650);
  for (let i = 0; i <= 10; i++) {
    const grey = Math.round((255 * (10 - i)) / 10);
    context.fillStyle = `rgb(${grey},${grey},${grey})`;
    context.fillRect(Math.round((i * 1000) / 11), 0, Math.ceil(1000 / 11), 110);
  }
  REFERENCE_COLORS.forEach(([red, green, blue], i) => {
    context.fillStyle = `rgb(${red},${green},${blue})`;
    context.fillRect((i % 6) * 168, 138 + Math.floor(i / 6) * 128, 160, 120);
  });
  if (adjustments) adjustPixels(context, adjustments);
  page.drawImage(canvas, x, y);
}
