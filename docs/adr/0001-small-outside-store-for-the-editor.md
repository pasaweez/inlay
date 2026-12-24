---
status: accepted
date: 2026-12-24
---

# 0001. A small outside store for the editor

## Context

The canvas gestures and the draw loop read and change the Project between React renders. The app needs one place for that state. The choices were `useReducer`, or a plain object with listeners that React reads through `useSyncExternalStore`.

## Decision

The plain object with listeners. No state library.

## Why

From [the experiment](../../spikes/editor-store/README.md):

- It needs less code outside React: 27 lines, against 40 for `useReducer`. The reducer needs the same outside copy anyway.
- A 5 second drag makes 0 React commits, against 300.
- Offset clamps in the draw loop make 0 React commits, against 60 in 60 frames.
- Frame time does not separate the two. Both were level with the old app on a desktop computer.

## Consequences

- A selector must return the same value while the state is the same.
- A component that selects the whole `project` renders on each drag move. Review checks the selectors.
- Not tested: phones, Safari, Firefox, and a UI of full size. Measure again when the app is complete.
