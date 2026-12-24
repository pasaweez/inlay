# Inlay

The words of Inlay. Code, tests, docs, and reviews use these words, also for names inside a function. When the user interface (UI) already shows a word, that word wins.

- Old names and their new names: [legacy-names.md](legacy-names.md)
- Modules that use these words: [ARCHITECTURE.md](ARCHITECTURE.md)
- Hidden behaviors: [behaviors-to-keep.md](behaviors-to-keep.md)

A name in `code font` is the name to use in code.

## Language

### Document

**Project** (`project`):
All the work a user has open: the Sheets, which Sheet is current, the Sheet Style, and the Adjustments.
_Avoid_: P, document, state, file, album
_Relations_: has 1 to 24 Sheets; has one Sheet Style and one set of Adjustments, shared by all its Sheets. Photo files are not in it.

**Sheet** (`sheet`):
One page of a collage. It becomes one exported image.
_Avoid_: page, paper, canvas, artboard, slide
_Relations_: belongs to one Project; uses one Layout; has as many Cells as its Layout.
_Ambiguous_: see "Sheet" under Flagged ambiguities.

**Cell** (`cell`):
One place in a Sheet that holds one Photo or none. It also holds the Photo Transform.
_Avoid_: slot, frame, box, tile
_Relations_: belongs to one Sheet; refers to a Photo by `photoId`. Its number is `cellIndex`, from 0. The UI counts from 1.

**Layout** (`layout`):
A named arrangement of Cells, such as "Grid of 4". The app has 15.
_Avoid_: template, grid, preset
_Relations_: used by many Sheets; gives each Cell a rect in layout fractions.

**Sheet Style** (`sheetStyle`):
The settings of the look of every Sheet, without the Adjustments: Paper Size, orientation, Margin, Spacing, Corner Radius, Background, default Fit Mode, and Borderless Print.
_Avoid_: style, theme, frame settings
_Relations_: one per Project; copied into a Template.

**Template** (`template`):
A saved Layout, Sheet Style, Adjustments, and Photo Transforms. It has no Photos.
_Avoid_: preset, layout, theme
_Relations_: made from one Sheet and its Project; applying it changes the Layout of the current Sheet, and the Sheet Style and Adjustments of the whole Project.

**Built-in Template** (`builtInTemplate`):
A Template that comes with the app. A user can edit it. "Reset to default" brings the original back.
_Avoid_: default template, override

### Photos

**Photo** (`photo`):
One picture that the user added, after the app made it at most 3000 photo pixels long.
_Avoid_: image, img, picture, file
_Relations_: lives in the Photo Library; can be in many Cells or in none.

**Photo Library** (`photoLibrary`):
All Photos of the Project, also the ones in no Cell. The UI shows it in the Photos tab.
_Avoid_: images, gallery, cache
_Relations_: New project empties it. Removing a Photo from a Cell does not remove it from here.

**Thumbnail** (`thumbnail`):
A small JPEG of a Photo. Its short side is 160 photo pixels.
_Avoid_: thumb, timg, preview

**Preview Bitmap** (`previewBitmap`):
A decoded Photo, at most 1400 pixels long, for drawing on the screen. The app keeps 16.
_Avoid_: bmp, thumbnail, full image

**Add Photos** (`addPhotos`):
Reading image files into the Photo Library and placing them.
_Avoid_: ingest, import, upload. "Import" is for Template files only. Nothing is ever uploaded.

**Place** (`placePhotos`):
Putting Photos into Cells, one after the other, with new Sheets when the Cells run out.
_Avoid_: fill (see Fill), insert, assign

**Samples** (`samplePhotos`):
Four pictures that the app draws itself, so a user can try it without photos.
_Avoid_: demo, stock photos

### Photo in a Cell

**Photo Transform** (`photoTransform`):
How a Photo sits in its Cell: Offset, Zoom, rotation, flips, and Fit Mode.
_Avoid_: position, placement, tf, adjustment
_Relations_: one per Cell; a Swap moves it together with the Photo; a Template saves it.

