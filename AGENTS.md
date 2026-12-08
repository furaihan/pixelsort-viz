# AGENTS.md

## Stack
- Vite 8 + Svelte 5 (runes only) + TypeScript + Tailwind 4, no SSR, no backend.
- Bun 1.4.4 (`packageManager` + committed `bun.lock`). npm works for scripts but the lockfile is Bun's.
- UI kit: vendored shadcn-svelte primitives in `src/lib/components/ui/` (bits-ui + tailwind-variants + `cn`), Lucide icons imported per icon from `@lucide/svelte/icons/<name>`, app shortcuts via `@tanstack/svelte-hotkeys`.
- Image bytes never leave the browser. Only the theme, locale, and hotkey bindings are persisted (`localStorage`).

## Commands
- `bun run dev` — Vite dev server (default `5173`).
- `bun run build` — production bundle to `dist/`.
- `bun run preview` — preview `dist/` (default `4173`).
- `bun run check` — `svelte-check` on `tsconfig.app.json` + `tsc -p tsconfig.node.json`. Run after any `.svelte`/`.ts` change.
- `bun run test` — Vitest unit suite (`tests/unit/`). `bun run test:watch` for watch.
- `bun run format` — Prettier (Svelte + Tailwind class sorting). `format:check` verifies.
- Single test file: `bunx vitest run tests/unit/<name>.test.ts`.

## Architecture that changes how you work
- **Sorting model**: sortable element = its original row-major index. `permutation[position]` is the source element. Sorting the `Uint32Array` ascending restores the image exactly. Algorithms sort by index, not color. Same shuffled permutation is preserved across algorithm switches (fair comparison).
- **All 13 algorithms are generators** that yield via `SortContext` (`src/lib/core/sorting/instrumentation.ts`). Use its channels only: `read`, `readAux`, `compare`, `compareValue`, `compareValues`, `swap`, `write`, `writeAux`, `countRead`, `countWrite`, `mark`, `pass`, `enterDepth`, `leaveDepth`, and `tick`. `tick()` controls batching; never mutate `context.a` by hand. Do not add a new event channel.
- **Counters are per-event deltas** (`OpDelta` on every `SortVisualEvent`). `totalOps = comparisons + reads + writes`. Swaps are reported separately and never double-added (their reads/writes are already counted). `passes`, `auxWrites`, and `maxDepth` (via `enterDepth`/`leaveDepth`) are tracked alongside. Rendering reads are excluded. A displayed counter must equal the sum of deltas on the displayed event — never accumulate counters only on `done`.
- **Two playback modes, one worker**:
  - `educational` (step): worker posts up to 512 events/batch (4096 at 32x), main thread plays one at a time; `step()` inspects a single event.
  - `performance` (sample): worker samples the permutation on a time cadence, posts compact `delta`/`snapshot` events with the best `focus` event for the window; main thread applies at animation-frame cadence. Sample buffers are transferred, so do not reuse them after posting.
  - Worker waits for `{type:'continue'}` after each batch (bounded queue). Any run-defining change — load image/preset, change block size, reset, shuffle, restore, algorithm — **must** `terminateWorker()` and rebuild. A mode change while running/paused resets; speed changes are applied live via `set-sample-interval` / `set-batch-size`.
  - `activeRunId`/`runSequence` guard: stale worker messages are dropped on mismatch.
- **Worker protocol** is `WorkerRequest`/`WorkerResponse` in `src/lib/core/workers/workerMessages.ts` (`start`, `continue`, `cancel`, `set-sample-interval`, `set-batch-size`). Any new message kind must be added to both sides and handled in `appState.handleWorkerMessage` + `sorting.worker.ts`.
- **Registry is the single source for algorithms**: `src/lib/core/sorting/registry.ts` (`ALGORITHMS`, `ALGORITHM_LIST`, `ALGORITHM_GROUPS`, `getAlgorithm`). Adding one = generator in `algorithms/` + `AlgorithmId` in `types.ts` + registry entry + EN/ID name/description/notes. The registry-driven test loop gives baseline size/mode/replay coverage automatically. Workload guard derives `quadratic`/`superlinear` from registry metadata — do not duplicate the flags elsewhere.
- **Workload thresholds live only in** `src/lib/utils/workload.ts`; image limits (20 MP / 40 MB) live in `src/lib/core/image/decodeImage.ts`. Do not hardcode numbers in components. The app never silently switches algorithm/granularity; it explains and suggests. Playback mode auto-selects by element count until the user chooses a mode, which then stays manual for the session.
- **Presets**: `PRESET_IMAGES` in `src/lib/core/image/presets.ts` (15 specimens). Adding one = full image + thumbnail in `public/presets/` + entry + `nameKey` in both catalogs; `presets.test.ts` checks assets, ids, and localized names.
- **UI kit**: use the vendored primitives (`Button`, `Badge`, `Dialog`, `Select`, `Popover`, `Alert`, `Label`, `Separator`) instead of new one-off implementations; variants live in Tailwind Variants maps inside `ui/`. Generated files import `$lib/utils.ts.js`, aliased to `src/lib/utils.ts` in both `vite.config.ts` and `tsconfig.app.json` — keep that alias. `cn` is re-exported from the `cn` package.
- **Hotkeys**: `src/lib/hotkeys/appHotkeys.ts` is the shortcut contract. IDs are stable because user rebindings persist by id (`pixel-sort-hotkeys`); changing a default key must not change the id. Register handlers in `GlobalHotkeys` (or the owning component) through `@tanstack/svelte-hotkeys`.

