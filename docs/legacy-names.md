# Old names and new names

A table from each name in the old `index.html` (v5.9) to its new name. The words are defined in [CONTEXT.md](CONTEXT.md), the modules in [ARCHITECTURE.md](ARCHITECTURE.md).

**Saved** means that the old name is in browser storage or in a Template file. It cannot change there. Only `storage/legacyFormat.ts` reads and writes it. No other new file uses an old name.

**When to delete this file:** after the switch, in the pull request that removes the old app. First move the tables under "Saved data" to a comment or a short document next to `storage/legacyFormat.ts`. They stay true as long as old data exists.

## Saved data

### Where it is stored

| Place | Key | Content | Read and written by |
|---|---|---|---|
| IndexedDB `collage`, version 1, store `kv` | `project` | `{version: 4, sheets, cur, style, adj}` | `projectStorage`, with `legacyFormat` |
| IndexedDB `collage`, version 1, store `img` | the Photo id | `{w, h, buf, type, thumb, name}`, or `blob` in place of `buf` in very old data | `projectStorage`, with `legacyFormat` |
| `localStorage` | `collage.templates.v1` (`TK`) | list of the user's Templates | `settings`, with `legacyFormat` |
| `localStorage` | `collage.tplover.v1` (`OK`) | edited Built-in Templates, by id | `settings`, with `legacyFormat` |
| `localStorage` | `collage.printfit.v1` (`FITKEY`) | `{v: 1, t, r, b, l, measured, at}` in millimetres | `settings`, with `legacyFormat` |
| `localStorage` | `collage.fold` | `'1'` when the Toolbar is collapsed | `settings` |
| `localStorage` | `collage.coach` | `'1'` when the drag hint was shown | `settings` |
| `localStorage` | `collage.guide` | from an old safe-area line. Read, never used, never written | not ported |
| File `inlay-templates.json` | - | list of the user's Templates | `templateLibrary`, with `legacyFormat` |

### Fields

| Old field | New name | Unit | Meaning |
|---|---|---|---|
| `sheets` | `sheets` | - | All Sheets |
| `cur` | `currentSheetIndex` | index from 0 | The Sheet on the Stage |
| `style` | `sheetStyle` | - | Look of all Sheets |
| `adj` | `adjustments` | level −100 to 100 | Color settings |
| `adj.black` | `adjustments.blackPoint` | level | Black point. The other five names stay |
| `version` | no field in the app | - | 4 when written. The old code never reads it |
| `id` | `id` | - | Id of a Sheet or Template |
| `layoutId` | `layoutId` | - | The saved Layout ids stay: they are short, but not misleading |
| `cells` (Sheet) | `cells` | - | Cells in Layout order |
| `cells` (Template) | `photoTransforms` | - | Transforms without Photos. With an empty list each Cell gets the Fit Mode of the Template, and a Cell whose Fit Mode changes goes back to Zoom 1 and Offset 0 |
| `img` | `photoId` | - | Photo in the Cell, or null |
| `ox`, `oy` | `offsetXCellFraction`, `offsetYCellFraction` | cell fraction | Offset from the Cell center |
| `s` | `zoomRatio` | ratio, 1 to 6 | Zoom |
| `rot` | `rotationDeg` | degree: 0, 90, 180, 270 | Clockwise turn |
| `fx`, `fy` | `isFlippedHorizontally`, `isFlippedVertically` | - | Flips |
| `fit` (Cell) | `fitMode` | - | `'fill'` or `'fit'`. A missing value means `'fill'` |
| `fit` (style) | `defaultFitMode` | - | Fit Mode for new Cells |
| `m.t`, `m.r`, `m.b`, `m.l` | `marginPercent.top`, `.right`, `.bottom`, `.left` | sheet percent, 0 to 15 | Margin |
| `gap` | `spacingPercent` | sheet percent, 0 to 6 | Spacing |
| `radius` | `cornerRadiusPercent` | sheet percent, 0 to 8 | Corner Radius |
| `bg` | `backgroundColor` | - | CSS color. Not checked on import: a known security bug |
| `size` | `paperSizeId` | - | See the next table |
| `land` | `isLandscape` | - | Paper on its side |
| `bl` | `isBorderlessPrint` | - | Borderless Print |
| `pad` | none | sheet percent | One Margin for all sides, from the first version. The reader copies it to four sides |
| `mMode` | none | - | Dropped by the reader |
| `name` | `name` (Template), `fileName` (Photo) | - | |
| `builtin` | `isBuiltIn` | - | |
| `edited` | `isEdited` | - | Saved by accident in some records. The reader ignores it |
| `updatedAt` | `updatedAt` | ISO 8601 text | Written into Templates, never shown |
| `w`, `h` (Photo) | `sizePhotoPx.width`, `.height` | photo pixel | Size after shrinking |
| `buf` with `type`, or `blob` | `file` | - | The JPEG file |
| `thumb` | `thumbnailUrl` | - | Data address of the thumbnail |
| `t`, `r`, `b`, `l` (Edge Allowance) | `sidesMm.top`, `.right`, `.bottom`, `.left` | millimetre, 0 to 6 | Edge Allowance |
| `measured` | `isMeasured` | - | False for the standard values |
| `v`, `at` | none | - | Format number 1, and the save time |

