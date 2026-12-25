import { describe, expect, it } from 'vitest';
import { PAPER_SIZES } from '../domain/catalog.ts';
import { getPaperWidthMm, sheetPercentToMm } from '../domain/paper.ts';
import type { RulerProps } from './Ruler.tsx';
import { getNudgedValue, getSteppedValue } from './rulerMath.ts';
import { getFrameRulerStepPercent, mmTypedInput } from './toolDefinitions.ts';

const papers = PAPER_SIZES.flatMap(({ id }) =>
  [false, true].map((isLandscape) => ({ paperSizeId: id, isLandscape })),
);

describe('the plus and minus buttons of a frame ruler', () => {
  it.each(papers)(
    'move 0.5 mm on $paperSizeId, landscape $isLandscape',
    (paper) => {
      const paperWidthMm = getPaperWidthMm(paper);
      const typedInput = mmTypedInput(paperWidthMm);
      const props = {
        minValue: 0,
        maxValue: 15,
        stepValue: getFrameRulerStepPercent(paperWidthMm),
        detentValue: null,
        typedInput,
      } as RulerProps;
      const press = (value: number, direction: -1 | 1) =>
        getSteppedValue(
          getNudgedValue(value, direction, typedInput),
          props,
          true,
        );
      const lastCount = Math.floor((15 * paperWidthMm) / 100 / 0.5);

      let value = 0;
      for (let count = 1; count <= lastCount; count++) {
        value = press(value, 1);
        expect(sheetPercentToMm(value, paperWidthMm)).toBeCloseTo(count / 2, 4);
      }
      for (let count = lastCount - 1; count >= 0; count--) {
        value = press(value, -1);
        expect(sheetPercentToMm(value, paperWidthMm)).toBeCloseTo(count / 2, 4);
      }
    },
  );
});
