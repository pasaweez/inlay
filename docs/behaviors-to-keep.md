# Behaviors to keep

Small behaviors of the old app that are easy to lose in a rewrite. Line numbers point to `index.html` (v5.9). Words are from [CONTEXT.md](CONTEXT.md), modules from [ARCHITECTURE.md](ARCHITECTURE.md).

The "Why" column says where the reason comes from:

- **Code:** a comment in the old code says it.
- **Spec:** `specs/inlay/spec.html` or `spec-v1.md` says it.
- **Reading:** nobody wrote it down. It is what the code seems to do it for.
- **Unknown:** we do not know. Do not make up a reason in a comment.

## Photos and file inputs

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 1 | The hidden file input moves to the tapped control before it is clicked. | 660-666, 984 | Code and Spec 8.3: iOS opens its photo menu from the position of the input | `ui/photoPicker` |
| 2 | A real, invisible file input lies over each empty Cell and over "Add photos". The finger taps the input itself. | 670-676, 78, 67-68 | Code and Spec 8.3: the iOS menu opens from that Cell | `ui/EmptyCellPickers` |
| 3 | These inputs go away in Photo Editing and in Swap Mode. | 672 | Reading: the canvas must get the taps | `ui/EmptyCellPickers` |
| 4 | The inputs are built again only when their rounded rects change. | 671-674 | Unknown | `ui/EmptyCellPickers` |
| 5 | The last tap is stored in the capture phase. A tap outside a button gives a 44 × 44 CSS pixel box, and `pick()` uses this exact size to know "not a button". A real 44 × 44 button looks the same. | 661, 666 | Reading: mark for "tapped the canvas". The mix-up is by accident | `ui/photoPicker` |
| 6 | The input value is cleared around each use. | 664, 668, 676, 984 | Reading: the same file can be chosen twice in a row | `ui/photoPicker` |
| 7 | A click on the input inside "Add photos" does not reach the button around it. | 669, 1092 | Reading: or a second file dialog opens | `ui/SheetStage` |
| 8 | Files with a type that is not an image are skipped with no message. Files with no type are tried. | 650 | Spec F-PH-04 says it, with no reason | `editor/editorActions` |
| 9 | Cells are taken at once, before any file is decoded. They show a moving light until the Photo is ready. | 651-652, 544-545 | Spec F-PH-05 | `photos/placePhotos`, `drawing/sheetPreview` |
| 10 | Files are decoded one by one, with a pause (`setTimeout` 0) after each. | 653-657 | Spec F-PH-05: the counter moves and the user can tap | `editor/editorActions` |
| 11 | Adding many Photos makes one History Step, at the end. | 658 | Reading | `editor/editorActions` |
| 12 | Placing starts at the chosen Cell, goes forward only, and adds a new Sheet right after the full one. It does not use the next Sheet that exists. | 642-649 | Spec F-PH-04 | `photos/placePhotos` |
| 13 | Replace keeps rotation, flips, and Fit Mode. Offset and Zoom start again. Only the first file replaces. | 647 | Spec, "Replace photo" | `photos/placePhotos` |
| 14 | A Photo is shrunk to 3000 photo pixels on its long side and saved as JPEG, quality 0.92. The thumbnail has a 160 pixel short side, quality 0.72. | 637-641 | Spec 11.4 (first spec): less memory on iPhone | `photos/photoFiles` |
| 15 | The saved width and height are calculated back from the thumbnail, so they can be some pixels off. Geometry uses them. | 640-641 | Unknown. A known bug, but exact pixels depend on it | `photos/photoFiles` |
| 16 | A canvas that is done gets the size 1 × 1. | 641, 1050, 1068, 1077 | Reading: free the memory early | `photos/photoFiles`, `export` |
| 17 | The Preview keeps 16 decoded bitmaps. The one not used for the longest time is closed. | 563-569 | Spec 8.1: performance. Why 16: unknown. It is also the most Cells a Layout has | `photos/photoLibrary` |
| 18 | Until a bitmap is ready, the thumbnail is drawn. | 569 | Reading: something to see at once | `photos/photoLibrary` |
| 19 | Decoding has three ways, one after the other: `createImageBitmap` with a size, without a size, then an `<img>`. | 560-562 | Spec 8.3: a fallback for older browsers | `photos/photoFiles` |
| 20 | The address of a loaded file is freed after a `setTimeout` 0, not at once. | 636 | Unknown | `photos/photoFiles` |
| 21 | Samples empty the Current Sheet first, then place four Photos. | 680-686 | Spec F-PH-06 | `editor/editorActions` |

