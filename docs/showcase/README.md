# Showcase

This folder holds the pictures and the clip of the main README. When the app looks different, make them again:

```sh
cd tests/parity
pnpm install-browsers
node scripts/record-showcase.ts
```

The script needs `ffmpeg` and opens the live app. It records the steps in the app, then `print-story.html` adds the captions, the loose photos, and the printer. To record a local one, add its address, such as `node scripts/record-showcase.ts http://127.0.0.1:4173/`.

## Photos

Jebulon published all four on Wikimedia Commons under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The copies here are from 2026-12-24. They are 1600 px on the long side and hold no camera or location data.

| File | Source |
|---|---|
| `trip-komos-bay-crete.jpg` | [Komos site baie Crète](https://commons.wikimedia.org/wiki/File:Komos_site_baie_Cr%C3%A8te.jpg) |
| `trip-landscape-mountains-phaistos.jpg` | [Landscape mountains Phaistos](https://commons.wikimedia.org/wiki/File:Landscape_mountains_Phaistos.jpg) |
| `trip-rocks-and-sea-karystos-euboea-greece.jpg` | [Rocks and sea Karystos Euboea Greece](https://commons.wikimedia.org/wiki/File:Rocks_and_sea_Karystos_Euboea_Greece.jpg) |
| `trip-rocks-in-karystos-euboea-greece.jpg` | [Rocks in Karystos Euboea Greece](https://commons.wikimedia.org/wiki/File:Rocks_in_Karystos_Euboea_Greece.jpg) |
