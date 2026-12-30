# AGENTS.md — Guidelines for Coding Agents

This file defines non-negotiable engineering rules for future AI coding agents (including Codex) working on **IoriRubric** (`iori-rubric`).

## 1. Preserve Both Approved Control Systems (Classic & Manual)

- **NEVER** replace, remove, or silently remap either:
  - **Classic Mode** (`src/engine/controls.ts`): **QWE / ASD / ZXC + Shift + Alt + Alt+Shift** single-key turns.
  - **Manual Mode** (`src/engine/manualControls.ts`): sequential two-key grid movements (**Q→E, E→Q, A→D, D→A, Z→C, C→Z, Q→Z, Z→Q, W→X, X→W, E→C, C→E, S→E, S→Q**) plus held-`Alt` two-layer wide sequences (**Alt + Q→E, E→Q, Z→C, C→Z, Q→Z, Z→Q, E→C, C→E, S→E, S→Q**).
- **NEVER** convert physical keyboard `Alt` wide-turn behavior into a keyboard toggle mode in either Classic Mode or Manual Mode; physical `Alt` must remain held. In Manual Mode, releasing `Alt` before completing a wide sequence must cancel the sequence rather than silently executing a single-layer turn. (On-screen pointer/touch buttons are allowed strictly as mouse/mobile/Windows-interception fallbacks.)
- **NEVER** invent extra unassigned shortcuts or reinterpret approved mappings in either mode. Unspecified combinations must return `null` and do nothing.
- Preserve Manual Mode input safety invariants:
  - `Esc` cancels any pending two-key sequence before opening the Pause menu.
  - OS key repeat (`event.repeat`) is ignored; sequential turns require separate physical key presses.
  - Pending selection clears on mode switch, view rotation, focus/visibility loss, modal open, undo, redo, reset, and scramble.
  - A completed two-key sequence counts as **1 move**; the first key alone must never start the Timed Mode timer or increment moves.
- Arrow keys must **ONLY** change viewing orientation (`viewRot`). They must never alter `CubeState`, increment `moveCount`, start the Timed Mode timer, or affect solved detection.
- Never hijack input elements (`<input>`, `<textarea>`, `<select>`, `contenteditable`) or unrelated browser/OS shortcuts (`Ctrl+C`, `Ctrl+R`, `Ctrl+T`, `Alt+Tab`, etc.).

## 2. Keep a Single Decoupled Puzzle Engine

- All cube math, move application, scramble generation, view-relative projection, Classic/Manual control resolution, solved detection, timer rules, undo/redo, and persistence MUST remain in pure TypeScript under `src/engine/` with **zero** imports from `react` or `three`.
- Never build a second cube engine for a new control system; all control systems must project through `projectScreenMoveToCube` into the single authoritative `CubeState` and `CubeScene` animation queue.
- Never derive authoritative puzzle state from Three.js mesh positions, Euler angles, or quaternions. The Three.js renderer (`src/renderer/CubeScene.ts`) is strictly a visual projection of `CubeState` and `viewRot` and must snap back to exact integer coordinates/orientations after every animation.
- Keep Classic Mode and Manual Mode Timed personal bests stored separately (`recordsByMode`) and preserve backward-compatible migration from legacy `iorirubric_state_v1` records.

## 3. Gameplay & Scope Constraints

- Keep the application 100% client-side. Do **not** introduce Gemini API calls, external AI services, user accounts, databases, or paid external services.
- Keep `soundEnabled` muted by default (`false`). Any audio must be lightweight and procedural (Web Audio API); do not add copyrighted music or external audio assets.
- Keep rendering lightweight for integrated graphics: share geometries/materials, preserve software-WebGL handling and on-demand idle rendering, avoid heavy post-processing passes, and do not add `backdrop-filter` / `backdrop-blur` overlays over the WebGL canvas.
- Do not add unrequested npm dependencies.

## 4. Mandatory Verification Before Finishing Changes

After any change to code or controls, run and ensure all pass cleanly:

```bash
npm test      # Unit tests for cube math, Classic & Manual controls, 24 orientations, undo/redo, timer & V1->V2 storage
npm run lint  # TypeScript typecheck (tsc --noEmit)
npm run build # Clean production Vite build
```

When adding new features to `src/engine/`, add corresponding deterministic unit tests using `node:test` and `node:assert/strict`.