## Gestures on the Sheet

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 22 | The wheel listener is not passive and stops the page from scrolling. React adds passive wheel listeners. | 730-732 | Reading: the wheel must zoom only | `editor/canvasGestures` |
| 23 | The wheel works only in Photo Editing. It zooms the Selected Cell, wherever the pointer is. | 730 | Spec F-CL-03 | `editor/canvasGestures` |
| 24 | Wheel steps add up in a raw value, and the Snap is applied to a copy. | 731 | Reading: or small steps never leave 100 % or 200 % | `editor/canvasGestures` |
| 25 | A wheel zoom becomes one History Step 300 ms after the last turn. | 732 | Spec F-CL-03 | `editor/canvasGestures` |
| 26 | A Cell is selected on pointer down, not on release. The same press can go on as a Drag. | 716 | Spec F-CL-01 | `editor/canvasGestures` |
| 27 | In Photo Editing, an empty Cell opens the file dialog on release, also after a long move of the pointer. Outside Photo Editing the press lands on a real file input (2, 3). | 718-721, 728 | By accident: only the Selected Cell can mark a Drag as moved | `editor/canvasGestures` |
| 28 | A Drag starts after 6 **canvas** pixels. The Snap distance is 6 **CSS** pixels. | 721, 722 | Spec F-CL-02 calls the first one a mistake. Keep both until parity | `editor/canvasGestures` |
| 29 | Snap targets: center, both edges, and the two thirds. The thirds work only when the Offset Limit is above 1/6. | 704-706 | Spec F-CL-02 | `geometry/snapping` |
| 30 | Alt turns the Snap off while it is held. | 723 | Spec 10.1 (first spec) | `editor/canvasGestures` |
| 31 | The raw Offset is counted apart from the shown Offset. | 715, 720 | Reading: the Photo can leave a Snap with a slow move | `editor/canvasGestures` |
| 32 | The drawn Photo follows the finger with resistance when the raw Offset is not the shown Offset: past the Offset Limit, and also inside a Snap. On release it springs back in 300 ms. This is only drawn, never saved. | 724, 726 | Spec F-CL-02 for the part past the limit. Inside a Snap: unknown | `geometry/snapping`, `editor/canvasGestures` |
| 33 | Zoom snaps to 100 % within 4 points and to 200 % within 6 points. | 707 | Spec F-CL-03 | `geometry/snapping` |
| 34 | A second finger marks the Drag as moved. | 717 | Reading: so the release does not count as a tap | `editor/canvasGestures` |
| 35 | A Pinch below 85 % in Fill offers "Use Fit", once per page load. | 727 | Reading: the user wants to see the whole Photo | `editor/canvasGestures` |
| 36 | A pointer cancel ends a gesture like a release. | 729 | Spec 15.3 asks for this for Hold for Original only. Here: reading | `editor/canvasGestures` |
| 37 | The canvas captures the pointer first, with no try. Some other places catch the error. | 712, 601, 788, 873 | Unknown | `editor/canvasGestures`, `ui` |
| 38 | After a Pinch, the finger that stays down goes on with the old Drag. Its last point is from before the Pinch, so the Photo can jump. | 719-720 | By accident. Reading only, not tested | `editor/canvasGestures` |
| 39 | Swap exchanges the whole Cells, with transform and Fit Mode, then selects the Cell that now holds the Photo. | 714 | Spec F-CL-06 | `editor/canvasGestures`, `editor/projectChanges` |
| 40 | Rotate turns 90 degrees counterclockwise and centers the Photo. | 917 | Spec F-CL-04 | `editor/projectChanges` |
| 41 | The flip is applied before the rotation. So "Flip horizontal" on a Photo turned by 90 degrees looks like a vertical flip. | 519, 917 | Unknown, maybe a bug. Keep for parity | `drawing/drawSheet` |
| 42 | A tap on a Cell opens a collapsed Toolbar. | 700 | Reading: the tools must be visible | `editor/editorActions` |
| 43 | "Drag to move. Pinch to zoom." shows once in each browser. | 701 | Spec F-CL-01 | `editor/editorActions`, `storage/settings` |