| Saved `size` | New `paperSizeId` | Real paper |
|---|---|---|
| `4x6` | `4x6in` | 4×6 in |
| `5x7` | `5x7in` | 5×7 in |
| `3x4` | `6x8in` | 6×8 in, ratio 3:4 |
| `4x5` | `8x10in` | 8×10 in, ratio 4:5 |
| `sq` | `6x6in` | 6×6 in |
| `a4` | `a4` | 210×297 mm |
| `story` | `story` | no real paper |

An unknown value means `4x6in`, as before.

## State

| Old name | New name | Unit | Meaning |
|---|---|---|---|
| `P` | `project` | - | The Project |
| `sh` | `getCurrentSheet`, or a variable `sheet` | - | Current Sheet |
| `sel` | `selectedCellIndex` | index or null (was −1) | Selected Cell |
| `selAt` | `selectedAtMs` | ms, from `performance.now()` | When it was selected |
| `tab` | `activeTab`, and `isEditingPhoto` for the value `'cell'` | - | Active Tab |
| `ctool` | `frameTool`, `marginSides`, `adjustmentTool`, `photoTool` | - | Active tool of each Tab |
| `swapMode` | `isSwapMode` | - | Swap Mode |
| `comparing` | `isShowingOriginal` | - | Hold for Original |
| `folded` | `isToolbarCollapsed` | - | Toolbar hidden |
| `fmt` | `exportFormat` | - | `'jpg'` or `'png'` |
| `range` | `exportRange` | - | `'thisSheet'` or `'allSheets'` |
| `dl` | not ported | - | Claude save function |
| `guide` | not ported | - | No effect |
| `guides`, `guideAt` | `snapGuides`, `snapGuidesShownAtMs` | canvas pixel, ms | Guides |
| `images` | `photoLibrary` | - | Photos by id |
| `bmps`, `pending` | `previewBitmaps`, `loadingBitmapIds` | - | Inside the Photo Library |
| `anims` | `cellAnimations` | - | Running Cell Animations |
| `hist`, `hi` | `historySteps`, `historyStepIndex` | index | History |
| `saveT`, `saveWarned` | `saveTimer`, `hasReportedFailure` | - | Inside Autosave |
| `loadTotal`, `loadDone` | `photosToLoadCount`, `photosLoadedCount` | count | Progress of Add Photos |
| `pan` | `stretch` | cell fraction, ratio | Stretch: raw Offset minus shown Offset, with resistance. The old name also reads as "drag" |
| `ptrs` | `activePointers` | canvas pixel | Pointers that are down |
| `drag`, `pinch` | `drag`, `pinch` | - | Running gesture |
| `lastSig` | `shownGuidesKey` | - | Tells if the Guides changed |
| `wt`, `wraw` | `wheelCommitTimer`, `rawWheelZoomRatio` | -, ratio | Wheel zoom before the Snap |
| `fitHinted` | `hasShownFitHint` | - | The Fit hint shows once per page load |
| `ringMem` | `lastHighlightRects` | CSS pixel | Where each Selection Highlight was |
| `raf` | `drawRequestId` | - | Draw loop |
| `ghost`, `xfAt`, `xfDur` | `previousPicture`, `crossfadeStartedAtMs`, `crossfadeDurationMs` | ms | Crossfade |
| `layer` | `photoLayer` | - | Canvas for Photos, so Adjustments skip the Background |
| `stripT` | `sheetStripDrawTimer` | - | Delay of the Sheet Strip |
| `tabDir` | `tabSlideDirection` | −1, 0, 1 | Slide of the Tool Keys |
| `pickTarget`, `pickReplace` | `targetCellIndex`, `isReplacing` | index | Inside `photoPicker` |
| `lastTap` | `lastTapRectCssPx` | CSS pixel | Rect of the last tapped control |
| `cpsSig` | `pickersKey` | - | Tells if the pickers must change |
| `menuAnchor` | `menuAnchor` | - | Element that opened the menu |
| `exCache` | `exportedFiles` | - | Inside `getExportedFile()` |
| `prepRun` | `prepareRunNumber` | count | Stops an older prepare run |
| `vList`, `vi` | `viewerSheets`, `viewerSheetIndex` | index | Image Viewer |
| `EF` | `editedSidesMm` | mm | Edge Allowance while the dialog is open |
| `bfMemo`, `fitRev` | not ported | - | Memo for the Edge Allowance |
| `cv` | `previewCanvas` | - | Canvas of the Preview |
| `paper` | `sheetBox` | - | Element around that canvas |
| `stage` | `stage` | - | Area around the Sheet |
| `vp`, `vpEnd`, `isView`, `setFocus` | not ported | - | View mode |
| `warned` | not ported | - | Never used |

