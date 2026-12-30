# IoriRubric — Project Context

## Game Concept

**IoriRubric** (`iori-rubric`) is a minimal, tactile 3D 3×3×3 twisty cube browser game whose core identity is a spatial keyboard control system mapped directly to the physical **QWE / ASD / ZXC** key block rather than traditional Singmaster face notation (`R U R' U'`). Players interact with the visible front face naturally: outer keys slide rows, `Shift` shifts to vertical columns, `S` spins the front face, `Alt` widens turns to two adjacent layers, and Arrow keys reorient the whole cube without affecting puzzle state.

---

## Approved Controls Specification (Invariant)

Every move is strictly relative to the currently visible front face (`+Z` screen normal, `+Y` screen up, `+X` screen right).

- **Horizontal rows**: `Q` (upper right), `E` (upper left), `A` (middle right), `D` (middle left), `Z` (bottom right), `C` (bottom left).
- **Vertical columns**: `W` (middle down), `X` (middle up), `Shift+Q` (left down), `Shift+Z` (left up), `Shift+W` (middle down), `Shift+X` (middle up), `Shift+E` (right down), `Shift+C` (right up).
- **Front face**: `S` (clockwise), `Shift+S` (anticlockwise).
- **Wide turns (hold `Alt`, never a keyboard toggle mode)**:
  - `Alt+Q` / `Alt+E` (top two rows right / left)
  - `Alt+Z` / `Alt+C` (bottom two rows right / left)
  - `Alt+Shift+Q` / `Alt+Shift+Z` (left & middle columns down / up)
  - `Alt+Shift+E` / `Alt+Shift+C` (right & middle columns down / up)
  - `Alt+S` / `Alt+Shift+S` (front two depth layers CW / CCW)
- **Unassigned**: `Shift+A/D`, `Alt+A/D/W/X`, `Alt+Shift+A/D/W/X` must do nothing.
- **Whole-cube view**: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` rotate the viewing orientation 90° without modifying puzzle state, move counts, or solved detection.
- **Utility**: `Ctrl+Z` (undo), `Ctrl+Y` (redo), `Space` (new scramble, confirming before replacing an active solve).

---

## State Architecture

1. **Authoritative Discrete State (`src/engine/`)**:
   - **No floating-point puzzle state**: Each of the 26 exterior cubies stores an immutable solved `id`, discrete integer position `pos ∈ {-1, 0, 1}^3`, exact integer orientation matrix `rot ∈ SO(3, Z)` (entries in `{-1, 0, 1}`, orthonormal, `det = +1`), and immutable `localStickers`.
   - **Viewing Orientation (`viewRot: IntMat3`)**: Stored independently of `CubeState`. Arrow keys left-multiply `viewRot` by exact screen-space 90° matrices (`Rx(±90°)` and `Ry(±90°)`), which generate all 24 proper cube orientations.
   - **Exact View-Relative Projection**: Screen-space move `(a_screen, layers_screen, turns_screen)` projects into canonical puzzle space via `v_puzzle = viewRot^T * a_screen = s * e_axis`, yielding `layers_puzzle = s * layers_screen` and `turns_puzzle = s * turns_screen`. Because moves are recorded in canonical puzzle space, undo/redo (`invertMove`) restores the exact prior state regardless of intervening view rotations.
   - **Solved Detection**: Orientation-invariant check confirming all 6 exterior faces each have 9 matching sticker colors.
2. **Game Session & Persistence (`src/engine/gameSession.ts`)**:
   - Pure state transitions for Practice Mode, Timed Mode, move counting (1 move per legal single or wide turn), timer start on first actual move, `assisted` marking when undo/redo is used during Timed Mode, unassisted personal bests (`bestTimeMs`, `lowestMoves`, `timedSolvesCount`), and versioned `localStorage` persistence (`iorirubric_state_v1`).
3. **3D Renderer (`src/renderer/CubeScene.ts`)**:
   - Decoupled imperative Three.js scene mounted once inside an isolated `<div ref={canvasHostRef} />`.
   - Shared `RoundedBoxGeometry` cubie bodies and beveled `ExtrudeGeometry` stickers (`MeshPhysicalMaterial` with `RoomEnvironment` reflections) + inner dark core + soft radial contact shadow.
   - FIFO visual animation queue with smooth ease-out and catch-up scaling under rapid key presses, hard-snapping every cubie mesh to authoritative integer transforms upon completion.
   - On-demand rendering when idle and software-WebGL detection (`isSoftwareGl` with `afterDraw` pacing) for smooth performance on integrated graphics.

---

## Known Limitations

- **Windows OS / Browser `Alt` & `Alt+Shift` Interception**: Depending on Windows regional settings and browser version, pressing `Alt` may focus the browser menu bar and `Alt+Shift` may trigger Windows keyboard-layout switching before the page receives the keydown event. The app calls `preventDefault()` on handled combos and supplies equivalent on-screen `Alt`/`Shift` pointer buttons and direct wide-turn buttons in the Controls Reference modal without altering the approved keyboard mappings.
- **No Mouse-Drag Face Twisting**: By design, desktop play prioritizes the QWE/ASD/ZXC keyboard system, with touch/click buttons in the 3×3 guide for pointer/mobile play.
- **Local-Only Records**: Personal bests and Practice progress live in `localStorage` per browser/device (no cloud sync).

---

## Next Milestones

1. **Solve History & Statistics**: Rolling Ao5 / Ao12 averages and a local session log in Timed Mode while keeping the HUD calm and uncluttered.
2. **Scramble Seed Sharing & Inspection**: Optional WCA-style 15-second inspection countdown toggle and copyable deterministic scramble seeds.
3. **Colorblind-Friendly Sticker Presets**: Optional high-contrast or subtle symbol-etched sticker themes in Settings.
4. **Custom Algorithm Practice Drills**: Interactive practice drills for learning common 3×3×3 triggers using the QWE/ASD/ZXC layout.
