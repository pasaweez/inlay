# Inlay

A free photo collage web app. Put photos on a sheet, place each one exactly, and export at print size.

No account, no watermark, no ads. Your photos stay in your browser.

Status: the app (v5.9) started as a Claude artifact. It is now built in public here.

## Run it

```sh
pnpm install
pnpm --filter @inlay/web dev
```

`index.html` in the root is the old one-file app. The tests compare the new app with it.

## Known problems

- The margin − and + buttons are wrong on sheets that are not 4×6.
- The Photos tab cannot select a slot.
- It does not work offline yet. It needs a manifest, app icons, and a service worker.

## Files

| Path | What |
|---|---|
| `apps/web/` | The app: React, TypeScript, Tailwind |
| `tests/parity/` | Tests that compare the new app with the old one |
| `index.html` | The old app (v5.9) in one file |
| `specs/inlay/spec.html` | Product spec 1.2 (Thai) |
| `specs/inlay/spec-v1.md` | First spec, with the design history (Thai) |
| `specs/inlay/style-preview.html` | Early style preview |

The public spec leaves out sections 9.8 to 9.11 and risks R1 to R4. They cover domains, the brand, and marketing.

## License

[MIT](LICENSE)