**Offset** (`offsetXCellFraction`, `offsetYCellFraction`):
How far the center of the Photo is from the center of its Cell. X is a fraction of the Cell width, Y of the Cell height. 0 is centered.
_Avoid_: position, pan, translation, ox, oy
_Relations_: never larger than the Offset Limit. A Stretch is drawn on top of it and is not part of it.

**Offset Limit** (`offsetLimitXCellFraction`, `offsetLimitYCellFraction`):
The largest Offset on each axis: half the difference between Photo size and Cell size, as a cell fraction.
_Avoid_: max, bounds, mx, my
_Relations_: depends on the Photo, Zoom, rotation, Fit Mode, and the Cell rect. So a change of Margin or Paper Size can make it smaller.

**Clamp Offsets** (`clampSheetOffsets`):
Bringing each Offset of a Sheet back inside its Offset Limit.
_Avoid_: normalize, fix, validate

**Zoom** (`zoomRatio`, `zoomPercent`):
How much larger the user made the Photo than its Fill or Fit size. 1 to 6 as a ratio, 100 % to 600 % in the UI.
_Avoid_: scale, s, size
_Relations_: 1 means "just covers" in Fill, and "just fits" in Fit.

**Draw Scale** (`canvasPxPerPhotoPx`):
How many canvas pixels one photo pixel gets when it is drawn. The user never sees it.
_Avoid_: zoom, scale, k

**Fit Mode** (`fitMode`):
Which size counts as Zoom 1: `fill` or `fit`.
_Avoid_: fit (alone), object-fit, cover, contain

**Fill** (`'fill'`):
The Fit Mode where the Photo covers the whole Cell. Edges may be cropped.
_Avoid_: cover, crop

**Fit** (`'fit'`):
The Fit Mode where the whole Photo shows, with Background around it. The key in the UI shows it as "Whole".
_Avoid_: contain, whole
_Ambiguous_: see "Fit" under Flagged ambiguities.

**Rotate** (`rotationDeg`):
Turning the Photo in steps of 90 degrees. The number counts clockwise. The Rotate button turns counterclockwise.
_Avoid_: rot, angle, orientation

**Flip** (`isFlippedHorizontally`, `isFlippedVertically`):
Mirroring the Photo. The flip is applied before the rotation.
_Avoid_: mirror, fx, fy

**Center** (`centerPhoto`):
Setting the Offset to 0 on both axes.
_Avoid_: reset

**Align** (`alignPhoto`):
Moving the Photo to an edge, a corner, or the center line of its Cell.
_Avoid_: snap, justify

**Swap** (`swapCells`, `isSwapMode`):
Exchanging two Cells of one Sheet with all they hold. Swap Mode waits for the tap on the second Cell.
_Avoid_: switch, move, exchange

### Frame and Paper

**Paper Size** (`paperSize`, `paperSizeId`):
The real size and ratio of the Sheet, such as 4×6 in. All Sheets of a Project share it. Story has no real paper: its 108 mm width is only for the math.
_Avoid_: size (alone), sheet size, format
_Relations_: gives `paperWidthMm`, which turns a sheet percent into millimetres.

**Landscape** (`isLandscape`):
The Paper Size turned on its side. A square paper is never Landscape.
_Avoid_: land, rotated, horizontal

**Frame**:
The UI tab for Margin, Spacing, Corners, and Background. Use the word for that tab only.
_Avoid_: border, style
_Ambiguous_: see "Frame" under Flagged ambiguities.

**Margin** (`marginPercent`):
The empty band between the edge of the Sheet and the Cells. Each side has its own value. All four count in percent of the sheet **width**, also top and bottom.
_Avoid_: padding, pad, border, m

**Spacing** (`spacingPercent`):
The empty band between two Cells.
_Avoid_: gap, gutter

**Corner Radius** (`cornerRadiusPercent`):
How round the corners of the Cells are. The UI key says "Corners".
_Avoid_: radius (alone), rounding

**Background** (`backgroundColor`):
The color of the Sheet behind the Photos. Adjustments do not change it.
_Avoid_: bg, fill color

### Adjust

