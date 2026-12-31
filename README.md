# IoriRubric

IoriRubric is a lightweight, client-side 3D 3×3×3 twisty cube puzzle built around the physical **QWE / ASD / ZXC** keyboard grid, featuring two selectable control systems: **Classic Mode** (single-key + Shift/Alt modifiers) and **Manual Mode** (sequential two-key grid movements).

All gameplay runs entirely in the browser with no backend, accounts, or external API calls. Control mode selection, settings, Practice Mode progress, and separate Timed Mode personal bests for Classic and Manual Mode are saved locally via `localStorage`.

---

## Features

- **Authoritative 3×3×3 Cube Simulation**: Exact integer grid coordinates and exact `SO(3, Z)` integer orientation matrices for all 26 exterior cubies. Visual 3D animations never drift or corrupt puzzle state.
- **Dual Control Systems (Classic & Manual)**:
  - **Classic Mode**: Single-key QWE/ASD/ZXC turns with `Shift` for vertical columns and held `Alt` for two-layer wide turns.
  - **Manual Mode**: Treat the QWE/ASD/ZXC grid as the visible front face—select a starting key, then press a destination key sequentially to pull that row, column, or face (no `Shift` needed; hold `Alt` throughout both keys for two-layer wide turns).
- **Direct manipulation** works in both modes. Drag a layer with a mouse or one finger and release at 45° or farther to complete a quarter-turn. Use Shift-drag or two fingers for the view.
- **Cube Collection** includes the original design and five speedcube-inspired models. Preview the current puzzle in 3D and change its appearance at any time.
- **Interactive 3×3 Visual Guide & 3D Feedback**: Live keycap grid with selected-position highlights on both the guide and the 3D cube front face, valid destination arrows, hover layer previews, interactive 5-step tutorials for both Classic and Manual Mode, a tabbed Controls Reference, and mouse/touch buttons.
- **Practice & Timed Modes (Separate Records)**: Either gameplay mode works with either control system. Includes unlimited undo/redo, move counter (one completed two-key sequence = 1 move), timer starting strictly on the first completed turn (never on the first Manual selection key), `Esc` cancel-before-pause safety, assisted-solve tracking, and separate unassisted personal bests for Classic Mode and Manual Mode.
- **Lightweight Three.js Rendering**: Shared rounded cubie and beveled sticker geometries, studio lighting, software-WebGL detection, and on-demand idle rendering suitable for integrated-graphics laptops.

---

## Quick Start

### Prerequisites

- Node.js 22.12+ and npm. The cloud verification used Node.js 24.

### Install

```bash
npm install
```

If npm reports a Vite and esbuild peer conflict, use `npm install --legacy-peer-deps --no-package-lock` with the existing dependency versions.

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

## Mouse and touch in Classic and Manual

Start on a visible piece. Drag along one of its two directions. The chosen layer follows your movement and the rest of the cube stays still. Reverse the drag to wind back through the starting position. The angle indicator shows progress.

| Gesture | Action |
| --- | --- |
| Left drag or one finger | Turn a row, column or slice on the front, top or side |
| Right drag around a face center | Spin that face clockwise or counterclockwise |
| Hold `Alt` or tap **Wide** before dragging | Turn an outer layer together with the middle, or use right drag for a wide face turn |
| `Shift` + left drag or two fingers moving together | Rotate the view, including when the second finger joins a layer drag |
| `Esc`, focus loss, interrupted pointer or early modifier release | Cancel the gesture |

A layer settles back below 45°. From 45° onward it aligns to 90° and counts once, including a wide turn. Each drag completes at most one quarter-turn. A middle slice has no unambiguous wide direction. **Wide** stays available with the guide collapsed. Tap again to turn it off.

A new gesture clears any pending Manual selection. A second finger cancels a one-finger turn before rotating the view. Viewing, previewing and canceling leave the move counter, undo history and timer start unchanged. **Reduced Motion** keeps the piece under direct control and skips the release animation.

## Cube Collection

Open **Cube Collection** from the title screen or **Settings**. Choose a model, then move **Preview turn** to inspect the seams and inside surfaces. **Use cube** saves the choice. **Cancel** or `Esc` restores your current style. The preview uses your actual position and view. An ongoing timer keeps running unless you entered through Pause.

| Design or inspiration | In-game details |
| --- | --- |
| IoriRubric Original | Dark rounded body with raised stickers |
| GAN 356 M | Frosted caps, rounded shoulders and charcoal internals |
| MoYu MeiLong 3M V2 | Matte faces, flatter profiles and light internals |
| MoYu RS3 M V5 | Glossy sculpted edges with teal internals |
| MoYu WeiLong WRM V10 | Thin seams, squarer corner caps and a polished finish |
| QiYi X-Man Tornado V4 | Rounded centers, light internals and a glossy finish |

All geometry and details are generated in the app. Product names identify the visual inspirations. No product photographs or manufacturer logos are included.

---

## Shared View & Utility Controls

| Shortcut | Action |
| --- | --- |
| `Left / Right Arrow` | Rotate whole cube view left / right 90° (view only) |
| `Up / Down Arrow` | Rotate whole cube view up / down 90° (view only) |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo move |
| `Space` | New scramble (confirms before discarding active progress) |
| `Esc` | Cancel active drag, pending Manual selection, close dialog, or pause |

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
    cubeStyles.ts     # Style IDs, palette, profile settings and fallback
    gameSession.ts    # Practice/Timed modes, timer pause/resume, undo/redo, separate PBs & V1->V2 storage
    audio.ts          # Optional procedural Web Audio effects (muted by default)
    cube.test.ts      # Automated cube invariant tests
    controls.test.ts  # Automated Classic shortcut, 24-orientation, session & persistence tests
    manualControls.test.ts # Exhaustive Manual sequence, safety, timer & V1 migration tests
    mouseControls.test.ts  # Automated mouse layer, face, wide, Shift-view & 24-orientation tests
  renderer/
    CubeScene.ts      # Picking, projection, live pivot and visual animation queue
    cubeAppearance.ts # Shared procedural stickers, molded caps, interiors and materials
    pointerControls.ts # Pointer capture, input arbitration and cancellation
  components/         # Modular React HUD, interactive 3x3 guide, drag indicator, tutorials & modals
  App.tsx             # Game shell, keyboard and pointer handlers & WebGL mount lifecycle
```

## Browser verification

Build and start `npm run preview` first. In a second shell with Playwright available to Node, run `node tests/browser.cjs`. The suite starts a clean Chromium session at `http://127.0.0.1:4173/`, chooses Play Cube, checks the direct-play URL, and exercises mouse and emulated touch. It uses no application test hooks. Optional environment variables include `BASE_URL`, `CHROMIUM_PATH`, `SOFTWARE_GL=1` for SwiftShader, and `SCREENSHOT_DIR` for full-page captures. Playwright is optional and separate from the game dependencies.

For hardware verification, repeat the gestures on a physical touchscreen and a laptop using its integrated GPU. Check smooth dragging and snap, view-only gestures, Wide, cancellation, saved progress after reload, and mobile portrait and landscape layouts.
