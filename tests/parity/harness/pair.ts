import { expect, type TestInfo } from '@playwright/test';
import { expectSamePixels } from './images.ts';
import { expectParity } from './known-differences.ts';
import type { ExportChoice, InlayApp } from './inlay-app.ts';
import type { OpenOptions } from './test.ts';
import type { Role } from './targets.ts';

/** The reference and the candidate, open side by side in the same browser. */
export class AppPair {
  private constructor(
    readonly reference: InlayApp,
    readonly candidate: InlayApp,
    private readonly testInfo: TestInfo,
  ) {}

  static async open(
    openApp: (role: Role, options?: OpenOptions) => Promise<InlayApp>,
    testInfo: TestInfo,
    options?: OpenOptions,
  ) {
    return new AppPair(
      await openApp('reference', options),
      await openApp('candidate', options),
      testInfo,
    );
  }

  async both(step: (app: InlayApp) => Promise<unknown>) {
    await step(this.reference);
    await step(this.candidate);
  }

  async expectSameProject(label: string) {
    expectParity(
      'state',
      label,
      await this.candidate.project(),
      await this.reference.project(),
    );
  }

  async expectSameExport(label: string, choice?: ExportChoice) {
    const reference = await this.reference.exportImage(choice);
    const candidate = await this.candidate.exportImage(choice);
    if (choice?.format === 'JPG')
      expectParity('bytes', label, candidate.equals(reference), true);
    else await expectSamePixels(this.testInfo, label, reference, candidate);
  }

  /** Snapping is measured in screen pixels, so a drag means the same only on a canvas of the same size. */
  async expectSameCanvasSize() {
    expect(
      await this.candidate.canvasSizeCssPx(),
      'canvas size in CSS pixels',
    ).toEqual(await this.reference.canvasSizeCssPx());
  }
}