**Adjustment** (`adjustments`):
One of six color settings for all Photos of the Project: Contrast, Brightness, Black point (`blackPoint`), Saturation, Warmth, Tint. Each is a level from −100 to 100, with no unit.
_Avoid_: filter, effect, adj
_Relations_: six per Project; changes Photos only, not the Background.

**Hold for Original** (`isShowingOriginal`):
Showing the Photos without Adjustments while the user holds the button. Margin, Layout, and Background stay.
_Avoid_: compare, before/after, focus

### Editing

**Current Sheet** (`currentSheetIndex`):
The Sheet on the stage. All edits go to it.
_Avoid_: cur, active, selected sheet

**Selected Cell** (`selectedCellIndex`):
The Cell with the white outline. Only a Cell with a loaded Photo can be selected.
_Avoid_: sel, active, focused

**Photo Editing** (`isEditingPhoto`):
The mode while a Cell is selected. The top bar shows "Photo" and "Done", and the keys show Zoom, Fit, Center, Align, Swap.
_Avoid_: cell mode, cell tab, edit mode

**Commit** (`commitChange`):
Ending one user action. It adds a History Step and starts the Autosave.
_Avoid_: save, push, persist

**History Step** (`historySteps`):
One Project state that Undo or Redo can bring back. The app keeps 80.
_Avoid_: snapshot, hist, version

**Undo**, **Redo** (`undo`, `redo`):
Going one History Step back or forward.
_Avoid_: revert, restore

**Autosave** (`autosave`):
Writing the Project to browser storage 500 ms after the last change.
_Avoid_: persist, sync, Save file

### Moving with the hand

**Drag** (`drag`):
Moving the Photo in the Selected Cell with one pointer.
_Avoid_: pan

**Pinch** (`pinch`):
Zooming with two pointers.
_Avoid_: scale gesture

**Snap** (`snapOffset`, `snapZoom`):
Pulling a value to a special place when it is near: center, edge, or third for an Offset; 100 % and 200 % for Zoom.
_Avoid_: stick, magnet, snapshot (`snap()` in the old code makes a History Step)

**Guide** (`snapGuides`):
The dashed line that shows where the Photo snapped.
_Avoid_: ruler, helper line

**Stretch** (`stretch`):
How far the drawn Photo is from its saved place during a Drag or Pinch. It has resistance, is never saved, and springs back.
For an Offset, it comes from the raw Offset minus the shown Offset. So it works past the Offset Limit, and also inside a Snap. For a Zoom, it works only below 100 %.
_Avoid_: rubber band, overscroll, pan

### Tools

**Tab** (`activeTab`):
One of the four tool groups: Layout, Frame, Adjust, Photos.
_Avoid_: page, panel

**Tool Key** (`toolKey`):
One button in the key row. It shows its own value, such as "Margin 3.6 mm".
_Avoid_: key (alone, it reads as a keyboard key), button

**Tool Panel** (`toolPanel`):
The area under the Tool Keys with the control of the active tool.
_Avoid_: ctl, drawer

**Toolbar** (`isToolbarCollapsed`):
The Tool Keys and the Tool Panel. On a phone the user can hide it.
_Avoid_: fold, tools

**Ruler** (`ruler`):
The scale that the user drags to change a number.
_Avoid_: slider, scale

**Ruler Detent** (`detentValue`):
The one value on the Ruler that holds the needle for a moment, such as 0.
_Avoid_: snap (that is for Photos)

**Number Pad** (`numberPad`):
The app's own keypad for typing an exact value.
_Avoid_: pad, keyboard

**Selection Highlight** (`selectionHighlight`):
The shape that slides from the old choice to the new one.
_Avoid_: ring

**Stage** (`stage`):
The area of the window around the Sheet.
_Avoid_: canvas, workspace

**Sheet Strip** (`sheetStrip`):
The row of small Sheets. It shows with two Sheets or more.
_Avoid_: strip (alone), filmstrip

**Sheet Overview** (`sheetOverview`):
The dialog with all Sheets as a grid.
_Avoid_: gallery

**Dialog** (`dialog`):
A panel over the app, such as Export. On a phone it comes up from the bottom.
_Avoid_: sheet, bottom sheet, modal, drawer