## Lists and constants

| Old name | New name | Unit | Meaning |
|---|---|---|---|
| `LAYOUTS`, `LBY`, `grid` | `LAYOUTS`, `getLayout`, `createGridRects` | layout fraction | Layouts. In the old list `n` is `name` and `c` is `cellRectsLayoutFraction` |
| `ADJ` | `ADJUSTMENT_IDS`, and labels in `toolDefinitions` | - | Six Adjustments |
| `SIZES`, `SZ` | `PAPER_SIZES`, `getPaperSize` | mm | `r`: `ratioLabel`, `n`: `name`, `w`: `portraitWidthMm`, `h`: `portraitHeightMm`, `px`: `portraitExportWidthCanvasPx` |
| `AR` | `getHeightToWidthRatio` | ratio | Height divided by width. Not the usual width to height |
| `WMM`, `MM` | `getPaperWidthMm`, `paperWidthMm` | mm | Printed width |
| `SAFE` | not ported | sheet percent | 3 mm safe line. Never used |
| `FRAME` | `FRAME_TOOLS` | - | Tool Keys of the Frame tab |
| `SIDESETS`, `SIDES`, `sideSet` | `MARGIN_SIDES`, `getMarginSides` | - | Which sides the Margin Ruler changes. `SIDES` is never used |
| `BUILTIN`, `BUILTINS` | `BUILT_IN_TEMPLATES` | - | Two Built-in Templates |
| `ZERO` | `NEUTRAL_ADJUSTMENTS` | level | All 0 |
| `NEWSTYLE` | `NEW_PROJECT_SHEET_STYLE` | - | Look of a new Project |
| `DEF` | read from `NEW_PROJECT_SHEET_STYLE` | sheet percent | Ruler dots and "changed" color |
| `BGS`, `BGN` | `BACKGROUND_SWATCHES` | - | Six colors with names |
| `AL` | `ALIGN_BUTTONS` | - | Nine Align targets |
| `TABS` | `TABS` | - | Four Tabs |
| `TK`, `OK`, `FITKEY` | `USER_TEMPLATES_KEY`, `EDITED_TEMPLATES_KEY`, `EDGE_ALLOWANCE_KEY` | - | `localStorage` keys |
| `FITDEF` | `STANDARD_EDGE_ALLOWANCE` | mm | Top and bottom 3, left and right 2 |
| `EDG` | `EDGE_FIELDS` | - | Four fields of the Edge Allowance dialog |
| `MAXS` | `MAX_SHEET_COUNT` | count: 24 | |
| `MAXPX` | `MAX_PHOTO_SIDE_PHOTO_PX` | photo pixel: 3000 | |
| `MMSTEP` | `getFrameRulerStepPercent` | sheet percent | 0.1 mm. In the old app it is right on 4×6 portrait only, so the buttons stick on other papers |
| `MMIO` | `mmTypedInput` | mm | Ruler input in mm |
| `mmMarks` | `labelledMmToPercent` | mm to sheet percent | Labelled marks |
| `CC24` | `REFERENCE_COLORS` | - | 24 colors on the Color Test Sheet |
| `RM` | `isMotionReduced` | - | System setting for reduced motion |
| `DB` | `ProjectStorage` | - | IndexedDB |

