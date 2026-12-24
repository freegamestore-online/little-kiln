# Little Kiln

A free pottery game on FreeGameStore: shape, fire, paint and keep pots.

- Live: `little-kiln.freegamestore.online`
- Dev: `pnpm install && pnpm dev`
- Build: `pnpm build`
- Deploy: `git push origin main` (auto-deploys to R2 via GitHub Actions)

Free, MIT-licensed. For platform conventions, read
https://freegamestore.online/skills.md
before writing or changing anything.

## Where things are (`web/src`)
- `game/studio.ts`: the `Studio` class. Phases (`shape`, `kiln`, `cool`, `paint`, `done`, `view`), gestures, render loop, undo, saving. React reads `studio.snap`.
- `game/shape.ts`: the clay profile (radii from foot to rim) and how hands, finger and sponge change it; order match score.
- `game/mesh.ts`, `game/camera.ts`: the 3D pot, handles, and finding the spot under a finger.
- `game/renderer.ts`, `game/shaders.ts`: WebGL 1 drawing of the room, wheel, kiln and pot.
- `game/paint.ts`: paint operations drawn to a texture. A pot is saved as its profile plus this list, never as a picture.
- `game/catalog.ts`: glazes, clays, finishes, stamps and bands with their prices. Add to the end: saved pots refer to items by position.
- `game/orders.ts`: customers, pot forms, the pot of the day and scoring. Every order must be possible with free items.
- `game/store.ts`: the save (`little-kiln-v1` in localStorage), checked when read.
- `game/photo.ts`: shelf pictures and the share card. `game/audio.ts`: all sound is made in code.
- `ui/`: buttons, tool panels and the orders and shelf sheets.

## Styling
- Tailwind 4 on tokens (ADR-001): `bg-panel`, `bg-paper`, `text-ink`, `text-muted`, `border-line`, `text-accent`, `text-danger`.
- `index.css` holds tokens, `@source`, `@theme inline` and base rules only. No feature classes.
- No inline `style={{}}` unless the value is computed at runtime; comment it `dynamic`.
- Floating UI (menus, dialogs, results) uses an opaque surface: `bg-panel`.
- Never inject CSS from JS. Canvas/WebGL drawing is exempt.
- `--bg` stays only for the brand-tokens check. Don't use `--surface`, `--border`, `--glass`, `--dock`, `--error`.
- `pnpm build` runs `scripts/check-styling.mjs` and fails on a regression.