## Conventions that differ from defaults
- **Svelte 5 only**: `$state`/`$derived`/`$effect`, snippets, `{@attach}` for DOM lifecycles. No legacy `export let`, stores, or slots.
- **Themes**: `src/lib/theme/palettes.ts` `THEMES` is the source of truth. Adding a theme = one entry + its `nameKey` in **both** EN/ID catalogs (`src/lib/i18n/messages.ts`) + its `ground` in the pre-paint map in `index.html`. `resolveCssVars` also emits the shadcn semantic variables (`--background`, `--primary`, ...), so every `ui/` primitive follows the active theme. Never hardcode palette hexes in components — consume `--color-*` / semantic tokens. Canvas palette derives via `getCanvasPalette`. The theme test guards registry ↔ `@theme` ↔ pre-paint; EN/ID parity is a separate test.
- **Tailwind 4 config is in `src/app.css` only** (no `tailwind.config.js`). `@theme` holds the Run Ledger tokens and mirrors the default theme as the pre-JS fallback; `@theme inline` maps the shadcn semantic tokens to `var(--*)`. `@source` is explicit with automatic detection off (`source(none)`) — only `src/` and `index.html` are scanned. Adding a file outside `src/` that contains class names will not generate utilities.
- **Responsive variants are max-width custom variants** in `app.css`: `shell` (1100px), `narrow` (760px), `compact` (700px), `tight` (480px), `tiny` (380px), `short` (height 820px). Use these for app layout instead of Tailwind's default `md:`/`lg:` scale; the boundaries are deliberately one-pixel different from `max-*`.
- **State variants are whole class strings, not layered.** Overlapping utilities of the same property resolve by stylesheet order, not class order.
- **`rounded-sm`/`rounded-md` are overridden** to 6px/12px in `@theme` — not Tailwind defaults.
- **i18n**: English + Bahasa Indonesia only. `msg(key)` returns a `LocalizedText` (key + params), resolved at render via `i18n.text()`. Params may themselves be `LocalizedText`; numbers interpolate through `Intl.NumberFormat`. Pass events carry a translation key directly; `i18n.passMessage` falls back to the raw key (visible) so a missing catalog entry is not silent. EN/ID key parity and pass-label parity are unit-tested — add the same keys to both catalogs.
- **No component `<style>` blocks.** All styling is Tailwind utilities from `src/app.css`. Shared primitives are `@utility` (`mono`, `panel`/`panel-head`/`panel-title`/`panel-body`/`panel-note`, `label`, `stats-row-label`, `btn`/`btn-primary`/`btn-ghost`/`btn-small`, `field`, `chip*`, `stamp`, `alert*`, `checkerboard`, `speed-range`).
- **Accessibility is a hard rule**: compare/swap/write/pivot/sorted state is never color-only — always pair with word/icon/shape. Focus is 2px accent outline at 2px offset. `prefers-reduced-motion` clamps all motion to 0.01ms. Live regions must not stream during a run (`aria-live` is turned `off` while running). Icon-only controls need `aria-label`; decorative icons get `aria-hidden="true"`.

## Tests
- `tests/unit/` is the fast suite: shuffle determinism, grid ceiling division + edge tiles, all 13 algorithms (empty/1/2/sorted/reverse/random, step+sample equivalence, event replay), instrumentation counters + per-event deltas, event application, theme registry completeness + `@theme`/pre-paint drift, workload guardrails + registry flag parity, pass-label localization + EN/ID parity, playback speed presets, overlay/range geometry, image tiles, and preset registry/assets/localized names.
- Adding an algorithm automatically joins the registry-driven test loop; add focused contract tests in `tests/unit/algorithms.test.ts` for behavior the loop does not cover.
- `bun run check` + `bun run test` is the minimum verification loop. There is no lint script; `tsconfig.app.json` includes `tests/`, so test type errors fail `check`.
- `scripts/verify-*.mjs` are optional headless-Chrome integration checks (not in the unit suite). They require local Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe` and a running dev server (`bun run dev --host 127.0.0.1` for `5173` scripts; `bun run build && bun run preview` for `verify-production.mjs` on `4173`). Known-stale: `verify-upload`, `verify-state`, `verify-interrupt` predate the current UI — do not trust their failures without checking the app first.

## Gotchas
- Edge tiles keep their natural size; the unused part of their block cell is transparent. A small edge tile must never stretch.
- Main canvas renders at the image's natural resolution; overlay canvas renders at display resolution with DPR awareness (`devicePixelRatio` clamped to 3).
- Reset, shuffle, restore, algorithm change, block-size change, and image/preset load all rebuild run state from scratch (new worker, new seed/identity). Preserve the `initialPermutation` semantics: `setAlgorithm` restores the **initial shuffled** permutation, not the current one.
- `BLOCK_SIZES` in `src/lib/core/image/imageTypes.ts` is the only source of allowed block sizes (1, 8, 16, 32, 64, 128).
- `window.__pixelSort` is attached only in dev for headless verification; do not rely on it in production code.
- The shadcn import specifier `$lib/utils.ts.js` is intentional; the alias in `vite.config.ts`/`tsconfig.app.json` resolves it to `src/lib/utils.ts`. Do not "fix" generated imports to `$lib/utils`.
- `theme.test.ts` reads `src/app.css` and `index.html` directly: any manual token edit must match `THEMES` or the suite fails. `presets.test.ts` checks the real files under `public/presets/`, so registry entries without assets fail.