## Geometry and drawing

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 44 | Drawing brings Offsets back inside their limits and changes the Project. See "The offset clamp" in ARCHITECTURE. | 503-506 | Spec F-CL-03: the Offset is always inside its limit. That drawing does it: unknown | `geometry/photoGeometry`, `drawing/sheetPreview` |
| 45 | A Cell that moves is clamped to its moving rect, with no Cover Rect. This can change the final Offset. | 541-542, 549 | By accident. Tested in Node | `drawing/sheetPreview` |
| 46 | Top and bottom Margin count in percent of the width. | 482 | Spec 4.6 says it. Reading: equal numbers give equal bands | `geometry/sheetGeometry` |
| 47 | The Offset Limit in Fit uses the absolute difference, so a small Photo can move inside its Cell. | 505 | Spec 15.5 (first spec) | `geometry/photoGeometry` |
| 48 | Align turns its direction around when the Photo is smaller than the Cell. | 897 | Reading: "left" must mean left in both cases | `geometry/photoGeometry` |
| 49 | Borderless Print draws the Sheet smaller, inside the Print Area, and fills the Bleed with more Photo or Background. | 487-498, 538-539 | Code: printers enlarge borderless prints a little and cut the rest | `geometry/sheetGeometry`, `drawing/drawSheet` |
| 50 | In Landscape, Borderless Print uses the larger value of each pair of edges. | 493 | Reading: we do not know which way the user turns the paper | `geometry/sheetGeometry` |
| 51 | The Cover Rect grows by the same amount on both opposite sides, also when only one touches the edge. | 484-485 | Reading: the Photo stays centered | `geometry/sheetGeometry` |
| 52 | Borderless Print changes the Preview and thumbnails too: edge Photos are drawn a little larger. | 484-485, 501 | Reading: the screen shows the same part of the Photo as the print | `geometry/sheetGeometry` |
| 53 | In Fit, the round corners are on the visible Photo, not on the Cell. | 516-518 | Reading | `drawing/drawSheet` |
| 54 | Photos are drawn on their own layer, so Adjustments do not change the Background. | 540, 550 | Spec 4.6 | `drawing/drawSheet` |
| 55 | Fully transparent pixels are skipped by the Adjustments. When all levels are 0, nothing is read. | 527, 531 | Reading: speed | `drawing/adjustPixels` |
| 56 | Many draw requests make one draw per animation frame. | 570 | Spec 8.1 | `drawing/sheetPreview` |
| 57 | After a size change the canvas is drawn at once, not in the next frame. | 573 | Reading: a canvas is empty after a size change, and it would flash | `drawing/sheetPreview` |
| 58 | The preview canvas is at most 1000 canvas pixels wide. | 572 | Spec 8.1: speed | `ui/SheetStage` |
| 59 | The Preview draws again when the fonts are ready. | 1103 | Unknown. A Sheet has no text | `editor/createEditor` |
| 60 | With reduced motion, Cell Animations and Crossfades end at once. Three things still move: the loading light, the marks of the Ruler, and the slowing motion of the Ruler after a quick release. | 510, 526, 542, 545 | Spec 4.14 | `drawing/motion` |
| 61 | A new move of a Cell replaces its fade, because both use one key. | 468, 541 | Unknown | `drawing/cellAnimations` |
| 62 | The Sheet Strip draws 60 ms after a Commit, a change of Sheet, or a new thumbnail. It does not draw during a running change, such as a Margin change. | 578-582, 626, 634 | Reading: many quick changes make one draw | `ui/SheetStrip` |