**Toast** (`toast`):
A short message that goes away. It can have one action, such as Undo.
_Avoid_: alert, notification, snackbar

### Export and print

**Export** (`exportSheet`):
Drawing a Sheet at full size and making an image file from it. A file with Templates is not an Export in code: it is `createTemplatesFile`. The button in the UI still says "Export".
_Avoid_: render, save, download

**Save file** (`saveFile`):
Giving a finished file to the user as a normal browser download.
_Avoid_: export, Autosave

**Export Size** (`exportSize`):
The width and height of the exported image. Each Paper Size has two: Standard or 300 dpi, and Double or 600 dpi.
_Avoid_: size (alone), resolution, quality

**Borderless Print** (`isBorderlessPrint`):
A setting for 4×6 paper. The exported Sheet gets a Bleed, so the printer cuts off extra picture and not the collage.
_Avoid_: bl, full bleed, edge to edge
_Relations_: works only when the Paper Size is 4×6 in; uses the Edge Allowance.

**Edge Allowance** (`edgeAllowance`, with `sidesMm`):
How much the printer cuts from each edge. The user measures it with the Edge Test Sheet. It belongs to the browser, not to the Project.
_Avoid_: print fit, safe area, margin, trim

**Print Area** (`printArea`):
The part of the exported image that stays on the paper. The whole Sheet is drawn inside it.
_Avoid_: frame, safe area

**Bleed** (`bleed`):
The band between the Print Area and the edge of the exported image. It holds extra Photo or Background.
_Avoid_: border, margin, overflow

**Cover Rect** (`coverRect`):
The rect of a Cell at the sheet edge, made larger by the Bleed. A Photo in Fill covers this rect, not only the Cell.
_Avoid_: cv, crop

**Edge Test Sheet**, **Color Test Sheet** (`edgeTestSheet`, `colorTestSheet`):
Two fixed pages to print and measure. They are images, not Sheets of the Project.
_Avoid_: test sheet (alone), calibration page

**Image Viewer** (`imageViewer`):
The full-screen view of an exported image, for a long press or a right click.
_Avoid_: view, lightbox, preview

### Drawing

**Preview** (`sheetPreview`):
The Current Sheet as drawn on the Stage, with outline, Guides, and animations.
_Avoid_: canvas, cv, render

**Crossfade** (`crossfade`):
A fade from the last Preview picture to the new one, for the whole Sheet.
_Avoid_: ghost, transition

**Cell Animation** (`cellAnimations`):
A short move or fade of one Cell, or a change of one Photo Transform.
_Avoid_: anims, tween

## Units and coordinate spaces

A number that has a unit has the unit in its name. The unit goes last: `marginPercent`, `saveDelayMs`.

| Space or unit | Suffix | Meaning | Used for |
|---|---|---|---|
| Sheet percent | `Percent` | 1/100 of the sheet **width**. Heights use the width too. | Margin, Spacing, Corner Radius |
| Zoom percent | `zoomPercent` | Zoom × 100. Only this name. | Ruler and Tool Key |
| Canvas pixel | `CanvasPx` | One pixel of the `width` × `height` of the canvas that is drawn. Preview, thumbnail, and export canvases have different sizes. | All geometry |
| CSS pixel | `CssPx` | One pixel of the browser layout. `clientX` and `getBoundingClientRect()` use it. | Snap distance, UI motion, file input position |
| Photo pixel | `PhotoPx` | One pixel of the stored Photo. | Photo size, limits 3000 and 1400. The saved size can be some pixels smaller than the file. Geometry and Export use the saved size |
| Millimetre | `Mm` | Size on the printed paper. | Paper Size, Edge Allowance, Ruler text |
| Cell fraction | `CellFraction` | 1 is the whole Cell width (X) or height (Y). It is never of the Cover Rect. | Offset, Offset Limit |
| Layout fraction | `LayoutFraction` | 0 to 1 of the area inside the Margin. | Cell rects of a Layout |
| Sheet width fraction | `SheetWidthFraction` | 1 is the sheet width, on **both** axes. | Bleed, start rect of a Cell Animation |
| Ratio | `Ratio` | One size divided by another. | `zoomRatio`, `heightToWidthRatio` |
| Millisecond | `Ms` | Time. A length is `...DurationMs` or `...DelayMs`. A point in time is `...AtMs`, and it always comes from `performance.now()`, never from `Date.now()`. | Animation, delays |
| Degree | `Deg` | Clockwise. | Rotation |
| Dots per inch | `Dpi` | Written into JPEG files. | Export |

