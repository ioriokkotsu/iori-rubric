# IoriRubric — Project Context

## Game Concept

**IoriRubric** (`iori-rubric`) is a minimal, tactile 3D 3×3×3 twisty cube browser game built around the physical **QWE / ASD / ZXC** key block rather than traditional Singmaster face notation (`R U R' U'`). Players can choose between two first-class control systems on the Title Screen or in Settings while keeping Practice and Timed gameplay modes independent:

1. **Classic Mode**: Immediate single-key QWE/ASD/ZXC turns with `Shift` for vertical columns and held `Alt` for two-layer wide turns.
2. **Manual Mode**: Sequential two-key grid movements where the first key selects a starting position on the visible front face and the second key pulls that row, column, or face toward the destination (no `Shift` required; hold `Alt` throughout both keys for two-layer wide turns).

---

## Approved Controls Specifications (Invariant)

Every move in both control modes is strictly relative to the currently visible front face (`+Z` screen normal, `+Y` screen up, `+X` screen right) and resolves into the exact same canonical `ScreenMove` / `CubeMove` projection pipeline.

### Classic Mode (`src/engine/controls.ts`)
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

### Manual Mode (`src/engine/manualControls.ts`)
- **Horizontal rows (sequential)**: `Q → E` (top right), `E → Q` (top left), `A → D` (middle right), `D → A` (middle left), `Z → C` (bottom right), `C → Z` (bottom left).
- **Vertical columns (sequential, no Shift)**: `Q → Z` (left down), `Z → Q` (left up), `W → X` (middle down), `X → W` (middle up), `E → C` (right down), `C → E` (right up).
- **Front face (sequential)**: `S → E` (clockwise), `S → Q` (anticlockwise).
- **Wide two-layer turns (hold `Alt` throughout both keys, never a keyboard toggle)**:
  - `Alt + Q → E` / `Alt + E → Q` (top two rows right / left)
  - `Alt + Z → C` / `Alt + C → Z` (bottom two rows right / left)
  - `Alt + Q → Z` / `Alt + Z → Q` (left & middle cols down / up)
  - `Alt + E → C` / `Alt + C → E` (right & middle cols down / up)
  - `Alt + S → E` / `Alt + S → Q` (front two depth layers CW / CCW)
- **Unassigned & Safety**: All other pairs and `Shift+grid` combos do nothing. Repeated/invalid second keys cancel pending selection without altering cube state, move count, or timer. Releasing `Alt` before completing a wide sequence cancels it cleanly. OS key repeat is ignored. `Esc` cancels a pending selection before opening the Pause menu.

### Native Mouse Controls (Both Classic & Manual Modes — `src/engine/mouseControls.ts`)
- **Layer movement (`Left-Drag` on sticker)**: Three.js raycasting against a lightweight screen-space proxy box identifies the clicked face and discrete cubie coordinate; 2×2 affine decomposition onto the face's projected tangent basis resolves the dragged row/column accurately on front, top, and side faces. Short clicks and diagonal ambiguous drags do nothing.
- **Face rotation (`Right-Drag` around visible face center)**: Continuous unwrapped angular sweep around the projected 2D center of the clicked face rotates that face CW or CCW. Browser context menu is suppressed strictly inside the cube interaction area.
- **Wide turns (`Alt + Left-Drag` / `Alt + Right-Drag`)**: Outer rows/columns turn two adjacent layers; ambiguous middle-layer wide drags do nothing. `Alt + Right-Drag` rotates the clicked face plus its adjacent inner layer.
- **Whole-cube view rotation (`Shift + Left-Drag`)**: Takes priority over layer dragging, smoothly rotates the cube during the drag, and snaps to the nearest 90° viewing orientation on release without altering puzzle state, move count, or timer.
- **Input safety**: `Esc`, focus/visibility loss, `pointercancel`, opening a modal, or releasing `Alt`/`Shift` mid-drag safely cancels the gesture. Starting a mouse gesture cancels any pending Manual Mode two-key sequence, and keyboard shortcuts ignore input while a drag is active.

