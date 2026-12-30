# IoriRubric

IoriRubric is a lightweight, client-side 3D 3×3×3 twisty cube puzzle built around an intuitive keyboard control scheme mapped to the physical **QWE / ASD / ZXC** grid.

All gameplay runs entirely in the browser with no backend, accounts, or external API calls. Settings, Practice Mode progress, and Timed Mode personal bests are saved locally via `localStorage`.

---

## Features

- **Authoritative 3×3×3 Cube Simulation**: Exact integer grid coordinates and exact `SO(3, Z)` integer orientation matrices for all 26 exterior cubies. Visual 3D animations never drift or corrupt puzzle state.
- **Physical QWE / ASD / ZXC Control System**: View-relative outer layers, middle slices, front-face turns, and hold-`Alt` two-layer wide turns, plus 90° arrow-key whole-cube viewing rotations.
- **Interactive 3×3 Visual Guide**: Live keycap grid reacting to `Shift`, `Alt`, and `Alt+Shift`, pre-turn 3D layer highlight outlines, hover previews, interactive 5-step tutorial, full keyboard reference, and pointer/touch controls.
- **Practice & Timed Modes**: Unlimited undo/redo, move counter, scramble confirmation before discarding active progress, timer starting strictly on the first puzzle turn, assisted-solve tracking when undo/redo is used in Timed Mode, and unassisted personal bests.
- **Lightweight Three.js Rendering**: Shared rounded cubie and beveled sticker geometries, studio lighting, software-WebGL detection, and on-demand idle rendering suitable for integrated-graphics laptops.

---

## Quick Start

### Prerequisites

- Node.js 20+ and npm

### Install

```bash
npm install
```

### Development

```bash
npm run dev
```

Opens the Vite dev server on `http://localhost:3000`. Pass `?autostart=1` to skip the title screen directly into play.

### Run Automated Tests

```bash
npm test
```

### Typecheck & Production Build

```bash
npm run lint
npm run build
npm run preview
```

---

## Approved Keyboard Controls

All layer moves are relative to the **currently visible front face**.

### Horizontal Rows

| Shortcut | Action |
| --- | --- |
| `Q` | Upper row right |
| `E` | Upper row left |
| `A` | Middle row right |
| `D` | Middle row left |
| `Z` | Bottom row right |
| `C` | Bottom row left |

### Vertical Columns

| Shortcut | Action |
| --- | --- |
| `W` | Middle column down |
| `X` | Middle column up |
| `Shift + Q` | Left column down |
| `Shift + Z` | Left column up |
| `Shift + W` | Middle column down |
| `Shift + X` | Middle column up |
| `Shift + E` | Right column down |
| `Shift + C` | Right column up |

### Front Face

| Shortcut | Action |
| --- | --- |
| `S` | Front face clockwise |
| `Shift + S` | Front face anticlockwise |

### Wide Turns (Hold `Alt`)

| Shortcut | Action |
| --- | --- |
| `Alt + Q` | Top two rows right |
| `Alt + E` | Top two rows left |
| `Alt + Z` | Bottom two rows right |
| `Alt + C` | Bottom two rows left |
| `Alt + S` | Front two depth layers clockwise |
| `Alt + Shift + Q` | Left and middle columns down |
| `Alt + Shift + Z` | Left and middle columns up |
| `Alt + Shift + E` | Right and middle columns down |
| `Alt + Shift + C` | Right and middle columns up |
| `Alt + Shift + S` | Front two depth layers anticlockwise |

> Unassigned combinations (`Shift + A/D`, `Alt + A/D/W/X`, `Alt + Shift + A/D/W/X`) intentionally do nothing. On Windows, if the OS or browser intercepts `Alt` (menu focus) or `Alt+Shift` (input language switching), use the equivalent on-screen `Alt` / `Shift` buttons in the interactive guide or direct `Run` buttons in the Keyboard Reference panel.

### Whole-Cube View & Utility

| Shortcut | Action |
| --- | --- |
| `Left Arrow` | Rotate whole cube view left 90° |
| `Right Arrow` | Rotate whole cube view right 90° |
| `Up Arrow` | Rotate whole cube view upward 90° |
| `Down Arrow` | Rotate whole cube view downward 90° |
| `Ctrl + Z` | Undo move |
| `Ctrl + Y` | Redo move |
| `Space` | New scramble (prompts if a solve is in progress) |

---

## Project Structure

```text
src/
  engine/          # Pure TypeScript cube math, state, controls, session & audio (zero React/Three.js)
    math.ts        # Exact integer vectors & SO(3, Z) rotation matrices
    cube.ts        # 3x3x3 cube state, legal turns, scrambles, solved & integrity checks
    controls.ts    # Approved QWE/ASD/ZXC mappings & view-relative move projection
    gameSession.ts # Practice/Timed modes, timer, undo/redo, PBs & localStorage persistence
    audio.ts       # Optional procedural Web Audio effects (muted by default)
    cube.test.ts   # Automated cube invariant tests
    controls.test.ts # Automated shortcut, 24-orientation, session & persistence tests
  renderer/
    CubeScene.ts   # Lightweight Three.js 3D cube renderer, highlight outlines & animation queue
  components/      # Modular React HUD, interactive 3x3 guide, tutorial & modal components
  App.tsx          # Game shell, keyboard listeners & WebGL mount lifecycle
```
