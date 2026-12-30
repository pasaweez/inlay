# Inlay

Put each photo where you want it on the sheet, then print it at 4×6.

Inlay is a free photo collage app that runs in the browser. It needs no account and adds no watermark or ads. It never uploads your photos.

**[Open Inlay](https://inlay.helix-code-labs.com)**

<p align="center">
  <a href="https://inlay.helix-code-labs.com"><img src="docs/showcase/print-a-sheet.gif" width="300" alt="Four loose photos from a trip move onto one sheet in Inlay on a phone. The user drags one photo, taps Export, and saves the file. The sheet comes out of a printer and ends as a 4 by 6 inch print."></a>
</p>

The steps in the app are real. The printer is a drawing, and the sheet that comes out is the file that Inlay saved.

## What you can do

- **Place each photo.** Drag, zoom, turn, or flip it. Guide lines appear when it reaches the center or an edge.
- **Set the frame in millimeters.** Drag a ruler for the margin, the spacing, or the corners, or type the number.
- **Choose the paper.** Inlay has 4×6, 5×7, 6×8, 8×10, and 6×6 inch, A4, and a 9:16 story.
- **Plan for borderless print on 4×6.** Print the test sheet, measure what your printer cuts off, and enter it. Inlay then shrinks the sheet to fit, so your margins stay even.
- **Adjust light and color.** One setting changes all photos together.
- **Save the result.** Download a sheet as JPG or PNG, or all sheets as a ZIP.

Inlay works on phones and computers, and follows the light or dark mode of your device. The clip above shows it on a phone. This is the same app on a computer.

<a href="https://inlay.helix-code-labs.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/editor-dark.jpg">
    <img src="docs/showcase/editor-light.jpg" alt="Inlay with a finished sheet of four landscape photos on the left, and the list of layouts on the right.">
  </picture>
</a>

## Known problems

- You cannot select a slot in the Photos tab.
- Inlay does not work offline. It still needs a manifest, app icons, and a service worker.

## Run it

```sh
pnpm install
pnpm --filter @inlay/web dev
```

`index.html` in the root is the old one-file app. The tests compare the new app with it.

## Files

| Path | What |
|---|---|
| `apps/web/` | The app, in React, TypeScript, and Tailwind |
| `tests/parity/` | Tests that compare the new app with the old one |
| `docs/showcase/` | The pictures on this page, and where the photos come from |
| `index.html` | The old app (v5.9) in one file |
| `specs/inlay/spec.html` | Product spec 1.2 (Thai) |
| `specs/inlay/spec-v1.md` | First spec, with the design history (Thai) |
| `specs/inlay/style-preview.html` | Early style preview |

The public spec leaves out sections 9.8 to 9.11 and risks R1 to R4. They cover domains, the brand, and marketing.

## License

[MIT](LICENSE). The sample photos are [CC0](docs/showcase/README.md).
