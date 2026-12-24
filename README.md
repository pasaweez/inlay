# Inlay

A free photo collage web app. Put photos on a sheet, place each one exactly, and export at print size.

No account, no watermark, no ads. Your photos stay in your browser.

Status: the app (v5.9) started as a Claude artifact. It is now built in public here.

## Run it

Open `index.html` in a browser. There is no build step. Fonts, icons, and JSZip load from public CDNs, so the first load needs a network.

## Known problems

- **Save file** works only inside Claude. In a normal browser, use **Open image** and save from there.
- **Save file** can export a blank sheet.
- The margin − and + buttons are wrong on sheets that are not 4×6.
- The Photos tab cannot select a slot.
- It does not work offline yet. It needs a manifest, app icons, and a service worker.

## Files

| Path | What |
|---|---|
| `index.html` | The whole app: HTML, CSS, and JavaScript |
| `specs/inlay/spec.html` | Product spec 1.2 (Thai) |
| `specs/inlay/spec-v1.md` | First spec, with the design history (Thai) |
| `specs/inlay/style-preview.html` | Early style preview |

The public spec leaves out sections 9.8 to 9.11 and risks R1 to R4. They cover domains, the brand, and marketing.

## License

[MIT](LICENSE)
