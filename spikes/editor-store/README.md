# Editor store experiment

## Question

`useReducer`, or a small outside store with `useSyncExternalStore`, behind the same `EditorStore` interface? Decision: [ADR 0001](../../docs/adr/0001-small-outside-store-for-the-editor.md).

## Rules, fixed before the first run

- **Simpler** (from `docs/ARCHITECTURE.md`): A (`useReducer`) is simpler when it needs no more code outside React than B (outside store). Count the lines of the store, the hook, and the wrapper: non-blank, non-comment lines after Prettier. Code that both options share is counted once, apart.
- **Slower** (from `docs/ARCHITECTURE.md`): the median of the 95th percentile frame time over five runs is above the highest of the five runs of the old app. Values are rounded to 0.1 ms. The drag and the zoom are judged apart.
- **Choose**: the simpler one, unless it is slower than the old app.
- **Disturbed run**: a 2 s idle frame probe runs before and after each run. A round (old, A, B) is disturbed when a probe has a 95th percentile above 20 ms, or the 1 minute load average is above 16 (2 per core). A disturbed round runs again. At most 5 repeats. Rejected rounds stay in the result file.

## Recommendation

**B, the small outside store.** How sure: high for the line count and the commit counts. Low for frame time: this scene cannot tell the three apart.

- A is not simpler by the fixed rule: 40 lines outside React against 27 (70 against 36 in total). `getState()` and `subscribe()` must work between renders, so A needs the whole outside store and then a root component and a context on top.
- B is not slower than the old app by the fixed rule.
- A renders React on every pointer move of a drag (300 commits in 5 s, all four parts). B renders none.
- A renders React on every frame where the draw loop clamps (60 of 60). B renders none. ARCHITECTURE asks to check exactly this.
- With plain context, A cannot keep the promise of `useEditorState`: render again only when the selected value changes.

## Results

Medians of 5 runs, 5 s each, with the lowest and highest run for the frame times. All frame times are in milliseconds.

| | Old app | A, `useReducer` | B, outside store |
|---|---|---|---|
| Drag: frame time, median | 16.7 | 16.7 | 16.7 |
| Drag: frame time, 95th percentile | 16.8 (16.7–16.8) | 16.8 (16.7–16.8) | 16.7 (16.7–16.8) |
| Zoom: frame time, median | 16.7 | 16.7 | 16.7 |
| Zoom: frame time, 95th percentile | 16.7 (16.7–16.8) | 16.8 (16.7–16.8) | 16.7 (16.7–16.8) |
| Long tasks, drag and zoom | 0 | 0 | 0 |
| Drag: React commits for 300 pointer moves | - | 300 | 0 |
| Zoom: React commits for about 298 pointer moves | - | 298 | 285 |
| Drag: main thread script, ms in 5 s | 1126 | 1183 | 1166 |
| Zoom: main thread script, ms in 5 s | 1126 | 1190 | 1182 |
| CPU 4x slower, drag: 95th percentile | 16.7 | 16.8 | 16.8 |
| CPU 4x slower, zoom: 95th percentile | 16.7 | 16.8 | 16.7 |
| CPU 4x slower, drag: script, ms | 3067 | 3094 | 3067 |
| CPU 4x slower, zoom: script, ms | 2585 | 2941 | 2973 |
| CPU 4x slower, drag: pointer moves received | 290 | 291 | 293 |
| CPU 4x slower, zoom: pointer moves received | 245 | 265 | 276 |
| CPU 4x slower, drag: script ms for each move | 10.6 | 10.8 | 10.6 |
| CPU 4x slower, zoom: script ms for each move | 10.7 | 11.1 | 10.8 |

| Lines of code | A | B |
|---|---|---|
| Outside React | 40 | 27 |
| Inside React (root, context, hook) | 30 | 9 |
| Total | 70 | 36 |
| Shared by both (`core.ts`) | 126 | 126 |