### Shared View & Utility
- **Whole-cube view**: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` (and `Shift + Left-Drag`) rotate the viewing orientation 90° without modifying puzzle state, move counts, timer, or solved detection (and clear any pending Manual selection).
- **Utility**: `Ctrl+Z` (undo), `Ctrl+Y` (redo), `Space` (new scramble, confirming before replacing an active solve), `Esc` (cancel active mouse drag or pending Manual selection, close active modal, or open/close Pause menu).

---

## State Architecture

1. **Single Authoritative Discrete Cube Engine (`src/engine/`)**:
   - **No floating-point puzzle state & no duplicate engine**: Classic Mode, Manual Mode, and Native Mouse Controls all project onto the exact same 26-cubie integer grid (`pos ∈ {-1, 0, 1}^3`, `rot ∈ SO(3, Z)`) and `viewRot` projection math.
   - **Viewing Orientation (`viewRot: IntMat3`)**: Stored independently of `CubeState`. Arrow keys and Shift-drag view snaps left-multiply `viewRot` by exact screen-space 90° matrices generating all 24 proper orientations.
   - **Solved Detection**: Orientation-invariant check confirming all 6 exterior faces each have 9 matching sticker colors.
2. **Game Session, Timer & Versioned Persistence (`src/engine/gameSession.ts`)**:
   - Pure state transitions for Practice Mode, Timed Mode, move counting (1 move per completed single or wide turn—whether from Classic keys, Manual two-key sequences, or mouse drags), timer start strictly on the first completed turn, timer pause/resume via Pause modal, `assisted` marking when undo/redo is used in Timed Mode, and separate `recordsByMode` (`classic` & `manual`).
   - Switching control mode during an active Timed solve requires confirmation and starts a fresh timed scramble so records are never mixed; switching in Practice Mode preserves cube state and undo/redo history.
   - Storage schema upgraded cleanly from `iorirubric_state_v1` to `iorirubric_state_v2`, automatically migrating legacy Classic personal bests without data loss.
3. **3D Renderer (`src/renderer/CubeScene.ts`)**:
   - Decoupled imperative Three.js scene mounted once inside `<div ref={canvasHostRef} />`.
   - Shared `RoundedBoxGeometry` cubies and beveled `ExtrudeGeometry` stickers (`MeshPhysicalMaterial` + `RoomEnvironment`), soft radial contact shadow, lightweight single-box raycasting proxy (`hitBoxMesh`), reusable sticker hover highlight (`hoverRoot`), layer-preview highlight (`setPreviewHighlight`), live Shift-drag quaternion preview (`setShiftViewDragPreview`), and Manual Mode front-face starting-tile highlight (`setSelectedPositionHighlight`) with zero per-frame allocations.
   - FIFO visual animation queue snapping every cubie to exact integer transforms upon completion, with on-demand idle rendering and software-WebGL pacing.

---

## Known Limitations

- **Windows OS / Browser `Alt` & `Alt+Shift` Interception**: Depending on Windows regional settings and browser version, pressing `Alt` may focus the browser menu bar and `Alt+Shift` may trigger Windows keyboard-layout switching before the page receives the keydown event. Physical Windows OS interception cannot be simulated directly from a Linux container; the app calls `preventDefault()` on handled combos, cancels incomplete wide sequences/drags on `Alt` release, and supplies equivalent on-screen `Alt`/`Shift` pointer buttons plus direct `Run` buttons in the Controls Reference modal.
- **Touchscreen Canvas Dragging**: On touchscreens, puzzle input remains routed through the dedicated on-screen 3×3 control guide and view compass (`pointerType === 'touch'` is excluded from 3D canvas mouse dragging) so touch tapping and scrolling never conflict.
- **Local-Only Records**: Control mode preference, settings, separate Classic/Manual personal bests, and Practice progress live in `localStorage` per browser/device (no cloud sync).

---

## Next Milestones

1. **Solve History & Statistics**: Rolling Ao5 / Ao12 averages and a local session log per control mode while keeping the HUD calm and uncluttered.
2. **Scramble Seed Sharing & Inspection**: Optional WCA-style 15-second inspection countdown toggle and copyable deterministic scramble seeds.
3. **Colorblind-Friendly Sticker Presets**: Optional high-contrast or subtle symbol-etched sticker themes in Settings.
4. **Custom Algorithm Practice Drills**: Interactive practice drills for learning common 3×3×3 triggers in both Classic Mode and Manual Mode.