## Undo and saving

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 63 | A commit that changes nothing adds no History Step. It also starts no Autosave. | 626 | Spec F-HI-01 for the first part | `editor/editorStore` |
| 64 | The history keeps 80 steps. | 626 | Why 80: unknown | `editor/editorStore` |
| 65 | A new Layout and a Template are committed before the next draw clamps. So Undo and Redo bring back the Offset before the clamp. A later commit with no real change can then add one more step. A new Paper Size works the other way: it draws and clamps first, then commits. The order for each action is in ARCHITECTURE. | 626, 902, 976; 573, 887-889 | By accident. The last part is reading, not tested | `editor/editorStore` |
| 66 | The Current Sheet is part of a step. Undo can take the user to another Sheet. | 625, 627 | Spec 4.11 | `editor/editorStore` |
| 67 | Changing the Sheet starts an Autosave but makes no step. | 609 | Unknown | `editor/editorActions` |
| 68 | A new Sheet is committed first and shown after. So Redo of "Add sheet" stays on the Sheet before it. | 611 | Unknown. Reading only | `editor/editorActions` |
| 69 | Undo ends Photo Editing when the Selected Cell has no Photo any more. | 627 | Spec 4.11 | `editor/editorStore` |
| 70 | Autosave waits 500 ms and then reads the newest Project. A Drag that is still going on can be saved too. | 479 | Spec 4.12 gives the time but no reason. It also says that running changes are not saved: the code can save them | `storage/autosave` |
| 71 | A failed Autosave shows one Toast per page load. | 478-479 | Spec 4.12 | `storage/autosave` |
| 72 | Photo files are saved as `ArrayBuffer`. | 633 | Spec 8.3: files saved as `Blob` get lost on iOS | `storage/projectStorage` |
| 73 | At start, old `Blob` records are saved again as `ArrayBuffer`. A Photo with only a thumbnail gives a Toast after 800 ms. | 1100 | Spec 6.3. Why 800: unknown | `editor/createEditor`, `storage/projectStorage` |
| 74 | A Cell with a Photo that is not in storage becomes empty at start. | 1101 | Spec 4.12: the app must not break | `editor/createEditor` |
| 75 | The app shows an empty Project first, then loads the saved one. | 1098 | Reading: something to see at once | `editor/createEditor` |
| 76 | Reading an old Sheet Style fills in missing fields, copies `pad` to four sides, and turns unknown papers into 4×6. | 445 | Spec 6.3 | `storage/legacyFormat` |
| 77 | "Clear sheet" has its own Undo in the Toast. It works after a change of Sheet, but only if the Layout still has the same number of Cells. | 612-615 | Spec F-SH-04 | `editor/editorActions` |
| 78 | "Apply to all" with no change still tells the user, and it sets the Fit Mode for new Photos. | 694-698 | Reading | `editor/editorActions` |
| 79 | A new Layout keeps Photos in order and closes the holes between them. | 898-901 | Spec F-LY-03 | `domain/project` |
| 80 | The Layout list is not sorted again on the click that chooses a Layout. | 902 | Spec F-LY-03 says it. Reading: the list must not jump under the finger | `ui/ToolKeys` |

## Ruler and Number Pad

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 81 | A hold on plus or minus repeats after 400 ms, each 70 ms. The whole hold is one History Step. | 786-790 | Spec 4.9 | `ui/Ruler` |
| 82 | Buttons go to the next round value in the shown unit. | 755 | Spec 4.9 | `ui/Ruler` |
| 83 | Keyboard steps are committed after 400 ms, wheel steps after 300 ms. | 791, 811-812 | Spec 4.9: one History Step | `ui/Ruler` |
| 84 | A quick release goes on with a slowing motion. The speed comes from the last 90 ms. | 799-810 | Spec 4.9: like the iOS Photos app | `ui/Ruler` |
| 85 | A double tap within 300 ms goes back to the default. | 805 | Spec 4.9 | `ui/Ruler` |
| 86 | The needle holds at the Ruler Detent. Exact input (buttons, Number Pad) goes past it. In Zoom, the Snap still changes exact input: 103 becomes 100, 196 and 205 become 200. | 783, 807, 864 | Spec 4.9 for the hold. The rest: reading | `ui/Ruler` |
| 87 | The wheel listener of the Ruler is set with `onwheel` and stops scrolling. | 812 | Reading: in React it needs a manual listener too | `ui/Ruler` |
| 88 | The colors of the marks are read again when dark mode changes. | 742, 814 | Reading: a canvas does not follow CSS by itself | `ui/Ruler` |
| 89 | A tap outside the Number Pad closes it and does nothing else. It blocks the next `pointerup`, `mouseup`, `touchend`, and `click`, for 700 ms at most. | 776-779 | Spec 4.9: the tap must not press what is under the finger. Why 700: unknown | `ui/NumberPad` |
| 90 | The outside listener starts one `setTimeout` 0 later. | 779 | Reading: the tap that opens the pad must not close it | `ui/NumberPad` |
| 91 | The Number Pad catches keys before all other shortcuts. Escape brings the old value back with no History Step. | 771-775 | Spec 4.9 | `ui/NumberPad` |
| 92 | A typed value is shown on the Sheet at once and limited to the range, with no message. | 764 | Spec 4.9 | `ui/NumberPad` |

