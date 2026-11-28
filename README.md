# New House — Walkthrough

A browser walkthrough of a house in Los Reyes. Walk the rooms, drive the streets, fly the helicopter southwest to the Pacific, and collect the gold souvenirs. The neighborhood comes from OpenStreetMap. The house, cars, coast, and sky are built in Three.js, with no image assets.

## Run

```bash
npm install
npm run dev
```

Vite prints a local URL. `npm run build` writes `dist/`. `npm run preview` serves that folder. `npm run smoke` builds, then checks the preview page and its script both respond.

The start card lists the keyboard and touch controls. Click **Enter the house** (or tap it) before walking. Sound starts on the first click or key press.

## Map

`src/map.json` is generated and committed, so a normal build does not call Overpass.

```bash
node scripts/build-map.mjs
```

`MAP_CACHE=dir node scripts/build-map.mjs` reuses raw Overpass responses stored in that directory. Map data © OpenStreetMap contributors (ODbL). Sound effects are from freesound.org (CC0); the credit line on the start card names both.

## Deploy

Pushes to `main` build with Vite and deploy `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). The smoke check runs in that workflow after the build.