| Check | A | B |
|---|---|---|
| Strict Mode (development build): History Steps at start, after a drag, after a zoom | 1, 2, 3 | 1, 2, 3 |
| 60 redraws with no change: React commits | 0 | 0 |
| 60 frames with moving Cell rects: clamp writes, React commits, History Steps added | 60, 60, 0 | 60, 0, 0 |
| `getState()` right after each change in a drag and a zoom: old values | 0 | 0 |
| Reads where React had not yet rendered that change | all | not measured |

The Strict Mode check had the double calls on: each part that rendered was called twice for each commit. The last row shows why A needs the outside copy.

## Setup

- Chromium 161 (Playwright 1.66.1, headless), macOS, 8 cores, window 1280 × 800, device pixel ratio 1.
- Canvas 425 × 638 in all three apps, taken from the old app.
- Grid of 4 on 4×6, 4 Photos of 1500 × 1000 photo pixels, two Sheets (the second has the same Photos; its first Cell is at Zoom 1 in the old app and at Zoom 2 in A and B), all Adjustments 0, first Cell selected at Zoom 2.
- Browser mouse input, about 60 moves each second (the driver waits for each move). The drag goes past the Offset Limit. The zoom goes between 110 % and 490 %.
- Frame times: production build. Commits: a second set of 5 runs with the profiling build. Strict Mode: the development server.
- Order of old, A, B changes in each round. Load average during the timed runs: 2.4 to 5.6. No round was disturbed.

```sh
pnpm install --ignore-workspace
pnpm exec playwright install chromium
pnpm build
pnpm lines && pnpm check
node run/measure.mjs timing
node run/measure.mjs commits
node run/measure.mjs throttled
```

Files: `src/store/` has the two options. `src/engine.ts` and `src/ui.tsx` are the same for both. `results/` has each run.

## What could prove this wrong

- **Frame time says little.** Every app has a median of 16.7 ms (60 frames per second), also with a 4x slower CPU. But the driver waits for each move, so a slower page gets less input: in the 4x zoom the medians fell from about 298 moves to 245–276. So the 4x run is weak proof that no option is slower. A heavier UI, a slow phone, or a 120 Hz screen could show a cost that this run does not.
- **4x zoom script time is higher for A and B than for the old app** (2941 and 2973 ms against 2585, above the old app's highest run of 2698). Most of the gap is that the old app received fewer moves: for each move it is 10.7, 11.1, and 10.8 ms. The "slower" rule uses frame time, so this does not change the pick.
- **Script time does not separate A and B.** The differences are inside the run-to-run spread. So the cost of A's extra commits is small in this small UI. The real UI is larger.
- **Zoom is nearly a tie.** B also commits on most moves there, because the Ruler and the Zoom key show the value.
- **A could render less** with split contexts or `memo`. That adds code to A, so it does not change "simpler". It still commits on each change. (Not measured.)
- **React docs prefer built-in state** when possible, and say `useSyncExternalStore` is mostly for code outside React ([docs](https://react.dev/reference/react/useSyncExternalStore)). Here the gestures and the draw loop are that code.

## Costs of B to keep in mind

- A selector must return the same value while the state is the same. A new object on each call makes an error or a loop.
- A store change cannot be a non-blocking Transition (React docs, same page).
- A component that selects `project` renders on every drag move. Review must check the selectors.

## One trap found in A (from reading the code, not tested)

If React runs the store's change a second time, it makes other Sheet objects than the outside copy. `applyClampedSheet()` compares objects, so it would then drop clamps. So the wrapper runs each change once and gives React the result.

## Limits

- The spike has much less UI and drawing than the old app: only Grid of 4, no rotation, flips, corner radius, or Borderless Print. So "not slower than the old app" is weak proof. A against B is the fair pair.
- Headless Chromium on a desktop Mac. No phone, no Safari, no Firefox.
- The line count is for this small version of each option. Without import lines and interface blocks it is 28 against 20 outside React, so the order stays.
- Changed after trial runs, before the counted runs: the Ruler was outside the window, and both pointer paths ended at their start. A wait for low machine load was added before the runs. The rules did not change.