## Functions

| Old name | New name | Meaning |
|---|---|---|
| `cellRects` | `getCellRects` | Rects of the Cells on a canvas, in canvas pixels |
| `printFrame` | `getPrintArea` | Print Area on the exported canvas |
| `bleedFrac` | inside `getCellRects` | Bleed as a sheet width fraction |
| `blOn` | `getPrintArea` gives null when it is off | Borderless Print is on and the paper is 4×6 |
| `kBase`, `kOf` | `measurePhotoInCell().canvasPxPerPhotoPx` | Draw Scale at Zoom 1, and at the real Zoom |
| `geo` | `measurePhotoInCell` and `clampSheetOffsets` | One function measured **and** changed the Cell. Now two |
| `viewOf` | `getDrawnTransform`, in `sheetPreview` | Photo Transform with animation and Stretch |
| `drawCell` | `drawPhotoInCell` | Draws one Photo |
| `rr` | `addRoundedRect` | Path of a rounded rect |
| `renderSheet` | `drawSheet`, and the Preview's own loop | Draws a whole Sheet |
| `adjust` | `adjustPixels` | Applies the Adjustments |
| `animTf` | `changePhotoTransform` | Animates from an old Photo Transform |
| `animSwap` | two calls of `moveCell` | Animates a Swap |
| `tfOf` | `getPhotoTransform` | Photo Transform of a Cell |
| `xfade` | `startCrossfade` | Crossfade |
| `draw` | `requestDraw` | Asks for one draw in the next animation frame |
| `fit` | `resizeSheetToStage` | Sizes the canvas to the window |
| `ui` | not ported | Built all UI again. React does it. It also called `fit()`: now the actions call `resizeStage()` |
| `newCell`, `emptyLike` | `createCell`, `emptyCell` | A new Cell with the default Fit Mode, and an empty Cell that keeps its Fit Mode |
| `newSheet` | `createSheet` | New empty Sheet |
| `fitOf`, `defFit` | `fitMode` always has a value after reading; `defaultFitMode` | |
| `migrate` | `readSavedSheetStyle` | Reads old formats |
| `uid` | `createId` | New id |
| `clone` | not ported | Data does not change in place |
| `clamp` | `clampNumber` | |
| `persist` | `autosave.schedule` | |
| `snap` | `createHistoryStep` | Not the Snap of a Photo |
| `commit` | `commitChange` | |
| `restore` | `showHistoryStep`, inside the store | |
| `undo`, `redo` | `undo`, `redo` | |
| `loadFit`, `fitTxt` | `loadEdgeAllowance`, `formatEdgeAllowance` | Not the Fit Mode |
| `place` | `placePhotos` | Puts Photos into Cells |
| `ingest` | `addPhotos` | Reads files and places them |
| `samples` | `addSamplePhotos`, and `createSamplePhotos` in the Photo Library | The first one places them, the second one draws them |
| `processFile`, `finishCanvas` | `readPhotoFile`, `createPhotoFromCanvas` | Decode, shrink, thumbnail |
| `decodeImg` | `decodeBitmap` | |
| `storeImg` | `savePhoto` | |
| `makeTimg` | `loadThumbnailImage` | |
| `previewSrc`, `thumbSrc` | `previewSource`, `thumbnailSource` | |
| `pick` | `openPhotoPicker` | Opens the file dialog for a Cell |
| `anchorInput` | `moveInputToRect` | Puts the file input under the tapped rect |
| `cellPickers` | `EmptyCellPickers` | File inputs over the empty Cells |
| `toPt` | `toCanvasPoint` | CSS pixels to canvas pixels |
| `hit` | `getCellIndexAtPoint` | |
| `cellMode` | `isEditingPhoto` | The old one also checks that the Photo is loaded |
| `setFit`, `fitAll` | `setFitMode`, `setFitModeForAllCells` | |
| `select` | `selectCell` | |
| `snapAxis`, `snapZoom` | `snapOffset`, `snapZoom` | |
| `dist` | `getDistanceCanvasPx` | |
| `springBack` | `releaseStretch` | |
| `up` | `endPointer` | |
| `setSize` | `setPaper` | Paper Size and orientation |
| `setLayout` | `setLayout` | |
| `goSheet` | `goToSheet` | |
| `addSheet` | `addSheet`, `duplicateSheet` | A true argument meant "duplicate" |
| `clearSheet`, `newProject` | `clearSheet`, `startNewProject` | |
| `hasPh` | `hasPhotos` | |
| `filled` | `getExportableSheets` | |
| `setCompare`, `bindCmp` | `setIsShowingOriginal`, `HoldForOriginalButton` | |
| `setFold` | `CollapsibleToolbar` | |

