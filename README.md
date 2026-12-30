# IoriRubric

IoriRubric is a lightweight, client-side 3D 3×3×3 twisty cube puzzle built around the physical **QWE / ASD / ZXC** keyboard grid, featuring two selectable control systems: **Classic Mode** (single-key + Shift/Alt modifiers) and **Manual Mode** (sequential two-key grid movements).

All gameplay runs entirely in the browser with no backend, accounts, or external API calls. Control mode selection, settings, Practice Mode progress, and separate Timed Mode personal bests for Classic and Manual Mode are saved locally via `localStorage`.

---

## Features

- **Authoritative 3×3×3 Cube Simulation**: Exact integer grid coordinates and exact `SO(3, Z)` integer orientation matrices for all 26 exterior cubies. Visual 3D animations never drift or corrupt puzzle state.
- **Dual Control Systems (Classic & Manual)**:
  - **Classic Mode**: Single-key QWE/ASD/ZXC turns with `Shift` for vertical columns and held `Alt` for two-layer wide turns.
  - **Manual Mode**: Treat the QWE/ASD/ZXC grid as the visible front face—select a starting key, then press a destination key sequentially to pull that row, column, or face (no `Shift` needed; hold `Alt` throughout both keys for two-layer wide turns).
- **Interactive 3×3 Visual Guide & 3D Feedback**: Live keycap grid with selected-position highlights on both the guide and the 3D cube front face, valid destination arrows, hover layer previews, interactive 5-step tutorials for both Classic and Manual Mode, a tabbed Controls Reference, and mouse/touch buttons.
- **Practice & Timed Modes (Separate Records)**: Either gameplay mode works with either control system. Includes unlimited undo/redo, move counter (one completed two-key sequence = 1 move), timer starting strictly on the first completed turn (never on the first Manual selection key), `Esc` cancel-before-pause safety, assisted-solve tracking, and separate unassisted personal bests for Classic Mode and Manual Mode.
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

## Classic Mode Controls

All layer moves are relative to the **currently visible front face**.

### Horizontal Rows

| Shortcut | Action |
| --- | --- |
| `Q` / `E` | Upper row right / left |
| `A` / `D` | Middle row right / left |
| `Z` / `C` | Bottom row right / left |

### Vertical Columns

| Shortcut | Action |
| --- | --- |
| `W` / `X` | Middle column down / up |
| `Shift + Q` / `Shift + Z` | Left column down / up |
| `Shift + W` / `Shift + X` | Middle column down / up |
| `Shift + E` / `Shift + C` | Right column down / up |

### Front Face

| Shortcut | Action |
| --- | --- |
| `S` | Front face clockwise |
| `Shift + S` | Front face anticlockwise |

### Wide Turns (Hold `Alt`)

| Shortcut | Action |
| --- | --- |
| `Alt + Q` / `Alt + E` | Top two rows right / left |
| `Alt + Z` / `Alt + C` | Bottom two rows right / left |
| `Alt + S` | Front two depth layers clockwise |
| `Alt + Shift + Q` / `Alt + Shift + Z` | Left and middle columns down / up |
| `Alt + Shift + E` / `Alt + Shift + C` | Right and middle columns down / up |
| `Alt + Shift + S` | Front two depth layers anticlockwise |

---

## Manual Mode Controls (Two-Key Sequential)

Press the **first key** to select a starting position on the visible front face, then press the **second key** sequentially to execute one legal turn toward that position. No `Shift` is required.

### Single-Layer Sequences

| Sequence | Action |
| --- | --- |
| `Q → E` / `E → Q` | Top row right / left |
| `A → D` / `D → A` | Middle row right / left |
| `Z → C` / `C → Z` | Bottom row right / left |
| `Q → Z` / `Z → Q` | Left column down / up |
| `W → X` / `X → W` | Middle column down / up |
| `E → C` / `C → E` | Right column down / up |
| `S → E` / `S → Q` | Front face clockwise / anticlockwise |

### Two-Layer Wide Sequences (Hold `Alt` Throughout Both Keys)