## Menus, dialogs, keyboard, layout

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 93 | Hold for Original ends on release, cancel, lost capture, blur, and window blur. | 873-874, 948 | Spec 15.3 (first spec): it must come back also when the finger leaves the button | `ui/HoldForOriginalButton` |
| 94 | Its button blocks the context menu and the iOS callout. | 874, 50 | Reading: a long press opens them | `ui/HoldForOriginalButton` |
| 95 | Escape closes one thing at a time: menu, Image Viewer, top Dialog, then the selection. | 947 | Reading | `editor/keyboardShortcuts` |
| 96 | `F` works only in Photo Editing, with no Dialog open, and not while typing. Undo keys do not work while typing. | 944-946 | Reading | `editor/keyboardShortcuts` |
| 97 | A menu closes before its action runs, and opening a menu stops the closing timer. | 930, 936 | Reading: "New project" opens a second menu in the same place | `ui/Menu` |
| 98 | A menu is measured while it is hidden, and then placed. It opens upward when there is no room below. | 930-931 | Reading | `ui/Menu` |
| 99 | Escape while renaming a Template does not close the Dialog. | 973 | Reading | `ui/TemplatesDialog` |
| 100 | A Toast stays 2.6 s, with an action 5 s. | 448 | Spec 4.15 | `ui/Toast` |
| 101 | Text fields use 16 CSS pixel text. | 293 | Spec 5.5: iOS zooms the page on smaller text | `styles.css` |
| 102 | The page height is `100svh`, with safe area insets. The canvas has `touch-action: none`. | 19, 30, 62 | Reading: phone browser bars, screen notch, and own gestures | `styles.css` |
| 103 | The Image Viewer allows the long-press menu of the browser. | 334, 399 | Spec 7.5: this is how a phone user saves the image | `ui/ImageViewer` |
| 104 | The Selection Highlight remembers where it was, also when the list was built again. | 451-458 | Code: it travels from the old choice to the new one | `ui/SelectionHighlight` |

## Tabs and Templates

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 115 | Photo Editing starts with the Zoom tool. Done, Escape, Undo, and a change of Sheet lead to the Layout tab, not to the Tab from before. | 606-607, 613, 627, 701-702 | Unknown | `editor/editorStore`, `editor/editorActions` |
| 116 | A Template with no transforms, such as both Built-in Templates, gives its Fit Mode to each Cell. A Cell that changes goes back to Zoom 1 and Offset 0. Rotation and flips stay. | 426, 428, 975 | Reading: Zoom and Offset mean something else in the other Fit Mode | `templates/applyTemplate` |

## Export

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 105 | Export decodes the saved Photo again at full size. It does not use the Preview Bitmap. | 1074-1076 | Spec 7.3 | `export/exportSheet` |
| 106 | A Photo that has only a thumbnail shows in thumbnails but is empty in the Preview and in the export. | 1075-1076 | Spec 4.12 lists it as a limit | `export/exportSheet` |
| 107 | "Save images" is ready only after all files are made. The tap opens the system share dialog with nothing to wait for. | 1004-1009 | Spec 7.5: the phone opens its share dialog only directly after a tap | `ui/ExportDialog` |
| 108 | A new prepare run stops the older one. | 1004-1006 | Reading | `ui/ExportDialog` |
| 109 | If the user closes the system share dialog, no message shows. | 1009 | Spec 7.5 | `export/saveFile` |
| 110 | Exported files are kept until the Sheet, its style, the Adjustments, the size, or the format changes. | 1001-1003 | Code | `editor/exportedFiles`, `ui/ExportDialog` |
| 111 | **Not kept.** The old code makes the cache key before the draw, and the draw can clamp an Offset. Then the key does not match, and the file is made again with the same pixels. The new code keeps the file under the clamped Sheet. | 1003, 1008 | By accident. Reading only, not tested | `editor/exportedFiles` |
| 112 | JPEG files get 300 or 600 dpi in their header. PNG files get none. | 1078-1079 | Spec 7.2 | `export/exportSheet` |
| 113 | File numbers count only the Sheets with Photos. | 990, 1012 | Spec 7.4 | `export/saveFile` |
| 114 | The Color Test Sheet uses the Adjustments of the template `print4`, also when the user edited it. | 1052, 1059 | Code: shows how the Brother template prints | `export/testSheets`, `ui/ExportDialog` |