### UI functions

| Old name | New name | Meaning |
|---|---|---|
| `toast` | `showToast` | |
| `chip`, `exChip` | `ProgressChip` | Two functions for one element |
| `ring`, `selRings`, `tabRing` | `SelectionHighlight` | |
| `strip`, `openOverview` | `SheetStrip`, `SheetOverviewDialog` | |
| `keys`, `keysSync`, `keyVal`, `KEY` | `ToolKeys`, `getToolKeyValue` | |
| `sizeBar` | `PaperSizeBar` | |
| `mini` | `LayoutIcon` | |
| `ctl` | `ToolPanel` | |
| `ruler` | `Ruler`, `NumberPad` | One object did both |
| `marginVal` | `getShownMarginPercent` | First side of the chosen sides |
| `topbar`, `tabs`, `tabBar` | `TopBar`, `TabBar` | |
| `mainMenu`, `cellMenu`, `sheetMenu`, `tplMenu` | `getMainMenuItems`, `getPhotoMenuItems`, `getSheetMenuItems`, `getTemplateMenuItems` | |
| `openMenu`, `closeMenu` | `Menu` | |
| `openSheet`, `closeSheet` | `openDialog`, `closeDialog` | About a Dialog, not a Sheet |
| `ratioLabel`, `mm`, `sgn` | `formatPaperRatio`, `formatMm`, `formatLevel` | Text of a value |
| `ease` | `easeOutCubic` | |
| `$`, `$$`, `icons`, `esc`, `deco`, `hap`, `syncSize` | not ported | DOM helpers, icons, escaping, empty functions, global size |

### Template and export functions

| Old name | New name | Meaning |
|---|---|---|
| `loadT`, `storeT` | `loadUserTemplates`, `saveUserTemplates` | |
| `loadO`, `storeO` | `loadEditedBuiltInTemplates`, `saveEditedBuiltInTemplates` | |
| `allT` | `getTemplates` | |
| `putT`, `dropT` | `saveTemplate`, `removeTemplate` | |
| `tplFromSheet`, `applyT` | `createTemplate`, `applyTemplateToProject` | The actions around them are `saveTemplateFromSheet` and `applyTemplate` |
| `tplSub` | `formatTemplateDetails` | |
| `tplList`, `renameT` | `TemplatesDialog` | |
| `sizeOptions` | `getExportSizes` | |
| `exportUI`, `blUI` | `ExportDialog` | |
| `sheetBlob` | `exportSheet` | |
| `blobFor`, `exKey` | `getExportedFile` | |
| `prepAll` | `prepareAllSheets` | Makes all files before the tap on "Save images" |
| `openViewer` | `ImageViewer` | |
| `edgeUI`, `edgeSet` | `EdgeAllowanceDialog` | |
| `testSheetBlob` | `createEdgeTestSheet` | |
| `colorBlock`, `colorSheetBlob` | `drawColorBlock`, `createColorTestSheet` | |
| `jfifDpi` | `setJpegDpi` | |
| `stamp` | inside `getExportFileName`. Files in a ZIP use `getZipEntryName` | |
| `saveBlob` | `saveFile` | |
| `canShareFiles` | `canShareFiles` | |

