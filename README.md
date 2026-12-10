# عالم الأحرف — Alam Al-Ahruf

A 3D Arabic-letters adventure game (single static page, no trackers, no network calls at runtime).
Play: https://lazyawk.github.io/alam-al-ahruf/

- Works offline after the first load (service worker) and in landscape on Android tablets and on desktop.
- Progress is saved in the browser's `localStorage` only; nothing is sent anywhere.
- `source/game.canvas.tsx` is the game source, `source/build.mjs` bundles it into `game.js` (esbuild + React).
