# Inlay

Put every photo exactly where you want it, then print it at 4×6.

A free photo collage app for the browser. No account, no watermark, no ads. Your photos stay on your device.

**[Open Inlay](https://inlay.helix-code-labs.com)**

<a href="https://inlay.helix-code-labs.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/editor-dark.jpg">
    <img src="docs/showcase/editor-light.jpg" alt="Inlay with a finished sheet of four landscape photos on the left, and the list of layouts on the right.">
  </picture>
</a>

## What you can do

- **Place each photo.** Drag, zoom, turn, and flip. Guide lines show the center and the edges.
- **Set the frame in millimeters.** Margin, spacing, and corners have rulers.
- **Choose the paper.** 4×6, 5×7, 6×8, 8×10, and 6×6 inch, A4, and a 9:16 story.
- **Plan for borderless print on 4×6.** Print the test sheet and measure what your printer cuts off. Inlay then keeps your margins even.
- **Adjust the light and color** of all photos together.
- **Save** a JPG or PNG, or all sheets as a ZIP.

It works on phones and computers, in light and dark mode.

<p align="center">
  <img src="docs/showcase/place-photos.gif" width="300" alt="On a phone: choose another layout, make the space between the photos wider and smaller in millimeters, then drag a photo until a guide line shows that it is in the center.">
</p>

## Known problems

- The margin − and + buttons are wrong on sheets that are not 4×6.
- The Photos tab cannot select a slot.
- It does not work offline yet. It needs a manifest, app icons, and a service worker.

## Run it

```sh
pnpm install
pnpm --filter @inlay/web dev
```

`index.html` in the root is the old one-file app. The tests compare the new app with it.

## Files

| Path | What |
|---|---|
| `apps/web/` | The app: React, TypeScript, Tailwind |
| `tests/parity/` | Tests that compare the new app with the old one |
| `docs/showcase/` | The pictures on this page, and where the photos come from |
| `index.html` | The old app (v5.9) in one file |
| `specs/inlay/spec.html` | Product spec 1.2 (Thai) |
| `specs/inlay/spec-v1.md` | First spec, with the design history (Thai) |
| `specs/inlay/style-preview.html` | Early style preview |

The public spec leaves out sections 9.8 to 9.11 and risks R1 to R4. They cover domains, the brand, and marketing.

## License

[MIT](LICENSE). The sample photos are [CC0](docs/showcase/README.md).
