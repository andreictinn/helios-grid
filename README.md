# Helios Grid

A single-screen 3×3 ancient Greek strategy idler built with **Vanilla HTML, CSS, and ES Modules** (zero build tools, GitHub Pages ready).

## Features
- **3×3 Adjacency Puzzle:** Place and remodel 6 ancient Greek buildings across Ages I–III (`Lumber Camp`, `Quarry`, `Temple`, `Aqueduct`, `Agora`, `Oracle`) with additive orthogonal synergies.
- **Colossus of Rhodes:** Progress through 3 monumental stages (**Pedestal → Bronze Frame → Sun Crown**) to unlock new Ages and win the run.
- **Live Synergy Previews:** Hover any tile or build option to highlight orthogonal synergies and inspect projected net rate deltas before building.
- **Inspire & Background Idle:** Click the selected tile (or press `Space`) to Inspire for burst output (3s cooldown per tile), with an optional `Idle: On/Off` toggle for background-tab progress.
- **Zero-Asset Web Audio SFX & Personal Bests:** Synthesized Web Audio sound effects with mute toggle and persistent fastest-time tracking in `localStorage`.

## Architecture
- `src/data.js` — Building definitions, costs, base rates, adjacency rules, and Colossus stages.
- `src/state.js` — Raw-fact-only state factory + `localStorage` save/load/reset & personal records.
- `src/sim.js` — Pure simulation logic (zero DOM or browser APIs); all tile rates and additive bonuses are recomputed fresh from `state.grid`.
- `src/art.js` — Building & Colossus artwork mapping.
- `src/audio.js` — Web Audio API synthesizer.
- `src/ui.js` — Single-screen Grepolis-inspired parchment, bronze, and Aegean UI renderer.
- `src/main.js` — `requestAnimationFrame` delta-time game loop with background-tab catch-up.
- `tests/sim.test.mjs` — Unit tests runnable via `node --test`.

## Run Locally & Test
```bash
# Run unit tests
node --test

# Serve locally (ES modules require HTTP)
python -m http.server 8000
# or
npx serve . -l 8000
```
Then open `http://localhost:8000`.