## Short names inside functions

| Old name | Where | New name | Unit |
|---|---|---|---|
| `W`, `H` | drawing | `canvasSize.width`, `.height` | canvas pixel |
| `u` | `cellRects` | `canvasPxPerSheetPercent` | canvas pixel |
| `g` | `cellRects` | `spacingCanvasPx` | canvas pixel |
| `ax`, `ay`, `aw`, `ah` | `cellRects` | `layoutArea` | canvas pixel |
| `bf` | `cellRects` | `bleedSheetWidthFraction` | sheet width fraction |
| `r.cv` | drawing | `coverRect` | canvas pixel |
| `r.clip` | drawing | `clipRect` | canvas pixel |
| `r.edge` | drawing | `sheetEdgesTouched` | - |
| `r.rad`, `rad` | drawing | `cornerRadiusCanvasPx` | canvas pixel |
| `fr`, `o.frame` | `renderSheet` | `printArea` | canvas pixel |
| `k` | `geo`, `viewOf` | `canvasPxPerPhotoPx` | ratio |
| `k` | `printFrame`, test sheets | `canvasPxPerMm` | canvas pixel per mm |
| `k` | `pick`, `cellPickers` | `cssPxPerCanvasPx` | ratio |
| `sc` | `printFrame` | `printAreaRatio` | ratio |
| `sc` | `processFile`, `previewSrc` | `shrinkRatio` | ratio |
| `ow`, `oh` | `geo` | `rotatedPhotoSize` | photo pixel |
| `dw`, `dh` | `geo` | `drawnPhotoSize` | canvas pixel |
| `cw`, `ch` | `geo` | `coveredSize` | canvas pixel |
| `mx`, `my` | `geo` | `offsetLimitXCellFraction`, `offsetLimitYCellFraction` | cell fraction |
| `overX`, `overY` | `geo` | `isAtLeastCellWidth`, `isAtLeastCellHeight` | - |
| `sFill` | `geo` | `fillToFitRatio` | ratio |
| `sx`, `sy` | `viewOf` | `flipScaleX`, `flipScaleY` | −1 to 1 |
| `dx`, `dy`, `s` of `pan` | gestures | fields of `Stretch` | cell fraction, ratio |
| `rx`, `ry` of `drag` | gestures | `rawOffsetXCellFraction`, `rawOffsetYCellFraction` | cell fraction |
| `thr` | gestures | `snapDistanceCanvasPx` (from 6 CSS pixels) | canvas pixel |
| `a`, `p` of a guide | gestures | `axis`, `positionCanvasPx` | canvas pixel |
| `from`, `start`, `dur`, `fade`, `wait`, `tf` | `anims` | `fromRect`, `startedAtMs`, `durationMs`, `isFade`, `waitingForPhotoId`, `fromTransform` | sheet width fraction, ms |
| `vis` | `ruler` | `needleValue` | value of the Ruler |
| `pxu` | `ruler` | `cssPxPerValue` | CSS pixel |
| `inp`: `to`, `from`, `inc`, `dec`, `unit` | `ruler` | `typedInput`: `toTyped`, `fromTyped`, `buttonStep`, `decimalCount`, `unitLabel` | shown unit |
| `def`, `detent`, `marks`, `fmt` | `ruler` | `defaultValue`, `detentValue`, `labelledValues`, `formatValue` | value of the Ruler |
| `short` | `ruler` | not ported | never read |