Rules:

- **`Px` alone is not allowed.** Say which pixel. The old code compares a 6 canvas pixel distance with one drag and a 6 CSS pixel distance with the next line.
- **A type can carry the unit for its fields.** `RectCanvasPx` has `x`, `y`, `width`, `height`. Then the fields need no suffix. The variable name says what the rect is: `cellRect`, `printArea`. Each of these types has an optional `unit` field that nobody sets, so the compiler refuses a rect or size of another unit. Plain numbers have no such check: there only the name helps.
- **`cellRects` are canvas pixels.** The rects of a Layout are `cellRectsLayoutFraction`.
- **A number without a unit** has a name that says what it counts: `sheetCount`, `cellIndex`, `contrast`.
- **Convert in one place.** Percent to millimetres is in `domain/paper.ts`. CSS pixels to canvas pixels is in the gesture code.
- **True or false** starts with `is`, `has`, or `can`.
- **An index** ends with `Index` and starts at 0. A number for people ends with `Number` and starts at 1. "Nothing" is `null`, not −1.

## Flagged ambiguities

- **Sheet, paper, page.** A Sheet is a page of the collage. Paper is only the real size: "Paper Size", `paperWidthMm`. Do not use "page". In the old code `#paper` is the box around the canvas (now `sheetBox`), and the class `.sheet` is a Dialog.
- **Other things called "sheet".** The share sheet of the phone is the "system share dialog". The Edge Test Sheet and Color Test Sheet always get their full name. "Contact sheet" is the name of a Layout and stays as UI text.
- **Cell or slot.** Always Cell. The README says "slot" once. The UI says "cell".
- **Fit.** The old code uses "fit" for four things: the Fit Mode, `fit()` that sizes the canvas to the window (now `resizeSheetToStage`), `loadFit()` for the Edge Allowance, and `fitTxt()` for its text. Only the Fit Mode keeps the word.
- **Fill.** Fill is a Fit Mode. For putting Photos into Cells say Place. For color say Background.
- **Zoom or scale.** Zoom is what the user sets. Draw Scale is what the drawing code calculates. The word "scale" alone is not used. The old comment "scale (ruler)" means the Ruler.
- **Frame.** Frame is a UI tab. `printFrame()` is now the Print Area. For motion, say "animation frame". For a Cell, say Cell.
- **Crop.** Not a term. The user does not crop. A Photo in Fill hides its edges, and Zoom and Offset decide which.
- **Adjustment.** Only the six color settings. The verb "adjust" for moving a Photo is "transform". For the Edge Allowance say "measure".
- **Size.** Say Paper Size, Export Size, or a size with its unit.
- **Paper Size ids.** The saved ids mislead: `3x4` is the 6×8 in paper and `4x5` is the 8×10 in paper. In code the ids are the real sizes: `6x8in`, `8x10in`. The storage code maps them.
- **Edge.** Edge Allowance is a printer setting. A Cell that touches the edge of the Sheet has `sheetEdgesTouched`.
- **Guide.** Guides are snap lines. The saved key `collage.guide` is from an old safe-area line and has no effect.
- **cv.** Three meanings in the old code: the preview canvas, the Cover Rect (`r.cv`), and "center vertically" (`data-al="cv"`).
- **Snap.** Snap is for Photos. The old `snap()` makes a History Step.
- **Image.** Not a word for a Photo. Use it for pixels that are ready to draw (`getImage()`, `onImageReady`) and for the exported file.
- **Export or save.** Export makes the file. "Save file" gives it to the user. Autosave writes the Project to the browser.