## Easy to fix by accident

These look like mistakes. The parity tests compare with the old app, so keep them until parity is proven.

| # | Behavior | Lines | Why | Module |
|---|---|---|---|---|
| 117 | One press of an arrow key cannot leave 0 in Adjust or 100 % in Zoom. The Ruler Detent pulls the step back. Shift with an arrow key works. | 783, 811 | By accident | `ui/Ruler` |
| 118 | When a photo file cannot be opened, its Cell starts again with the default Fit Mode, no rotation, and no flips. Removing a Photo keeps the Fit Mode. | 656 | Unknown | `editor/editorActions` with `createCell()` |
| 119 | Exported JPEG files have quality 0.95. So do both test sheets. | 1050, 1068, 1077 | `specs/inlay/spec.html` has the number | `export/exportSheet`, `export/testSheets` |
| 120 | "Add photos" in the Photos tab on a full Sheet makes a new Sheet. It passes a Cell index past the last Cell. "Add photos" on the Stage starts at the first Cell. | 668, 884, 1092 | Reading: a full Sheet has no place | `ui/ToolPanel`, `photos/placePhotos` |
| 121 | A tap on a Tab ends Photo Editing, goes to that Tab, and opens a collapsed Toolbar. This is also true for the Tab that looks active. | 923 | Unknown | `ui/TabBar` |
| 122 | Deleting the only Sheet gives an empty Sheet with the same Layout. Deleting another one shows the Sheet before it. | 621 | Unknown | `editor/projectChanges` |
| 123 | Deleting a Sheet during Photo Editing clears the Selected Cell but keeps the mode. The top bar still shows "Photo" and "Done". | 621 | By accident | `editor/editorActions` |
| 124 | The slide animation of a Sheet runs only when the user goes to a Sheet, also after "Add sheet" and "Duplicate sheet". It does not run for Undo, "Move left", or a delete. So do not start it from a change of `currentSheetIndex`. | 607-611 | Unknown | `editor/editorActions`, `ui/SheetStage` |
| 125 | While Photos load, the open Photos tab does not show them one by one. They all show after the last one. | 652, 657-658 | By accident | `ui/ToolPanel` |

## Known bugs that parity keeps

The plan fixes bugs after parity, so the new app has them at first. The list is in the plan under "Later issues" and in step 6. Not in that list, found while reading:

- **A failed load can erase the saved Project** (1098-1103). An error while loading is caught with no message. Then the start code commits the empty Project, and 500 ms later Autosave writes it over the saved one. This is reading, not tested.
- **Offsets lost by animation and by thumbnails** (44 and 45 above).
- **Flip direction on turned Photos** (41 above).

## Not ported

Dead code in the old app. The user cannot reach it, or it does nothing.

| What | Lines |
|---|---|
| View mode: `setFocus`, `isView`, its listeners, `.focusHint`, `.focus` and `.vb` styles | 588-591, 604-606, 400, 219-254 |
| Haptics: `hap()` is empty. The spec stopped it after a test on an iPhone | 449 |
| Safe area line: `SAFE`, `guide`, `collage.guide` | 435, 464-465 |
| `deco()`, `warned`, `SIDES`, `short` of the Ruler, `DB.del` | 906, 877, 425, 853-864, 476 |
| Claude download function | 464, 1081-1082, 1104 |
| Colors by `data-theme`. Nothing in the app sets it | 17 |
