# AGENTS.md — Guidelines for Coding Agents

This file defines non-negotiable engineering rules for future AI coding agents (including Codex) working on **IoriRubric** (`iori-rubric`).

## 1. Preserve the Approved Keyboard System

- **NEVER** replace or silently remap the approved **QWE / ASD / ZXC + Shift + Alt + Alt+Shift + Arrow + Ctrl+Z / Ctrl+Y + Space** control scheme defined in `src/engine/controls.ts` and `PROJECT_CONTEXT.md`.
- **NEVER** convert keyboard `Alt` wide-turn behavior into a keyboard toggle mode; physical `Alt` must remain hold-to-wide. (On-screen pointer/touch buttons are allowed strictly as mouse/mobile/OS-interception fallbacks.)
- **NEVER** invent unassigned wide turns for middle rows/columns (`Alt+A/D/W/X`, `Alt+Shift+A/D/W/X`, `Shift+A/D`); unassigned combinations must return `null` and do nothing.
- Arrow keys must **ONLY** change viewing orientation (`viewRot`). They must never alter `CubeState`, increment `moveCount`, start the Timed Mode timer, or affect solved detection.
- Never hijack input elements (`<input>`, `<textarea>`, `<select>`, `contenteditable`) or unrelated browser/OS shortcuts (`Ctrl+C`, `Ctrl+R`, `Ctrl+T`, `Alt+Tab`, etc.).

## 2. Keep Puzzle Logic Strictly Decoupled from Rendering & UI

- All cube math, move application, scramble generation, view-relative projection, solved detection, timer rules, undo/redo, and persistence MUST remain in pure TypeScript under `src/engine/` with **zero** imports from `react` or `three`.
- Never derive authoritative puzzle state from Three.js mesh positions, Euler angles, or quaternions. The Three.js renderer (`src/renderer/CubeScene.ts`) is strictly a visual projection of `CubeState` and `viewRot` and must snap back to exact integer coordinates/orientations after every animation.

## 3. Gameplay & Scope Constraints

- Keep the application 100% client-side. Do **not** introduce Gemini API calls, external AI services, user accounts, databases, or paid external services.
- Keep `soundEnabled` muted by default (`false`). Any audio must be lightweight and procedural (Web Audio API); do not add copyrighted music or external audio assets.
- Keep rendering lightweight for integrated graphics: share geometries/materials, preserve software-WebGL handling and on-demand idle rendering, avoid heavy post-processing passes, and do not add `backdrop-filter` / `backdrop-blur` overlays over the WebGL canvas.
- Do not add unrequested npm dependencies.

## 4. Mandatory Verification Before Finishing Changes

After any change to code or controls, run and ensure all pass cleanly:

```bash
npm test      # Unit tests for cube math, controls, 24 orientations, undo/redo, timer & storage
npm run lint  # TypeScript typecheck (tsc --noEmit)
npm run build # Clean production Vite build
```

When adding new features to `src/engine/`, add corresponding deterministic unit tests using `node:test` and `node:assert/strict`.