| Sequence | Action |
| --- | --- |
| `Alt + Q → E` / `Alt + E → Q` | Top two rows right / left |
| `Alt + Z → C` / `Alt + C → Z` | Bottom two rows right / left |
| `Alt + Q → Z` / `Alt + Z → Q` | Left and middle columns down / up |
| `Alt + E → C` / `Alt + C → E` | Right and middle columns down / up |
| `Alt + S → E` / `Alt + S → Q` | Front two depth layers clockwise / anticlockwise |

### Manual Mode Input Safety

- Unspecified combinations do nothing; invalid or repeated second keys cancel the pending selection without altering cube state, move count, or timer.
- Releasing `Alt` before completing a wide sequence cancels it cleanly rather than silently running a single-layer turn.
- OS key repeats are ignored; two separate physical key presses are required.
- `Esc` cancels any pending selection first before opening the pause menu.
- Pending selection automatically clears on mode change, view rotation, focus/visibility loss, modal open, undo, redo, reset, or scramble.

> **Windows `Alt` / `Alt+Shift` Note**: On Windows, the browser or OS may intercept `Alt` (menu focus) or `Alt+Shift` (input language switching). IoriRubric preserves the exact approved shortcuts and provides equivalent on-screen `Alt` / `Shift` buttons in the interactive guide and direct `Run` buttons in the Controls Reference modal.

---

## Native Mouse Controls (Both Classic & Manual Modes)

Direct 3D mouse manipulation works seamlessly alongside the keyboard in both Classic Mode and Manual Mode without requiring a separate mode:

| Gesture | Action |
| --- | --- |
| `Left-Drag Sticker` | Turn that sticker's row or column 90° (works on front, top, and side faces) |
| `Right-Drag Face` | Rotate a visible face clockwise or anticlockwise around its projected center |
| `Alt + Left-Drag` | Wide two-layer turn on outer rows or columns (ambiguous middle layers do nothing) |
| `Alt + Right-Drag` | Rotate a visible face and its adjacent inner layer together |
| `Shift + Left-Drag` | Smoothly rotate the whole cube view and snap to 90° on release (view only; never alters moves or timer) |
| `Esc` / focus loss / modifier release | Safely cancel an incomplete drag without altering the cube |

- The browser context menu is suppressed only inside the 3D cube interaction area.
- Starting a mouse gesture in Manual Mode automatically cancels any pending two-key sequence so keyboard and mouse inputs never conflict.
- Each completed mouse turn (including wide turns) counts as **1 move**, starts the Timed Mode timer only on completion, and supports undo, redo, solved detection, and personal-best tracking for whichever control mode is active.

---

## Shared View & Utility Controls

| Shortcut | Action |
| --- | --- |
| `Left / Right Arrow` | Rotate whole cube view left / right 90° (view only) |
| `Up / Down Arrow` | Rotate whole cube view up / down 90° (view only) |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo move |
| `Space` | New scramble (confirms before discarding active progress) |
| `Esc` | Cancel active mouse drag, pending Manual selection, close dialog, or pause |

---

## Project Structure

```text
src/
  engine/             # Pure TypeScript cube math, controls, session & audio (zero React/Three.js)
    math.ts           # Exact integer vectors & SO(3, Z) rotation matrices
    cube.ts           # 3x3x3 cube state, legal turns, scrambles, solved & integrity checks
    controls.ts       # Classic QWE/ASD/ZXC mappings, shared key decoder & view-relative projection
    manualControls.ts # Manual Mode two-key state machine, Alt-release safety & guide descriptors
    mouseControls.ts  # Pure raycast layer drag, angular face rotation, Alt wide & Shift view snap math
    gameSession.ts    # Practice/Timed modes, timer pause/resume, undo/redo, separate PBs & V1->V2 storage
    audio.ts          # Optional procedural Web Audio effects (muted by default)
    cube.test.ts      # Automated cube invariant tests
    controls.test.ts  # Automated Classic shortcut, 24-orientation, session & persistence tests
    manualControls.test.ts # Exhaustive Manual sequence, safety, timer & V1 migration tests
    mouseControls.test.ts  # Automated mouse layer, face, wide, Shift-view & 24-orientation tests
  renderer/
    CubeScene.ts      # Lightweight Three.js 3D cube renderer, proxy raycasting, highlights & animation queue
  components/         # Modular React HUD, interactive 3x3 guide, drag indicator, tutorials & modals
  App.tsx             # Game shell, keyboard/mouse listeners & WebGL mount lifecycle
```
