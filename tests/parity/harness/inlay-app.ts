import { expect, type Locator, type Page } from '@playwright/test';
import type { TestHook } from './app-adapter.ts';
import type { PhotoFile } from './photos.ts';
import type { Target } from './targets.ts';

export type TabName = 'Layout' | 'Frame' | 'Adjust' | 'Photos';
export type ImageFormat = 'JPG' | 'PNG';

export interface ExportChoice {
  format?: ImageFormat;
  doubleSize?: boolean;
}

// The app saves an edit a short moment after the last key, press, or wheel step.
const EDIT_SETTLE_MS = 450;
const QUIET_PAGE_MS = 100;

/** One open page of one app, driven the way a person drives it: by roles and names. */
export class InlayApp {
  constructor(
    readonly page: Page,
    readonly target: Target,
  ) {}

  async load() {
    await this.page.goto(this.target.url);
    await this.waitUntilReady();
  }

  async reload() {
    await this.page.reload();
    await this.waitUntilReady();
  }

  private async waitUntilReady() {
    await expect
      .poll(() => this.read('isReady'), { message: 'the app starts' })
      .toBe(true);
    await this.page.evaluate(() => document.fonts.ready.then(() => true));
    await this.waitUntilIdle();
    // Without the web fonts both apps would fall back to system fonts and still match each other.
    const fontFamilies = await this.page.evaluate(() =>
      [...document.fonts]
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family.replaceAll('"', '')),
    );
    expect(fontFamilies, 'web fonts are loaded').toEqual(
      expect.arrayContaining(['Geist Sans', 'IBM Plex Mono']),
    );
  }

  read<Method extends keyof TestHook>(method: Method) {
    return this.target.adapter.call(this.page, method);
  }

  project() {
    return this.read('readProject');
  }

  async cells() {
    const project = await this.project();
    return project.sheets[project.currentSheetIndex].cells;
  }

  async cell(index: number) {
    return (await this.cells())[index];
  }

  async waitUntilIdle() {
    await expect
      .poll(() => this.read('isBusy'), {
        message: 'photos finish loading',
        // A loaded machine needs more than the usual 10 s for 16 photos.
        timeout: 60_000,
      })
      .toBe(false);
  }

  async waitUntilSaved() {
    await expect
      .poll(() => this.read('hasUnsavedChanges'), {
        message: 'the project is saved',
      })
      .toBe(false);
  }

  /**
   * A toast or a progress chip is on the screen. Both have the role status. CSS finds them, so one that
   * is hidden from screen readers still counts.
   */
  isShowingMessage() {
    return this.page.evaluate(() =>
      [...document.querySelectorAll('[role=status]')].some(
        (element) =>
          element.textContent.trim() !== '' &&
          (element.getAnimations().length > 0 ||
            element.checkVisibility({
              opacityProperty: true,
              visibilityProperty: true,
            })),
      ),
    );
  }

  async waitForNoMessage() {
    await expect
      .poll(() => this.isShowingMessage(), {
        message: 'messages disappear',
        timeout: 15_000,
      })
      .toBe(false);
  }

  /**
   * Waits until the page stops changing. The old app redraws its sheet strip a moment after a change and
   * swaps every icon, and Firefox and WebKit drop a click that lands on the swap.
   */
  async waitForQuietPage() {
    await this.page.evaluate(
      (quietMs) =>
        new Promise<void>((resolve) => {
          const finish = () => {
            observer.disconnect();
            resolve();
          };
          let timer = setTimeout(finish, quietMs);
          const observer = new MutationObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(finish, quietMs);
          });
          observer.observe(document.body, { subtree: true, childList: true });
        }),
      QUIET_PAGE_MS,
    );
  }

  /** For buttons that change which sheets there are, or which one is shown. */
  async clickSheetButton(name: string, scope: Page | Locator = this.page) {
    await this.waitForQuietPage();
    await this.button(name, scope).click();
    await this.waitForQuietPage();
  }

  async settleEdit() {
    await this.page.waitForTimeout(EDIT_SETTLE_MS);
  }

  button(name: string | RegExp, scope: Page | Locator = this.page) {
    return scope.getByRole(
      'button',
      typeof name === 'string' ? { name, exact: true } : { name },
    );
  }

  dialog(name: string) {
    return this.page.getByRole('dialog', { name, exact: true });
  }

  toast() {
    return this.page.getByRole('status').last();
  }

  async openTab(name: TabName) {
    await this.page.getByRole('tab', { name, exact: true }).click();
  }

  async chooseMenuItem(item: string, opener: Locator = this.button('More')) {
    await this.waitForQuietPage();
    await opener.click();
    await this.page.getByRole('menuitem', { name: item, exact: true }).click();
    await this.waitForQuietPage();
  }

  addPhotosKey() {
    // The empty sheet has a file input with the same name. The key is the real button.
    return this.button('Add photos').and(this.page.locator('button'));
  }

  async chooseFiles(opener: Locator, files: PhotoFile[]) {
    await this.waitForQuietPage();
    const [chooser] = await Promise.all([
      this.page.waitForEvent('filechooser'),
      opener.click(),
    ]);
    await chooser.setFiles(files);
  }

  async addPhotos(files: PhotoFile[]) {
    await this.openTab('Photos');
    await this.chooseFiles(this.addPhotosKey(), files);
    await this.waitUntilIdle();
    await this.waitForQuietPage();
    await this.openTab('Layout');
    await this.waitForQuietPage();
  }

  async chooseLayout(name: string) {
    await this.openTab('Layout');
    await this.button(name).click();
  }

  async choosePaper(sizeName: string, orientation?: 'Portrait' | 'Landscape') {
    await this.openTab('Layout');
    await this.button(new RegExp(`, ${sizeName}$`)).click();
    if (orientation) await this.button(orientation).click();
  }

  async chooseTool(name: string) {
    await this.button(name).click();
  }

  /** The name of this key also says which fit is on. */
  async chooseFitTool() {
    await this.button(/^Fit, /).click();
  }

  slider() {
    return this.page.getByRole('slider');
  }

  /**
   * The presses are one run: none waits for the one before. A pause of 400 ms saves the edit, so a slow
   * test machine would split the run into two undo steps. In the old app's Adjust tools that save also
   * replaces the ruler, and the rest of the presses would be lost.
   */
  async pressOnSlider(key: string, times: number) {
    const { keyboard } = this.page;
    const isShifted = key.startsWith('Shift+');
    const plainKey = key.replace('Shift+', '');
    await this.slider().focus();
    if (isShifted) await keyboard.down('Shift');
    await Promise.all(
      Array.from({ length: times }, () => [
        keyboard.down(plainKey),
        keyboard.up(plainKey),
      ]).flat(),
    );
    if (isShifted) await keyboard.up('Shift');
    await this.settleEdit();
  }

  async cellBox(index: number) {
    const box = (await this.read('readCellRectsCssPx'))[index];
    if (!box) throw new Error(`There is no cell ${index}`);
    return box;
  }

  async cellCenter(index: number) {
    const box = await this.cellBox(index);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async clickCell(index: number) {
    const center = await this.cellCenter(index);
    await this.page.mouse.click(center.x, center.y);
  }

  async finishCellEditing() {
    await this.button('Done').click();
  }

  /** Drags from the middle of a cell. The distance is in CSS pixels, because snapping depends on it. */
  async dragCell(
    index: number,
    moveXCssPx: number,
    moveYCssPx: number,
    { release = true } = {},
  ) {
    const start = await this.cellCenter(index);
    await this.page.mouse.move(start.x, start.y);
    await this.page.mouse.down();
    await this.page.mouse.move(start.x + moveXCssPx, start.y + moveYCssPx, {
      steps: 8,
    });
    if (release) await this.page.mouse.up();
  }

  canvas() {
    return this.page.getByLabel('Sheet canvas');
  }

  canvasSizeCssPx() {
    return this.canvas().evaluate((canvas) => {
      const { width, height } = canvas.getBoundingClientRect();
      return { width, height };
    });
  }

  previewPixels() {
    return this.canvas().evaluate((canvas) =>
      (canvas as HTMLCanvasElement).toDataURL(),
    );
  }

  async openExport() {
    await this.waitForQuietPage();
    await this.button('Export').click();
    return this.dialog('Export');
  }

  async chooseExportOptions({ format, doubleSize }: ExportChoice) {
    const dialog = this.dialog('Export');
    if (format) await this.button(format, dialog).click();
    if (doubleSize !== undefined)
      await dialog
        .getByRole('combobox')
        .selectOption({ index: doubleSize ? 1 : 0 });
  }

  viewerImage() {
    return this.page.getByAltText('Exported collage');
  }

  /** Runs `opener`, which must show an image in the viewer, returns its bytes, and closes the viewer. */
  async imageFromViewer(opener: () => Promise<unknown>) {
    const image = this.viewerImage();
    // A closed dialog can be gone from the page, so there may be no image yet.
    const address = () =>
      image.evaluateAll(
        (images) => images[0]?.getAttribute('src') ?? undefined,
      );
    const before = await address();
    await opener();
    await expect
      .poll(
        async () => {
          const now = await address();
          return now !== before && now?.startsWith('blob:');
        },
        { message: 'the viewer shows a new image', timeout: 60_000 },
      )
      .toBe(true);
    // Base64 text crosses to the test far faster than an array of numbers.
    const base64 = await image.evaluate(async (element) => {
      const blob = await (
        await fetch((element as HTMLImageElement).src)
      ).blob();
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });
    });
    await this.button('Close', this.dialog('Exported image')).click();
    return Buffer.from(base64, 'base64');
  }

  async exportImage({ format = 'PNG', doubleSize = false }: ExportChoice = {}) {
    const dialog = await this.openExport();
    await this.chooseExportOptions({ format, doubleSize });
    const bytes = await this.imageFromViewer(() =>
      this.button('Open image', dialog).click(),
    );
    await this.closeDialog('Export');
    return bytes;
  }

  async closeDialog(name: string) {
    await this.button('Close', this.dialog(name)).click();
    await expect(this.dialog(name)).toBeHidden();
  }

  async setBorderless(on: boolean) {
    const dialog = await this.openExport();
    const toggle = dialog.getByRole('switch');
    if ((await toggle.getAttribute('aria-checked')) !== String(on))
      await toggle.click();
    await this.closeDialog('Export');
  }

  captureSavedFile(action: () => Promise<void>) {
    return this.target.adapter.captureSavedFile(this.page, action);
  }
}
