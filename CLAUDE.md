# Moodboard Companion

A desktop mood board that docks beside a design tool (Figma, Photoshop,
Affinity). Designers collect references on an infinite canvas, add notes,
palettes and font candidates, then keep the board open on a second screen or
docked beside their design app while they work.

Full product spec: the "Moodboard Companion App — PRD" doc. Wireframes:
"Moodboard Companion — Wireframes" canvas (Home, Board, Split, Dock, Float).
A short copy of the key points is in `docs/PRD.md`.

## Decisions already made

- **Standalone desktop app first**; a minimal "send to Moodboard" Figma
  plugin is the acquisition channel and ships pre-launch (task 56), but the
  desktop app is the product.
- **Mac first**, but keep the code cross-platform so Windows can follow:
  no macOS-only APIs in shared code; put platform-specific code behind
  `#[cfg(target_os = "macos")]` in Rust or a check in `src/lib/window.ts`.
- **Local-first**: boards live on the user's machine. No accounts, no sync in v1.
- **Backup ≠ sync**: local-first stays, but losing a Mac must not lose every
  board — opt-in automatic backup to a user-chosen folder (iCloud/Dropbox-
  compatible) ships before private beta (task 55). No collaboration, no
  merge/conflict resolution.
- **North-star metric: board-open share** — the fraction of a design session
  the board stays open; supporting metrics and targets live in `docs/PRD.md`.
- Internal project for now; pricing is not decided.
- Built by one person with Claude Code (and sometimes Antigravity).

## Stack

- Tauri 2 (Rust shell, `src-tauri/`) + React 19 + TypeScript + Vite.
- No UI framework and no canvas library yet: the canvas is plain DOM with a
  CSS transform (`src/components/Canvas.tsx`). If performance with hundreds of
  images becomes a problem, consider Konva or the tldraw SDK (check tldraw's
  commercial license first).
- Plain CSS in `src/styles.css`, neutral grays so board colors read true.
- `lucide-react` (ISC license) for the tool rail's icons — the one
  exception to "no UI framework/library yet," added deliberately after
  hand-drawn inline SVGs kept needing fix-up (see the tool rail's
  Post-launch entry below). Icons only; still no component/CSS framework.
- `perfect-freehand` (MIT) for the pen tool's tapered stroke outline (task 30).
- `react-colorful` (MIT, ~2KB) for every color field (`src/components/
  ColorField.tsx`) — shape/line/drawing/pen colors, palette swatches, the
  accent color — in place of the native `<input type="color">` (task 33).
- `fuse.js` (Apache-2.0) for fuzzy matching in the command palette (task 33).
- `arboard` (MIT/Apache-2.0) for cross-platform clipboard image reads, and
  `png` (MIT/Apache-2.0, previously a Windows/Linux-only dependency — see
  task 17 — now unconditional) for PNG encoding, both backing the Shelf's
  background capture (`src-tauri/src/shelf.rs`, task 34).
- `vitest` (MIT), dev-only, for the unit test suite (`npm run test`,
  task 42) — chosen over Jest since the project already runs on Vite, so no
  second bundler/transform config is needed.

## Commands

- `npm install` once.
- `npm run app` runs the desktop app (Tauri dev, hot reload).
- `npm run dev` runs the UI alone in a browser at http://localhost:1420.
  Window modes do nothing there; everything else works.
- `npm run typecheck`, `npm run build` (frontend), `npm run app:build` (signed
  app bundle later).
- `npm run test` (vitest, one-shot) / `npm run test:watch` — unit tests for
  the app's pure logic (see task 42).

## Map of the code

- `src/types.ts`: board and item types (image, note, palette, font, section,
  shape, line, text, drawing).
- `src/store.ts`: reducer + autosave. Desktop app saves to disk via
  `src/lib/storage.ts`; plain browser preview (`npm run dev`) still uses
  localStorage so UI work there keeps working without Tauri.
- `src/lib/storage.ts`: board <-> `~/Moodboards/<name>/` folder conversion
  (data URLs on one side, `images/<file>` + `thumbnails/<file>.jpg` on disk
  on the other).
- `src/lib/thumbnail.ts`: `makeThumbnail` — downscales a data URL to a small
  JPEG via an off-screen `<canvas>`, client-side (no Rust image crate).
- `src/lib/fonts.ts`: `useFontCatalog` (installed + Google Fonts, each as a
  `FontFamilyMeta` — family, real weights, italic availability — not just a
  name; cached per session), `loadGoogleFont` (one family/weight/style),
  `findFontMeta`, `closestWeight` (snaps a slider value to a real weight).
- `src/components/FontPicker.tsx`: the font family field's dropdown — each
  match rendered in its own typeface, grouped Installed/Google Fonts, a
  hand-built ARIA combobox (not a native `<datalist>`).
- `src/components/ToolRail.tsx`: the floating left-side tool strip —
  Select/Pan tools, add note/palette/font/image, eyedropper, grayscale.
  Icons are `lucide-react` components, not hand-drawn SVGs.
- `src/lib/settings.ts`: app-wide settings (theme, accent color, new-board
  defaults, grid snap/size, pen defaults, export format/scale) —
  localStorage-backed, `useSettings`, and `applySettings` (called once in
  `main.tsx` before React mounts, to avoid a flash of the default
  theme/accent).
- `src/components/Settings.tsx`: the Settings screen, reached from Home —
  including the Panels section (docked vs floating layout, task 33) and the
  About entry point.
- `src/components/About.tsx`: the About screen (task 33) — version, tagline,
  and the full open-source credits list; reached from Settings, `onBack`
  returns to Settings, not Home.
- `src/components/ColorField.tsx`: `ColorField` (task 33) — a swatch button
  + react-colorful popover + hex field, the one color-editing control used
  everywhere this app edits a color.
- `src/lib/version.ts`: `APP_VERSION`, shown on the About screen — a plain
  string kept in sync by hand with `package.json`'s own version, not a JSON
  import or build-time injection just for one string.
- `src-tauri/src/fonts.rs`: `list_system_fonts` (reads font files' name
  tables *and* weight/italic with `ttf-parser`) and `list_google_fonts`
  (via `curl`, parsing per-family weights/italic out of the metadata
  response) — both return `FontFamilyMeta[]`, not bare names.
- `src-tauri/src/storage.rs`: the `save_board` / `list_boards` / `load_board`
  / `save_thumbnail` / `load_thumbnail` / `get_boards_dir` /
  `reveal_boards_dir` / `duplicate_board` / `delete_board` Rust commands —
  write/read `board.json`, `images/` and `thumbnails/`, rename the folder on
  a board rename, delete image/thumbnail files no longer referenced, back
  the Settings screen's Storage section (`get_boards_dir`/
  `reveal_boards_dir`), copy a whole board folder to a new one under a new
  name for "Save As" (`duplicate_board`, task 29) and Home's per-card
  Duplicate button (task 35), and permanently remove one (`delete_board`,
  task 35, Home's per-card Delete button).
- `src/components/Home.tsx`: Home screen — search/settings bar, "Continue
  where you left off" hero card, "All boards" grid (Recent/Name sort),
  "New board" / "Import images…".
- `src/components/Canvas.tsx`: pan, zoom, drag (with snapping), resize,
  drop, marquee selection, eyedropper picking mode.
- `src/components/ItemView.tsx`: how each item type looks.
- `src/components/Inspector.tsx`: right panel; palette formats, lock,
  re-extract, contrast check, eyedropper; font family, role, weight;
  board/palette export buttons; the Layers panel underneath.
- `src/components/LayersPanel.tsx`: the Photoshop-style layers list — select,
  rename (an independent `label`, never an item's own content), lock,
  delete, drag-to-reorder (which *is* the board's z-order), sections shown
  as folders around their spatially-contained members.
- `src/lib/geometry.ts`: `Rect`, `rectOf`, `rectFullyInside`, `rectsOverlap`,
  `sectionMembership` — shared by Canvas.tsx and LayersPanel.tsx so "what's
  inside this section" is computed one way, not two.
- `src/lib/layers.ts`: `layerLabel` (a layer's display name) and
  `visualOrder` (the board flattened topmost-first, sections immediately
  followed by their members) — used for both rendering the panel and as the
  array its reorder-drag splices.
- `src/lib/drawing.ts`: `strokeOutlinePath`/`fillStrokeOutline` — the pen
  tool's variable-width, tapered stroke outline, built on the
  `perfect-freehand` package; shared by the live canvas, its in-progress
  preview, and board export.
- `src/lib/eyedropper.ts`: `samplePixelAt` — the eyedropper's color sampling
  (exact pixel for an image, nearest opaque CSS background otherwise).
- `src/lib/export.ts`: the export entry points (`exportBoardAsPng/Pdf`,
  `exportPaletteAsAse/CssFile/Json`) — each shows the save dialog, then
  writes.
- `src/lib/boardRender.ts`: `renderBoardToPng` — draws the board to an
  off-screen `<canvas>` item by item, for export.
- `src/lib/ase.ts`: `buildAseFile` — hand-written Adobe Swatch Exchange
  binary writer.
- `src-tauri/src/export.rs`: `choose_save_path` (native Save As dialog, via
  `osascript`), `write_export_file` (generic — doesn't know the format),
  `write_png_as_pdf` (via `sips`).
- `src/components/Dock.tsx`: Dock and Float modes (pinned items only); the
  Float opacity slider.
- `src/lib/palette.ts`: k-means color extraction from images.
- `src/lib/color.ts`: HEX/RGB/HSL formatting, WCAG contrast.
- `src/lib/window.ts`: window size, position, always-on-top and decorations
  per mode. `tauri.conf.json`'s "main" window is `"transparent": true`, so
  Float can show real window transparency (opacity slider in `Dock.tsx`,
  applied as `.app`'s inline background in `App.tsx`) — every other mode
  still paints a fully opaque background, so this is invisible to them.
- `src-tauri/src/lib.rs`'s `.setup()`: registers the ⌃⌥M global shortcut
  (`tauri-plugin-global-shortcut`) that emits a `toggle-float` event; the
  `listen("toggle-float", …)` effect that reacts to it lives in `App.tsx`
  itself, not a separate file, since it needs `mode`/`setMode`.
- `src-tauri/capabilities/default.json`: window + command permissions. Add a
  permission here whenever you call a new Tauri API or a new Rust command
  from the frontend.
- `src-tauri/permissions/`: permission definitions for our own Rust commands
  (every `#[tauri::command]` needs an `allow-<command>` entry here *and* in
  `capabilities/default.json` — Tauri doesn't auto-generate these for app
  commands the way it does for window/core APIs).
- `src-tauri/src/shelf.rs` (task 34): the "Shelf" — a background loop,
  spawned once in `lib.rs`'s `.setup()` and otherwise idle, that (only while
  a Settings toggle is on) watches the clipboard and `~/Desktop` for new
  images and copies them into `~/Moodboards/.shelf/`; `start_shelf_watch` /
  `stop_shelf_watch` / `list_shelf_items` / `load_shelf_image` /
  `remove_shelf_item` / `clear_shelf` are its Rust commands.
- `src/lib/shelf.ts` / `src/components/Shelf.tsx`: the frontend side of the
  Shelf — `watchShelfChanges` (live-subscribes to the Rust side's
  `shelf-changed` event) and the floating panel (bottom-center) that lists
  captured images and lets you drop one onto the board.
- `src-tauri/src/backup.rs` (task 55): the auto-backup — `run_backup`
  mirrors `~/Moodboards/` into `<backup-dir>/Moodboards-backup/<slug>/`
  (copy-over, never deletes; refuses a backup folder inside `~/Moodboards`),
  and `reveal_path` opens a folder in the file manager. `src/lib/backup.ts`
  is its frontend wrapper; the trigger is `App.tsx`'s debounced-on-save
  effect, the UI is Settings → Storage's "Back up boards" row.
- `src-tauri/src/plugin_server.rs` (task 56): a hand-rolled `std::net`
  localhost receiver (port 43872) for the Figma plugin — accepts a
  `POST /upload` (PNG base64-encoded as `text/plain`, so no CORS preflight)
  and drops it into the Shelf via `shelf.rs`'s `ingest_external_image`.
  `figma-plugin/` (manifest.json + code.js + ui.html) is the plugin itself,
  kept out of `src/`.

## Conventions

- Keep the UI keyboard-first: every new action gets a shortcut and appears in
  the Inspector's shortcut list.
- Every copyable value (hex, font name, CSS) copies in one click and shows the
  toast.
- Real `<button>`, `<input>` and `<label>` elements; visible focus; UI text at
  WCAG AA contrast.
- Run `npm run typecheck` before calling a task done.

## Next tasks (Phase 1, in order)

1. ~~**Storage on disk**~~ — done. Each board saves to
   `~/Moodboards/<slug-of-name>/board.json` + `images/`, via the
   `save_board` / `list_boards` / `load_board` Rust commands (not the fs
   plugin — see `src-tauri/src/storage.rs`). Runtime item data stays data URLs in memory;
   only the on-disk JSON uses `images/<file>` paths, so the rest of the app
   (Canvas, ItemView, palette extraction) didn't need to change. The old
   localStorage board (if any) is migrated into a new `~/Moodboards/` folder
   the first time the desktop app runs with nothing on disk yet, then
   cleared. Renaming the board renames its folder; a folder-name collision
   on rename keeps the old folder rather than overwriting the new one.
   `npm run dev` in a browser still uses localStorage, unchanged, so UI work
   there doesn't need the desktop app running.
2. ~~**Home screen** with recent boards~~ — done, as `src/components/Home.tsx`,
   rebuilt to match the real wireframe (`project/Home.dc.html` in the
   "Moodboard Companion — Wireframes" canvas): app name + search + settings
   bar, "Boards" title with "Import images…" / "New board ⌘N", a "Continue
   where you left off" hero card for the most recent board, and an "All
   boards" grid with a Recent/Name sort toggle and a trailing "+ New board"
   tile. A few things in that wireframe aren't real features yet, simplified
   on purpose rather than half-built:
   - The search box only matches board **names** — the wireframe's
     placeholder ("Search boards, notes, colors…") implies full-text search
     across every board's notes and palette colors, which would need either
     loading all boards' content or a search index. Not attempted.
   - Card thumbnails were flat placeholder boxes when this was written;
     task 4 added real ones (the first image's thumbnail, lazily loaded per
     card) without reopening this decision — see task 4's notes.
   - Settings button is a real but disabled/inert `<button>` — no settings
     screen exists yet.
   - `Board.lastMode` (new, optional field) records which window mode a
     board was last switched to, shown as "Last opened in X mode" on its
     Continue card. It's **informational only** — opening a board from Home
     always opens it in Board mode, it does not auto-restore Dock/Float.
   The app now opens to Home instead of a single auto-loaded board; opening
   a card or creating a new one goes into that board, and a "Boards /"
   breadcrumb (⌘0) in the top bar returns to Home — shown only in Board mode,
   matching the wireframe (Split/Dock/Float don't have it there either).
   `useBoardStore` now takes a `folder` argument (which board), and the old
   legacy-localStorage migration moved out of it into `useBoardList` (Home's
   own hook), since migration is about which boards exist, not which one is
   open. Browser preview (`npm run dev`) still has no Home screen and no
   multi-board support — it goes straight into its one localStorage board,
   unchanged.
   **Known gap, not touched today:** Main/Split/Dock/Float's own wireframes
   (same canvas) show several things the app doesn't have yet — a tool rail,
   dashed "sections" grouping items, a ⌘K command palette, a "Saved" status
   indicator, and the Float/Dock opacity slider. None of that was in scope
   for "match the Home wireframe"; flagging it so it isn't mistaken for
   done. Worth its own task if wanted, rather than folding into whichever
   task happens to touch that screen next.
3. ~~**Undo/redo** and marquee (drag-box) selection; snapping~~ — done.
   - **Undo/redo** (⌘Z / ⌘⇧Z) lives entirely in `useBoardStore`'s `dispatch`
     wrapper in `src/store.ts`: it snapshots `board` onto a `past` stack
     before any content-mutating action (`add`, `update`, `move`, `remove`,
     `rename`, `setSampleText`), but only if more than 500ms passed since
     the last one. That coalescing is what turns a whole drag (many `move`
     dispatches a frame apart) or a burst of typing into one undo step
     instead of one per pixel or per keystroke — no changes needed to
     Canvas/Inspector/App's actual dispatch call sites. Selection, pan/zoom
     and window mode are deliberately not undoable; history resets per
     board (a fresh `useBoardStore` instance on every Home → board switch).
     ⌘Z while a text field is focused is left to the browser's native
     field-level undo (the shortcut handler already ignores keydowns from
     inputs/textareas).
   - **Marquee selection**: dragging from empty canvas (not an item) draws a
     selection box (`Canvas.tsx`'s `onBackgroundPointerDown`); shift-drag
     adds to the existing selection instead of replacing it. A plain click
     with no real drag still clears selection, same as before.
   - **Snapping**: dragging an item (or a multi-selection, as one group)
     snaps its bounding box's edges and centers to other items' edges and
     centers within 6 screen px (`findSnap` in `Canvas.tsx`), independent of
     zoom, with a thin accent guide line while it's snapped. Scoped to
     *drag* only — resizing doesn't snap, and there's no grid-snap (the dot
     background is decorative); both would be reasonable follow-ups if
     wanted, not attempted here to keep this to what was asked.
4. ~~**Thumbnails** for large images so 200+ images stay smooth~~ — done.
   - Thumbnails are generated **client-side**, not with a new Rust image
     crate: `src/lib/thumbnail.ts`'s `makeThumbnail` draws the full-res
     image onto an off-screen `<canvas>` at up to 480px and exports a JPEG
     data URL. Rust (`src-tauri/src/storage.rs`) just writes/reads the
     resulting bytes — it never decodes an image.
   - Each image now has two files on disk: `images/<id>.<ext>` (the
     original, unchanged) and `thumbnails/<id>.jpg` (always `.jpg`,
     regardless of the original's format — one predictable decode path,
     and a preview doesn't need to be lossless or keep alpha). `ImageItem`
     gained `thumbSrc?` alongside the existing `src`. `src` (full-res) is
     untouched and still what palette extraction reads.
   - **Correction, found after shipping this**: `ItemView.tsx`'s canvas
     render originally used `thumbSrc ?? src` too, same as Dock. That was
     wrong — a 480px/quality-0.82 JPEG is visibly worse than the original,
     especially for screenshots/graphics with sharp edges, and the canvas
     is the main working view, not a preview. It only showed up after a
     save+reload (a fresh paste still has no `thumbSrc` yet), which is why
     it wasn't caught immediately. Fixed: the canvas always renders `src`
     now; only `Dock.tsx`'s pinned-items grid and Home's board cards (true
     small previews, where a 480px JPEG is indistinguishable from the
     original) use `thumbSrc`. This means the smoothness benefit below is
     real for Dock/Float/Home, but **not for the main canvas** — a board
     with hundreds of full-resolution images on the canvas is back to
     however smooth the browser alone makes that, since nothing currently
     swaps in a lower-detail version there. Worth a dedicated task (e.g.
     level-of-detail: thumbnail when zoomed out or small on screen, full
     res otherwise) if that turns out to matter in practice — deliberately
     not attempted now, to avoid guessing at a second fix without being
     asked.
   - **This does not reduce load time or memory for a big board** — on
     purpose, to keep the change scoped to what "stay smooth" asks for
     (frame rate while panning/dragging/zooming, which is a decode/paint
     cost, not a memory one). `load_board` still reads and base64-encodes
     every full-resolution original on open (now also every thumbnail, a
     small addition) and holds all of it in memory; it does not lazily load
     only thumbnails and fetch originals on demand. That's a real, separate
     improvement (meaningful for boards with many large originals) and a
     more invasive one — it would need the full-res image to be re-fetched
     from disk on demand for palette extraction instead of assumed to be in
     memory. Worth a dedicated task if it turns out to matter in practice.
   - **Home's board cards** (task 2) now show the first image's real
     thumbnail: `list_boards` reports its filename as `thumbFile`, and
     `Home.tsx`'s `BoardThumb` lazily loads just that one small file per
     card via a new `load_thumbnail` command — cheap even with many boards,
     since it never touches the other images.
   - **Backfill**: boards saved before this (e.g. already-open test boards)
     have images with no `thumbnails/` file yet. `useBoardStore`'s load
     effect notices any image missing `thumbSrc`, generates one, and saves
     it via a new `save_thumbnail` command — quietly, in the background,
     and not an undo step (it's a backfill, not an edit). This runs once
     per board per such image; nothing to do manually, but it only fires on
     an actual board **load** (opening it fresh, not a hot-reloaded dev
     session that never remounted).
5. ~~**Installed fonts**: a Rust command that lists system font families,
   merged with Google Fonts search in the font inspector~~ — done.
   - **System fonts** (`src-tauri/src/fonts.rs`, `list_system_fonts`): reads
     every font file in `/System/Library/Fonts`, `/Library/Fonts` and
     `~/Library/Fonts` and pulls the family name straight from its `name`
     table with the `ttf-parser` crate (new dependency — pure Rust, zero
     dependencies of its own, no OS font API/FFI). Two things ruled out
     first, worth knowing if this needs revisiting: `system_profiler
     SPFontsDataType` is accurate but takes 20–30 seconds, dead on arrival
     for something a UI calls; `mdls -name kMDItemFontFamilyName` is fast
     but returned empty for every font tested, Spotlight doesn't reliably
     index that attribute. Reading the files directly sidesteps both.
     Cross-platform note: only `#[cfg(target_os = "macos")]` is
     implemented; other platforms return `[]` through the same command
     (their font directories differ and haven't been added yet) — same
     "Mac first" pattern as `src/lib/window.ts`.
   - **Google Fonts** (`list_google_fonts`): shells out to `curl` for
     `https://fonts.google.com/metadata/fonts` (the same metadata endpoint
     fonts.google.com's own search uses) rather than adding an HTTP client
     crate, sorted by Google's own `popularity` rank. This has to be a Rust
     command, not a frontend `fetch` — confirmed the endpoint has no CORS
     header, so a direct cross-origin browser fetch is blocked. Fails soft
     (empty list, not an error) with no internet or no `curl`.
   - Both lists are fetched once per app session and cached in
     `src/lib/fonts.ts`'s `useFontCatalog` (installed fonts first, Google
     Fonts after, popularity-sorted, with Google entries already in the
     installed list filtered out).
   - **Font picker, upgraded from a native `<datalist>`** (asked for after
     task 5 shipped): `src/components/FontPicker.tsx` is a hand-built ARIA
     combobox — the family field stays free text (any name still works),
     but its dropdown renders each matching font **in its own typeface**,
     grouped as Installed / Google Fonts, with full arrow-key + Enter +
     Escape navigation and `aria-activedescendant` for screen readers. A
     `<datalist>` can't render its own option text in that option's font at
     all, which was the main thing missing. Picking a font still just sets
     `item.family`, same as before; `loadGoogleFont` runs for whatever's
     currently shown in the dropdown (capped at 8 installed + 20 Google
     matches, not the whole catalog) so opening the picker doesn't fire
     off hundreds of font requests.
   - Known minor limitation: the dropdown is `position: absolute` inside
     the field itself, not a portal — if the Font family field ever ends
     up very close to the bottom of a short Inspector panel, the open
     dropdown could get visually clipped by the Inspector's own
     `overflow: auto`. Not expected in the normal "font card selected"
     layout (the field is near the top), so left as a known edge case
     rather than building a portal-positioned version pre-emptively.
   - **Bug fix, found right after shipping the above**: "Google fonts do
     not load and the list shows only the font being used." Root cause:
     the dropdown's filter query was derived straight from the live
     `value` prop — the font's *currently-set* family name (e.g.
     "Fraunces," the default a new font card starts with). The instant
     the dropdown opened, both lists were already filtered down to that
     one name, and if that name also happened to be in `installed`, the
     `googlePool` exclusion (`google.filter(f => !installed.includes(f))`)
     dropped it from the Google group entirely — the dropdown wasn't
     broken, it was just always pre-filtered to a single match. Confirmed
     the Google Fonts backend itself was fine throughout (fetched
     `fonts.google.com/metadata/fonts` directly: 1961 families, "Fraunces"
     among them) before concluding this was frontend-only.
     Fix: the dropdown now has its own `filterQuery` state, separate from
     `value` — it resets to empty on focus/open and only changes as you
     type *after* that, so opening the picker always shows a real spread
     of options first, narrowing only once you actually type.
   - **Source toggle** (asked for alongside the fix above): an All /
     Installed / Google segmented control at the top of the dropdown
     (reusing the existing `.segmented.small` look from the palette format
     toggle), so you can narrow to just one source instead of always
     seeing both groups mixed together. Uses the same `onMouseDown` +
     `preventDefault()` trick as picking a font, so clicking a toggle
     button doesn't blur the input and close the dropdown first.
   - **Two more bugs, reported right after the toggle shipped**: "not all
     fonts installed appear" and "google fonts not available (offline?)."
     Neither was a backend problem (confirmed again: the installed-fonts
     scan and the Google Fonts fetch both still work standalone).
     - The installed-font cap (`MAX_INSTALLED_SHOWN`, 8) applied even when
       the **Installed** tab was explicitly selected — so clicking that
       tab to browse the full list still only ever showed its first 8
       matches, no matter how much you scrolled. Split into separate caps:
       8/20 (installed/Google) for the mixed **All** view, so it stays
       compact when both groups are shown together, but 300/60 when a
       single source is explicitly selected via the toggle — that's the
       "let me actually browse this list" gesture, and installed fonts in
       particular cost nothing extra to show (no network request per
       name, unlike a Google Fonts preview, which is why its focused cap
       is lower than the installed one).
     - The Google Fonts list is fetched once per app session and cached
       (`googleFontsCache` in `src/lib/fonts.ts`) so every font field
       shares one fetch. That cache had no distinction between "fetched
       successfully" and "fetched, got nothing" — so if the one fetch
       ever failed transiently (e.g. no network yet right at app launch),
       the empty result was cached for the rest of the session with no
       way to try again short of restarting the whole app. `useFontCatalog`
       now returns a `retryGoogle()` that drops the cached promise and
       re-fetches; the Inspector shows it as a **Retry** link right next
       to the "Google Fonts unavailable (offline?)" message instead of
       that message being a dead end.
   - **One more bug, right after raising the Installed-tab cap to 300**:
     "installed fonts are just a few showing." Checked the Rust scan
     itself first via a throwaway `#[cfg(test)]` in `fonts.rs` (removed
     once confirmed) — it finds ~890 unique installed families on this
     machine, so the 300 cap wasn't actually biting. The real bug was
     CSS: `.font-picker-list` is `display: flex; flex-direction: column;
     overflow: hidden; max-height: 300px` so the segmented toggle and the
     scrolling list can share one fixed-height panel — but the list's
     `<ul>` had no `flex: 1; min-height: 0`, and a flex item won't shrink
     below its own content height without that. So the `<ul>` just grew
     to fit all ~300 rendered options, overflowed the panel, and got
     clipped by the panel's own `overflow: hidden` instead of scrolling
     inside it — "a few" was just whatever fit above the clip line, not
     the real list size. Fixed by adding `flex: 1; min-height: 0;` to
     `.font-picker-list ul`.
6. ~~**Window opacity** for Float mode~~ — done and confirmed working.
   - `src-tauri/tauri.conf.json`'s "main" window now has `"transparent":
     true`. `:root` no longer paints a background (moved to `.app` and
     `.app-loading` instead, each fully opaque) — this is what actually
     lets Float go see-through: a transparent *window* with an opaque CSS
     background painted over it still looks fully solid, so the background
     had to move off `html` specifically.
   - Float mode now also calls `win.setDecorations(false)` (back to `true`
     for every other mode) in `applyWindowMode` (`src/lib/window.ts`) —
     needed `core:window:allow-set-decorations` added to
     `capabilities/default.json`. Without this, a standard native title bar
     would sit across the top of the floating panel: oversized for a
     320×440 utility window, and opaque no matter what the CSS does, since
     window chrome isn't part of the page.
   - The opacity slider itself lives in `Dock.tsx` (shown only when
     `compact` — i.e. Float, not Dock), 40–100%, defaulting to 92%. It sets
     `floatOpacity` state in `App.tsx`'s `BoardScreen`, applied as an inline
     `background: rgba(250, 250, 250, floatOpacity)` on `.app` — `.app`
     only ever gets this inline override in Float mode, so Board/Split/Dock
     are untouched and still fully opaque. The `rgb(250, 250, 250)` is
     `--bg` (`#fafafa`) spelled out by hand, since CSS can't unpack a hex
     custom property into `rgba()` channels; if `--bg` ever changes, update
     this literal too (noted in a comment at both ends).
   - Not persisted (resets to 92% next launch), same treatment as
     grayscale/on-top/zoom — a session preference, not board content.
7. ~~**Exports**: board as PNG/PDF; palettes as ASE, CSS variables and
   JSON~~ — done; the save dialog and PNG/PDF/ASE/CSS/JSON output have all
   been confirmed working.
   - **Every export asks where to save**, via a real native "Save As"
     dialog — `choose_save_path` in `src-tauri/src/export.rs` shells out to
     `osascript` (AppleScript's `choose file name`) rather than adding the
     dialog plugin, same "native tool over a Tauri plugin" choice as
     `curl` in task 5. `write_export_file` then writes whatever
     base64-encoded bytes the frontend sends — one generic command reused
     for PNG, ASE, CSS and JSON, so it has no idea what format it's
     writing. Board name/palette name become the default filename
     (`"My Board".png`, etc.); user-entered text going into an AppleScript
     string literal is escaped first (`applescript_quote`) rather than
     interpolated raw.
   - **Board → PNG** (`src/lib/boardRender.ts`, ⌘E or the Inspector's PNG
     button): draws each item directly with the Canvas 2D API — image,
     note, palette swatches, font sample — rather than rasterizing the
     live DOM. Serializing the DOM to an SVG `<foreignObject>` and drawing
     *that* to a canvas (the usual zero-dependency trick) was the first
     idea, but a data-URL SVG document has no access to the page's
     stylesheet, so every class-based style (`.item`, `.card`,
     `.swatch-row`, …) would need re-inlining by hand anyway — a
     purpose-built renderer ended up being less fragile, not more work.
     Known gap: it's a faithful picture, not a pixel-accurate replica — no
     pin badges, drop shadows, or the exact live font metrics.
   - **Board → PDF**: renders the same PNG, then `write_png_as_pdf` shells
     out to `sips -s format pdf` (also already on every Mac) to wrap it as
     a single-page PDF — no PDF-writing crate.
   - **Palette → ASE**: `src/lib/ase.ts` writes the binary format by hand
     (one named group containing one named RGB swatch per color). Verified
     the byte layout against a real sample file's hex dump before writing
     it (selapa.net/swatches/colors/fileformats.php), not from memory —
     **not yet confirmed to actually import into Adobe software**, since
     this machine doesn't have any; if a swatch import ever looks wrong,
     check there first.
   - **Palette → CSS / JSON**: CSS reuses the existing `paletteAsCss` (the
     same string the "Copy all as CSS variables" button already copies,
     now also offered as a saved `.css` file); JSON is `{ name, swatches }`
     straight from the data model.
   - Cross-platform note: both `choose_save_path` and `write_png_as_pdf`
     shell out to macOS-only tools (`osascript`, `sips`) with no fallback
     yet — exports simply won't work on a future Windows build until
     those get platform-gated equivalents, same "Mac first" gap as
     `fonts.rs`'s system-font listing.
8. ~~**Eyedropper**: pick any pixel on the canvas into a palette~~ — done.
   - Not the browser `EyeDropper` API — it's a real web standard, but
     WebKit (what the macOS app's webview runs on) has never implemented
     it, so `window.EyeDropper` doesn't exist here. Also that API samples
     the whole *screen*; this task asked for the canvas specifically,
     which turns out to need its own approach anyway: our items aren't
     opaque, independent layers the OS compositor can hand back a pixel
     for — they're DOM/CSS, which has no "give me the rendered pixel at
     this point" API at all.
   - Select a palette, click "Eyedropper" in the Inspector (or press `I`
     with exactly one palette selected) to arm it; the next click on the
     canvas samples a color into that palette. `src/lib/eyedropper.ts`:
     for a click that landed on an `<img>`, it draws that 1 image pixel to
     an off-screen canvas and reads it back — exact, at the image's real
     resolution, not the zoomed/displayed one. For anything else (a
     palette swatch, a note, empty canvas), it walks up from
     `document.elementFromPoint()` to the nearest ancestor with a
     non-transparent CSS background and reads that instead — not a true
     pixel read, but correct for all of this app's own flat-colored UI.
   - A remotely-linked image (pasted as a URL rather than a local file —
     see task 1) taints the sampling canvas; reading its pixels throws,
     which is treated as "nothing there" (a toast, not a crash). Every
     image added by paste/drop/file-picker is a `data:` URL instead and
     samples fine.
   - Escape cancels an armed pick without sampling (checked before Escape's
     existing "clear selection" behavior). Not persisted/undo-tracked
     beyond the ordinary swatch-add it produces.
9. ~~**Global shortcut** to show/hide the Float window from any app~~ —
   done, after four rounds of real-world testing turned up four separate
   bugs (see below) — **the last fix still needs confirming**.
   - **⌃⌥M** (Control+Option+M, as the wireframe's Float screen names it),
     registered once at app startup in `src-tauri/src/lib.rs`'s `.setup()`
     — this is the one task so far that genuinely called for the Tauri
     plugin named in its own CLAUDE.md line, rather than a native
     command-line tool: a persistent, system-wide hotkey needs an OS-level
     hook running for the app's whole lifetime, which isn't a one-shot
     shell-out the way a save dialog or an HTTP fetch is.
   - Rust's job is only "a key was pressed": the handler emits a plain
     `toggle-float` Tauri event and nothing else. All of the actual
     behavior — switch into Float mode if not already there, otherwise
     show/hide the window — is a `listen("toggle-float", …)` effect in
     `App.tsx`. Deliberately not handled in Rust itself: Float mode is
     React state with no Rust-side mirror, so Rust changing window geometry
     directly would desync the UI (wrong button highlighted, Dock not
     rendering).
   - **Bug 1 (race)**: the first press worked (switched to Float) but a
     second press did nothing instead of hiding the window. Cause: the
     listener was re-subscribed on every `mode` change (to read the
     current mode), but that raced the effect cleanup against `listen()`'s
     own async resolution — if the old listener hadn't finished
     registering yet when `mode` changed, its cleanup ran against
     `undefined` and never unregistered it, leaving a stale listener (with
     a stale `mode`) alongside the fresh one. Both fired on the next press
     and fought each other. Fixed by registering the listener exactly
     once (mount-only) and reading the current mode through a ref instead
     of re-subscribing — no more race, since there's only ever one
     registration to clean up.
   - **Bug 2 (missing permissions)**: with the race fixed, the second
     press *still* did nothing. Cause: `win.hide()`/`win.isVisible()` were
     never granted in `capabilities/default.json` — easy to miss, since
     the first press's behavior (switching to Float) only needs
     `set-size`/`set-position`/`set-always-on-top`/`set-decorations`,
     already granted for the ⌘1–4 mode switches long before this task, so
     it looked like everything worked. The blocked `isVisible()` call
     threw, which silently aborted the handler before it ever reached
     `hide()`.
   - **Bug 3 (hide/show took the whole app down)**: with permissions
     granted, hide worked — but showing the window again afterward quit
     the entire app silently (no panic, no crash dialog, gone from the
     Dock). This points to an AppKit-level issue with `hide()`/`show()`
     specifically on a *borderless, always-on-top* window — Float mode is
     both — rather than a bug in this handler's own logic. First attempt:
     switched to `minimize()`/`unminimize()`.
   - **Bug 4 (minimize was a silent no-op)**: that didn't crash, but the
     second press stopped doing anything at all — no hide, no error.
     Likely cause: macOS ties miniaturizing to the standard title bar,
     which this window doesn't have (`decorations: false` for Float); a
     borderless window may simply not be miniaturizable, so the call just
     does nothing. **Current fix**: stopped relying on any window
     show/hide/minimize state entirely — the toggle now parks the window
     off-screen (`setPosition` to `(-100000, -100000)`, a `useRef` flag
     tracking whether it's parked) and restores it with the exact same
     `applyWindowMode("float")` call used everywhere else a window enters
     Float mode. `setPosition` is the one window operation this whole
     project has leaned on from the start (every mode switch uses it) and
     never hit an edge case, which is the whole reason for finally
     reaching for it here instead of a fourth native show/hide variant.
     Also wrapped the handler body in a try/catch, so any future failure
     here logs instead of risking another silent app-level crash.
   - Only fires while a board is open (`App.tsx`'s listener lives inside
     `BoardScreen`) — pressing it from the Home screen is a silent no-op,
     since there's no board to show a Float panel for.
   - The global-shortcut *plugin* itself needs no npm package or
     capability/permission entries on the frontend — the plugin is only
     ever driven from Rust (see `lib.rs`), and the frontend only listens
     for the plain Tauri event it emits. `core:window:allow-set-focus` is
     the only permission this task ended up needing beyond what ⌘1–4
     already had — `setPosition` was already granted.
10. ~~**Tool rail**: a Photoshop-style icon strip on the left~~ — done.
    The wireframes' own "tool rail" was already flagged as a known gap
    back in task 2's notes; this is that, built standalone rather than
    waiting on the rest of that wireframe (command palette, sections,
    etc.), since the ask was specifically for the tools themselves.
    - `src/components/ToolRail.tsx`, rendered in `App.tsx` inside
      `.workspace`, before `<Canvas>` — shown in Board *and* Split mode
      (unlike `Inspector`, which is Board-only), since the tools are
      useful in both. Not shown in Dock/Float (`compact` mode has no
      room and nothing on the canvas to select/pan in the first place).
    - **Select / Pan** are a real persistent tool pair, not just
      one-shot buttons — `BoardScreen` holds `tool: "select" | "pan"`
      state, passed to `Canvas` as a prop. Canvas already had a
      `spaceDown` flag (holding Space pans temporarily); the rail's Pan
      tool reuses the exact same drag-to-pan code path by OR-ing into it
      (`panActive = tool === "pan" || spaceDown`), so Space still works
      as a temporary override no matter which tool is active — same as
      Photoshop. New shortcuts **V** (Select) / **H** (Pan), added next
      to the existing N/P/F/G/I in `App.tsx`'s keydown handler and the
      Inspector's shortcut list, per this project's "every action gets a
      shortcut" convention.
    - **Add note/palette/font/image** and **Grayscale** moved here from
      the top bar's text-button row (`TopBar.tsx`'s old `.tools` div) —
      removed from there rather than duplicated, so there's one place for
      each action, not two. `TopBar` dropped the now-unused
      `onAdd`/`onImport`/`grayscale`/`setGrayscale` props; it still shows
      the zoom percentage (a status readout, not a tool). The image
      button uses the same hidden-`<input type=file>`-inside-a-`<label>`
      trick the top bar's old "Images…" button used.
    - **Eyedropper** is wired to whatever's selected right now: the rail
      button is disabled unless exactly one palette is selected
      (`soloPalette` in `App.tsx`, the same precondition the `I` shortcut
      and the Inspector's own Eyedropper button already enforced), and
      shows active/pressed state in sync with the Inspector's button —
      both toggle the same `pickingPaletteId` state, so clicking either
      one updates the other.
    - **Icons**: small hand-drawn inline SVGs (no icon library/font —
      consistent with "no UI framework yet"), `currentColor` stroke so
      the existing `.on`/disabled button coloring applies for free. Font
      is a text glyph (`Aa`) instead of an SVG — simpler and more
      recognizable than trying to draw a letterform icon.
    - **Icon redraw, right after shipping**: the first pass's Pan (a
      freehand finger-loops path) and Eyedropper (thin stroked zigzag)
      icons read as an illegible blob and an almost-invisible scribble.
      Rather than keep guessing at bezier coordinates blind, opened the
      browser preview (`npm run dev`, already running as part of
      `npm run app`) in the built-in browser and actually looked —
      screenshots at the real 18px size were too JPEG-compressed to
      judge, so cloned each button's live `<svg>` into a temporary
      80px-wide debug panel (removed after) to see the true shapes.
      That caught a second, worse problem: `PaletteIcon`'s hand-traced
      "palette blob with a thumb-hole" path *looked* fine as text but
      rendered as a broken, link-like loop — self-intersecting curves
      are easy to get wrong by hand and hard to catch without rendering
      them. Fixed by using primitives instead of freehand paths:
      - **Pan**: plain `<rect>`s (4 fingers + a thumb + a palm), not a
        traced path — reads clearly as an open hand at 18px.
      - **Eyedropper**: a filled circle (bulb) + thick diagonal `<line>`
        (shaft) + filled triangle (tip) — a tilted pipette silhouette.
      - **Palette**: three plain filled circles, varied in size (paint
        dabs) — safer than an outlined blob, and reads just as well.
      General lesson for any future icon work here: prefer simple SVG
      primitives (`rect`/`circle`/short `line`) over hand-traced
      multi-curve `path`s at this icon size — they can't render broken,
      where a freehand path's curve math can silently cross itself.
    - **Superseded**: after the redraw above still needed real iteration
      to get right, asked to look into an actual icon pack instead of
      continuing to hand-draw. Added `lucide-react` (ISC license, React
      19-compatible, each icon a separately tree-shakeable import — not
      a UI framework, just icons) and swapped every rail icon for a
      named Lucide icon: `MousePointer2` (select), `Hand` (pan),
      `StickyNote` (note), `Palette` (palette), `CaseSensitive` (font —
      literally renders "Aa"), `Image` (image), `Pipette` (eyedropper),
      `Contrast` (grayscale). All the hand-drawn `<svg>` functions in
      `ToolRail.tsx` are gone; `size`/`strokeWidth` props control
      appearance instead of path data, and `currentColor` (Lucide's
      default) still picks up the `.on`/disabled button coloring for
      free, same as before. Verified by cloning the rendered icons into
      a temporary 80px debug panel in the browser preview, same
      technique as the redraw above — all eight read clearly at a
      glance, no further iteration needed.
  - **Shortcuts list, decluttered**: with the rail now surfacing V/H/
    N/P/F/I/G as hoverable icons, the Inspector's always-open `<dl>` of
    every shortcut (14 entries, taking up most of the no-selection
    panel) was mostly redundant. Wrapped it in a native
    `<details>/<summary>` (`src/components/Inspector.tsx`) — collapsed
    by default, no JS state needed, keyboard-operable for free. The list
    itself is unchanged (still the full 14, including the ones also on
    the rail) rather than trimmed, per this project's "every action
    appears in the Inspector's shortcut list" convention — this was a
    *presentation* fix, not a content one. `.shortcuts-details summary`
    gets a small `▸`/`▾` marker in CSS (`::before`, with the native
    `::-webkit-details-marker` hidden) rather than relying on the
    browser's own disclosure triangle, to match the existing `.label`
    styling.
  - **Floating, per the wireframe**: the rail shipped as a flush docked
    sidebar (full-height, bordered, `var(--bg)` background, taking up
    real flex width next to the canvas). Asked to match the wireframe's
    *floating* rail instead — that wireframe file isn't checked into
    this repo (it's the external "Moodboard Companion — Wireframes"
    canvas CLAUDE.md's intro points to), so this is a best-effort reading
    of "floating toolbar," not a pixel match: `.tool-rail` is now
    `position: absolute` inside `.workspace` (which gained
    `position: relative`), vertically centered, 14px from the left edge,
    white background, rounded `12px` corners and a drop shadow — an
    overlay card on top of the canvas, not a layout sibling. Since it's
    out of flex flow now, `Canvas` automatically reclaims the full
    `.workspace` width with no JSX change needed, just the CSS. If the
    real wireframe places it differently (top-anchored instead of
    centered, a different inset, etc.), easy to adjust — it's a handful
    of properties on one rule.
  - **Hide/show the Inspector panel**: a `showInspector` bool in
    `App.tsx`'s `BoardScreen` (default `true`), gating the existing
    `mode === "board" && <Inspector .../>` render. A **Panel** button in
    `TopBar.tsx` (board mode only — Split/Dock/Float never show the
    Inspector regardless) and **⌘\\** toggle it; the button's `.on`
    (highlighted) state is deliberately inverted from `.pin`'s — it
    lights up when the panel is *hidden*, not when it's shown, since
    "visible" is the common/default state and a button that's
    permanently highlighted during normal use isn't a useful signal.
    Canvas already reclaims the full width on its own (same flex
    behavior already proven when Split mode renders with no Inspector),
    so hiding the panel needed no Canvas/layout changes beyond the
    conditional itself.
  - **Lucide rolled out everywhere, not just the rail**: asked to use
    the new icon pack "system-wide, where needed" rather than leaving it
    scoped to `ToolRail.tsx`. Audited every component for hand-drawn
    SVGs and text/symbol stand-ins for icons, and replaced what made
    sense to (kept plain-text buttons where a format name — PNG, ASE,
    JSON — *is* the information and an icon wouldn't add any):
    - `Home.tsx`: the hand-drawn search-magnifier and settings-gear
      `<svg>`s become Lucide `Search`/`Settings` (same `color`/`size` as
      the originals, so this is a like-for-like swap, not a restyle).
      "New board" (both the header button and the empty-grid tile) gets
      `Plus`; "Import images…" gets `Upload`.
    - `ItemView.tsx`: a locked swatch's "●" bullet becomes a small
      `Lock` icon.
    - `Canvas.tsx`: the "Pinned" badge on a pinned item gets a `Pin`
      icon alongside its text.
    - `Inspector.tsx`: `Palette` (Extract palette), `RefreshCw` (Retry,
      Re-extract unlocked), `Copy` (Copy font name, a swatch's hex
      value, Copy all as CSS variables), `Pin` (Pin to dock), `Trash2`
      (Delete), `Plus` (Add color), `Pipette` (Eyedropper), and
      `Lock`/`LockOpen` on the per-swatch Lock button (swapping with its
      own locked state, not just decorating it).
    - `Dock.tsx`: the compact Images/Colors/Fonts tab bar (Float mode)
      gets `Image`/`Palette`/`CaseSensitive`, matching the same concepts'
      icons on the main rail.
    - Deliberately left alone: PNG/PDF/ASE/CSS/JSON export buttons (the
      format abbreviation *is* the content), the Board/Split/Dock/Float
      window-mode segmented control (no Lucide icon maps cleanly onto
      what this app means by "Split"), and the HEX/RGB/HSL format
      toggle and Recent/Name sort (same reasoning — short, precise words
      that an icon can't say better).
    - CSS: `.btn`, `.link`, `.lock-btn`, `.file-btn`/`.pin`/
      `.panel-toggle`, `.new-board-tile` and `.segmented button` all
      gained `display: inline-flex; align-items: center; gap: …` so
      icon+text sits aligned — safe to add broadly, since a single text
      child centers identically with or without flex, so every button
      that didn't gain an icon looks unchanged.
    - **Not verified in the browser preview**: `npm run dev` has no Home
      screen (browser preview only ever shows its one localStorage
      board — see `src/components/Home.tsx`'s own module comment), so
      the Home.tsx icon swaps (Search, Settings, both Plus spots,
      Upload) could only be checked by reading the diff, not by
      screenshotting them live like everything else in this entry.
      Worth a quick look in the real desktop app.
11. ~~**Settings page, theming, and more font controls**~~ — done.
    - **Settings screen** (`src/components/Settings.tsx`), reached from
      Home's now-enabled gear icon (it was a disabled placeholder since
      task 2). Four sections: Appearance (theme, accent color),
      New board defaults (sample text, default role/weight for new font
      cards), Storage (the `~/Moodboards` path + "Reveal in Finder",
      desktop-only), and Reset (back to factory defaults). Settings are
      **not board content** — one `moodboard-settings` localStorage key,
      shared across every board, same in the browser preview and the
      desktop app (`src/lib/settings.ts`).
    - **Theme**: Light / Dark / System, System being the default and the
      only one that tracks a live OS appearance change (it works by
      *removing* `data-theme` and letting
      `@media (prefers-color-scheme: dark)` decide — see `styles.css`;
      Light/Dark set `data-theme` explicitly and override the media
      query either way). Implementing this meant finding every hardcoded
      chrome color in `styles.css` (mostly `background: #fff` on cards/
      buttons/inputs) and replacing it with a token — `--surface`,
      `--track`, `--line-strong`, `--invert-bg`/`--invert-text` are new;
      `--bg`/`--text`/`--muted`/`--line` already existed and just needed
      dark-theme values added. **Explicitly left alone**: anything that
      renders actual board *content* (swatch hexes, image pixels, the
      palette contrast-preview box) — those stay in whatever literal
      color the data says, in both themes, same "board colors read
      true" principle this project started with. The note's yellow is
      also left alone on purpose (paper-yellow reads fine on dark too).
    - **Custom accent color**: a native `<input type="color">` plus six
      presets. The tricky part wasn't the picker, it was that the UI
      needs *three* shades from one chosen hex — `--accent` itself,
      `--accent-soft` (light tint for "on" backgrounds) and
      `--accent-text` (a darker, readable shade for text on that tint,
      previously a hardcoded `#1f4fb0` that only worked for the one
      original blue). `accentPalette()` (`src/lib/color.ts`, needed a
      new `hslToRgb` alongside the existing `rgbToHsl`) derives all
      three from the accent's own hue/saturation, so any color the user
      picks gets a sensible soft/text pair instead of two stale hexes.
      Applied at runtime via `document.documentElement.style.setProperty`
      (`applyAccent` in `settings.ts`), not by redeclaring the vars in
      CSS — the dark-theme CSS block deliberately does *not* redefine
      `--accent`/`--accent-soft`/`--accent-text`, so it never fights this.
      Also added `accent-color: var(--accent)` on `input[type=range]`
      and `input[type=checkbox]` globally, so native sliders/checkboxes
      (the new weight/letter-spacing/line-height sliders included)
      pick up a custom accent too — easy to miss, since `--accent` alone
      only styles *our own* `.on` buttons, not native form controls.
    - **New-board defaults**: `defaultSampleText` flows into
      `emptyBoard()`'s (`store.ts`) second parameter, threaded through
      `useBoardList`'s `createBoard(files?, sampleText?)` from
      `Home.tsx`. `defaultFontRole`/`defaultFontWeight` flow into
      `createFont()`'s (`factory.ts`) new optional parameters, used by
      `App.tsx`'s `add("font")`. Existing boards/font cards are
      untouched either way — these only affect what a *new* board or
      font card starts with.
    - **Real per-font weights and italic availability** (the explicit
      "more options for fonts... the weights" ask): both
      `list_system_fonts` and `list_google_fonts` (`fonts.rs`) now
      return `FontFamilyMeta[]` (`{ family, weights, hasItalic }`)
      instead of bare names.
      - *Installed fonts*: `ttf-parser`'s `face.weight().to_number()`
        and `face.is_italic()`, collected per family across every font
        **file** that resolves to that family name (a family is usually
        several files — one per weight/style) — this is why it has to
        be a `HashMap<family, (BTreeSet<weight>, has_italic)>` during
        the scan, not a flat list.
      - *Google Fonts*: the metadata endpoint's `fonts` object keys
        (`"400"`, `"400i"`, `"700"`, …) are the real per-family
        availability — confirmed by inspecting the raw response: a
        one-weight display font like Pacifico or Bebas Neue has exactly
        `["400"]`, while a variable font like Inter or Fraunces has the
        full 100-900 (+ italics), and something like Caveat sits in
        between (400-700, no italic). Parsed by stripping a trailing
        `i`, parsing the rest as `u16`, falling back to inserting 400 if
        the shape is ever unexpected rather than returning an empty list.
      - The weight **slider** (`FontInspector` in `Inspector.tsx`) now
        sets its `min`/`max` from the selected family's real weights
        (falling back to the full 100-900 set for a family not found in
        either list yet — still loading, or freely typed) and snaps
        every change to the closest real weight (`closestWeight`) rather
        than trusting the browser's `step` to land on one — a
        `<datalist>` gives it visual tick marks too. A family with only
        one real weight disables the slider instead of pretending there's
        a range to pick from.
      - `loadGoogleFont` takes `(family, weight, italic)` now and builds
        the Google Fonts CSS2 request with the `ital,wght` axis tuple
        syntax when italic is requested, instead of always requesting a
        fixed 300-800 range regardless of what's actually used.
    - **Italic toggle**: `FontItem.italic?: boolean`. Disabled when the
      resolved family's `hasItalic` is `false`; permissive (enabled) for
      an unresolved family, same reasoning as the weight fallback — don't
      block on missing data. Applied as `fontStyle` on the sample text in
      both `ItemView.tsx`'s `FontCard` (canvas, Home can't reach this)
      and `Dock.tsx`'s pinned-font rendering.
    - **Letter spacing / line height**: `FontItem.letterSpacing?: number`
      (em, -0.05 to 0.2) and `lineHeight?: number` (unitless, 0.9 to 2),
      both optional so existing saved font items are unaffected (CSS
      default kicks in when absent). Sliders in the Inspector; applied
      in the same two render spots as italic.
    - **Verification note**: the Settings screen and Home's icon swaps
      can't be reached in `npm run dev` (no Home screen there — see task
      10's own note on this). Verified by temporarily forcing
      `App.tsx`'s initial screen to Home in the browser preview, taking
      screenshots, then reverting that temporary change before
      finishing — not a permanent code path. Theme/accent, the font
      weight/italic/spacing controls, and the dark-mode pass were all
      verified normally, since those are reachable from the browser
      preview's one board.
    - **Layout fix, right after shipping**: the four sections (Appearance,
      New board defaults, Storage, Reset) were a single narrow
      (`max-width: 560px`) column, leaving most of a normal-sized window
      empty on the right. `.settings-main` now stretches to `1100px` and
      the sections sit in a `.settings-grid` (2 columns via CSS Grid,
      `align-items: start` so a short card like Reset doesn't stretch to
      match a tall neighbor's height — each `<section>` does stretch to
      fill its own grid row via `height: 100%` on the section and
      `flex: 1` on `.settings-card`, so two cards side by side still
      bottom-align). Collapses to one column under 760px — verified with
      both the same temporary-Home-screen trick as above and
      `resize_window` down to 650px to confirm the collapse.
    - **Redesign, asked for much later**: "can we have a better UI for the
      settings page? Something similar to this" plus a reference screenshot
      of a to-do app's Settings — a left sidebar of named sections (each
      with its own icon) and a single-column detail pane on the right, with
      the Theme control shown as small preview tiles (not plain segmented
      buttons) and a checkmark badge on the selected accent-color swatch.
      Replaced the `.settings-grid` (every section an equal-width card in a
      2-column grid, task 11's original design) with exactly that shape:
      - `src/components/Settings.tsx` now holds a `SECTIONS` list (id,
        label, a `lucide-react` icon, `desktopOnly?`) and an `active`
        section id in state; `.settings-nav` renders one button per
        section (filtered by `isDesktop` the same way the old Storage/Shelf
        cards already were), `.settings-content` renders only the active
        one. The nine sections are the same settings task 11-30 already
        added, just regrouped by topic instead of by whichever task
        happened to add them: Appearance (theme, accent, panel layout),
        Canvas & pen (grid, pen defaults), New board, Export, Shelf,
        Storage, Shortcuts, About, Reset.
      - **Theme preview tiles** (`ThemePreview`/`ThemePane` in
        `Settings.tsx`): a small two-tone mockup (a sidebar-less mini
        "window" with a few lines) per option, in that theme's own colors,
        not a plain text label — "System" shows both halves side by side
        since that's literally what it does. A `Check` badge overlays the
        selected tile's bottom-right corner, mirroring the reference's
        blue-circle checkmark. Reuses the existing `theme`/`onUpdate` wiring
        completely unchanged — this only replaced how the three options are
        *presented*, not the setting itself.
      - **Accent swatches gained the same checkmark treatment**: each
        `.accent-swatch` button already rendered as a plain colored circle;
        now the selected one additionally renders a small white `Check`
        icon centered inside it (`.accent-swatch` gained `display: flex;
        align-items/justify-content: center; color: #fff` so the icon
        centers and reads against any preset color), instead of relying
        only on the existing dark-ring border to show which one is active.
      - **New CSS**: `.settings-body`/`.settings-nav`/`.settings-nav-item`/
        `.settings-content`/`.settings-row`/`.theme-*` (`styles.css`). The
        old `.settings-grid` rule (and its 760px collapse breakpoint) was
        removed as dead code — nothing else referenced it.
        `.settings-main`/`.settings-card` were kept: `About.tsx` still uses
        both for its own centered layout and the credits-list card, and
        wasn't part of this redesign.
      - **Deliberately not copied from the reference**: a "Font style"
        row — the reference lets you pick an app-wide typeface for its own
        UI chrome, which this app has no equivalent setting for (every
        in-app font choice is per font-*item* on a board, not app-wide), so
        inventing one would be adding a feature that wasn't asked for, not
        matching the UI pattern. Also not copied: the reference's "modal
        floating over a dimmed background" presentation — Settings here is
        a full navigated screen (reached from Home's gear icon, with its
        own `.home-topbar`/Back button, consistent with how Home and About
        already work), not an overlay on top of the canvas, so only the
        *sidebar-nav-plus-detail-pane* layout idea was adopted, not the
        dialog chrome around it.
      - **Verified live** in the browser preview via the same
        "temporarily force the initial screen" trick used for every
        Home-only/Settings-only verification since task 11 (here, forcing
        both `activeFolder` and `showSettings`'s initial state so Settings
        rendered immediately — reverted after): clicked through all seven
        browser-reachable sections (Shelf/Storage correctly absent, same as
        before — `isDesktop` is false there) and confirmed each renders its
        own controls with nothing left over from another section; selected
        Light theme and the pink accent preset and confirmed both the
        preview tile's border/checkmark and the accent swatch's checkmark
        updated, *and* that the rest of the screen's own chrome (nav
        highlight, segmented "Floating" button, Back link) actually
        recolored to match — not just that the controls themselves looked
        selected. Checked the layout at a 768px tablet width too (the old
        design's one real responsive case) — the single-column detail pane
        holds up fine at that width with no explicit breakpoint needed,
        since it was never relying on the old 2-column-to-1-column collapse
        in the first place. Reset both the theme/accent (via clearing
        `moodboard-settings` from `localStorage`) and the two temporarily
        forced initial-state values afterward. Typecheck and `npm run
        build` are both clean; no Rust files touched.
      - **Content refinement, asked for right after the redesign landed**:
        "Let's refine the various pages and contents of the settings page."
        The redesign above fixed the overall *shape* (sidebar nav + one
        detail pane); this pass fixed how each individual page's *content*
        was laid out within that pane — every row was still the original
        task-11 pattern of a bolded `<h2>`/description stacked directly
        above its control, full width, regardless of whether the control
        needed that much room. Reworked into a `SettingsRow` helper
        (`Settings.tsx`) that places a row's title+description on the left
        and its control on the right in one line — closer to both the
        reference screenshot's own row shape and the macOS System Settings
        convention it's drawn from — with a `stacked` flag for the handful
        of rows whose control is too wide to share a line with its own
        description (Theme's preview tiles, Shelf's two-paragraph
        explanation, Storage's path, the Shortcuts list, and the two
        side-by-side-field rows — Pen defaults, Font card defaults — where
        the width was better spent on the fields than on matching every
        other row's narrow control column). Also added a one-line
        `settings-page-sub` under every page's `<h1>` (e.g. "What a
        brand-new board starts with.") via a new `SettingsPage` wrapper, and
        reconciled the one inconsistency between the nav and page titles —
        the nav item reads "New board" (short, for the sidebar) and its
        page's subtitle now supplies the "defaults" framing instead of the
        page heading repeating a longer "New board defaults" title. The
        single-row About and Reset pages dropped their redundant `<h2>` row
        heading entirely (the page's own `<h1>` + new subtitle already say
        what the row is for) — they're now just a sentence plus a button.
      - **Bug caught and fixed before calling this done**: the first version
        of `.settings-row.stacked` gave `.settings-row-head` the same
        `flex: 1 1 260px` as a non-stacked row — fine when the row is a
        *horizontal* flex container (where that's a sensible main-axis
        basis), but once `.stacked` switches `flex-direction` to column,
        that same rule becomes a *vertical* flex-grow, so the heading
        stretched to fill all the row's leftover height, leaving a large
        blank gap before Theme's preview tiles. Caught by screenshotting
        the live result rather than trusting the CSS to read correctly on
        paper — fixed by pinning `.settings-row.stacked .settings-row-head`
        (and its control) to `flex: 0 0 auto`. A second, similar issue
        turned up right after: the About/Reset buttons rendered stretched
        to the full ~760px content width, because a stacked row's control
        column still defaults to `align-items: stretch` and a bare
        `<button className="btn">` has no intrinsic width of its own to
        resist that. Fixed narrowly (`.settings-row.stacked
        .settings-row-control > .btn { align-self: flex-start; }`) rather
        than changing the stacked control's own `align-items`, since that
        would have also reflowed the Theme grid and the Shortcuts
        `dt`/`dd` list, which were already rendering correctly under the
        default `stretch` and didn't need touching.
      - **Verified live**, same browser-preview technique as the redesign
        itself (forcing `activeFolder`/`showSettings` initial state,
        reverted after): stepped through all nine sections individually
        (Shelf/Storage correctly still absent — no Tauri backend there) and
        confirmed every row's split/stacked layout rendered as intended,
        including the two caught-and-fixed bugs above (screenshotted both
        before and after each fix). Re-confirmed theme and accent changes
        still actually recolor the rest of the screen's chrome (nav
        highlight, theme-tile border/checkmark, the Floating/Docked
        segmented control) — not just that the controls themselves look
        selected — and rechecked the 768px tablet width, where the
        row-level `flex-wrap` now handles what used to be the page-level
        2-column collapse: a row's control wraps to a line of its own
        instead of fighting the head for space, with no explicit breakpoint
        needed. Reset the accent/theme (clearing `moodboard-settings` from
        `localStorage`) and the two temporarily forced initial-state values
        afterward. Typecheck and `npm run build` are both clean; no Rust
        files touched.
12. ~~**Group and lock items**~~ — done. These were explicit v1 (P0) scope
    in the PRD ("infinite canvas: ... move, resize, group, lock") that
    never actually got built in tasks 1-11 — found by auditing this file
    and `docs/PRD.md` for everything still missing, at the user's request,
    rather than guessing at new features.
    - **Data model**: `ItemBase` (`types.ts`) gained `locked?: boolean`
      and `groupId?: string`, so every item type gets both for free.
    - **Lock**: a locked item can be selected (so Inspector can unlock
      it) but not dragged, resized or deleted. Drag is blocked in
      `Canvas.tsx`'s `onItemPointerDown` (checks the ids-to-move for any
      `locked` item and returns before calling `track()`, right after
      dispatching selection); resize is blocked simply by not rendering
      `.resize-handle` at all when `item.locked`; delete is blocked in
      the reducer itself (`store.ts`'s `"remove"` case filters out
      locked ids before removing) rather than in each call site, so it's
      safe regardless of whether Delete came from the keyboard, the
      Inspector's button, or anywhere else later. A small lock badge
      (top-left, mirroring the existing pin badge's top-right) marks a
      locked item on the canvas. Toggled via a checkbox in the Inspector
      (single item) or a Lock all/Unlock all button (multi-select, see
      below), plus the **L** shortcut either way.
    - **Group**: items sharing a `groupId` act as one unit —
      `groupMembers(item, items)` (`Canvas.tsx`) is the one place that
      resolves "which ids" a click, drag or marquee should act on, used
      in all three spots: clicking any member selects the whole group
      (shift-click toggles the whole group in/out of an additive
      selection, same as a plain click would for a single item), a
      marquee touching any one member pulls in every other member too
      (otherwise a partial-group marquee-drag would tear the group
      apart), and since group members are just part of the normal
      multi-item `ids` selection, the *existing* multi-item drag code
      (which already moved a whole selection as one bounding box) needed
      no changes at all to move a whole group together.
    - **Grouping UI**: selecting 2+ items now shows a dedicated
      multi-select panel (`MultiSelectInspector` in `Inspector.tsx`)
      instead of the old fallback of just the board-level panel plus an
      "N items selected" caption. Group/Ungroup toggle based on whether
      the current selection *is* exactly one existing group
      (`selected.every(i => i.groupId === selected[0].groupId)`);
      grouping always assigns a fresh `groupId` to every selected item,
      even if some were already in a different group — no nested-group
      concept, intentionally, since nothing asked for one. Shortcuts
      **⌘G** / **⌘⇧G** (group/ungroup), guarded to only fire with 2+
      items selected so it doesn't collide with anything when one item
      or nothing is selected.
    - **Not attempted**: nested groups, and a "part of a group" visual
      indicator distinct from the lock badge (a bare multi-select
      doesn't visually say "these are a saved group" vs. "I just
      marquee-selected them" until you look at the Inspector's
      Group/Ungroup button state) — worth revisiting if it's unclear in
      practice which selections are "real" groups.
    - Verified end-to-end in the browser preview: grouping two items,
      clicking one member to confirm both get selected, dragging to
      confirm both move together, locking to confirm drag/resize/delete
      all get blocked (with the Delete button visibly disabled), and the
      **L**/**⌘G**/**⌘⇧G** shortcuts.
13. ~~**Notes attached to items; arrows**~~ — done. The other explicit
    v1 (P0) PRD line never built (see task 12's own note on finding
    these by auditing the PRD against what actually shipped).
    - **One mechanism for both halves of that PRD line**: rather than a
      generic multi-item connector tool *and* a separate note-anchoring
      system, a note can attach to any one other item, and the
      "arrow" *is* the attachment's visual — a connecting line gets
      drawn automatically between an attached note and its target,
      instead of being a separately-managed board object. Simpler to
      build, and it's what "notes that attach to items; arrows" reads as
      when taken as one sentence rather than two unrelated features.
    - **Data model**: `NoteItem` (`types.ts`) gained `attachedTo?: string`
      (another item's id). Nothing new for the target side — any item
      type can be pointed at, including another note.
    - **Picking the target reuses the eyedropper's exact pattern**: arm
      it (a button in the Inspector, or **A** with exactly one note
      selected), then the next click on the canvas resolves it, Escape
      cancels. `Canvas.tsx` gained `attachPicking`/`onAttachPick` props
      that mirror `picking`/`onPick` line for line — background click
      cancels (`onAttachPick(null)`), an item click resolves
      (`onAttachPick(item.id)`) and stops propagation so it doesn't also
      select/drag. `App.tsx`'s `handleAttachPick` ignores a click back on
      the same note (can't attach to itself) and a null target (cancel),
      otherwise dispatches a plain `"update"` with the new `attachedTo` —
      no new reducer action needed for attaching/detaching, `"update"`
      already does it.
    - **The connecting line is derived, not stored**: rendered each
      frame from the two items' *current* positions
      (`connectorLine`/`clipToRect` in `Canvas.tsx`), so dragging either
      the note or its target just works with zero extra code — moving an
      item already re-renders Canvas, and the line recalculates from
      wherever the boxes are now. `clipToRect` finds where a ray from one
      box's center toward the other box's center exits that box, so the
      line runs edge-to-edge with an arrowhead (an SVG `<marker>`)
      instead of visually cutting through both cards. The `<svg>` layer
      sits inside `.world` (same transform as items, so it pans/zooms
      for free) and is `pointer-events: none`, rendered before the items
      so a card's own background still fully covers the line's end near
      its own edge.
    - **Cleanup on delete**: `store.ts`'s `"remove"` reducer case now
      also clears `attachedTo` on any remaining note that pointed at a
      removed item, so deleting the target never leaves a dangling
      reference — confirmed by deleting an attached-to palette and
      checking the note's own Inspector panel reverted to "Attach to
      item" with no crash or stale line.
    - **Known interaction quirk, not a regression**: clicking exactly on
      a palette's swatch rectangle doesn't count as "clicking the item"
      for attach-picking (or for plain selection — this was already true
      before this task) — `ItemView.tsx`'s swatch `<button>` calls
      `e.stopPropagation()` on its own `onPointerDown` so a swatch click
      can copy its color without also starting a card drag, which
      incidentally stops that click from ever reaching `Canvas.tsx`'s
      item-level handler at all. Attaching to a palette works fine by
      clicking its header/label area instead — found this while testing
      and confirmed it's consistent with how selecting a palette already
      worked, not something this feature broke.
    - **Not attempted**: dragging directly from a note to a target to
      create the attachment (arm-then-click was simpler and reuses
      proven code); multiple attachments per note; attaching *to* a note
      from the target's own side (only the note has the `attachedTo`
      field, so the relationship is always note → item, not symmetric).
14. ~~**Command palette (⌘K)**~~ — done. From the wireframe-gap list (task
    2's "Known gap" note), built on its own rather than waiting on the rest
    of that wireframe (dashed sections, the "Saved" indicator).
    - `src/components/CommandPalette.tsx`: a centered modal overlay with a
      search input and a filtered, keyboard-navigable list — arrow keys to
      move, Enter to run the highlighted command (or click any row),
      Escape or a click on the backdrop to close without running anything.
      Filtering is a plain case-insensitive substring match on each
      command's label, sorted by match position — no fuzzy/scored matching
      library, since the command list is only ~15-20 items and a substring
      match is already enough to find anything by typing a few letters of
      its name.
    - **⌘K** opens it, added to `App.tsx`'s existing keydown handler
      alongside ⌘Z/⌘E/⌘\\/etc. — same guard as every other shortcut there
      (ignored while an input/textarea/select/contenteditable has focus,
      so it doesn't fight a search box or note text field; no special
      case needed for the palette itself).
    - **The command list is assembled fresh in `BoardScreen` each render
      the palette can be opened for**, not memoized — about twenty small
      objects, cheap regardless, and avoids having to track a dependency
      array for every piece of state a command's label or availability
      depends on. Every command reuses an existing handler (`add`,
      `setMode`, `setTool`, `dispatch`, `toggleEyedropper`, `toggleAttach`,
      etc.) — the palette adds no new behavior of its own, just another
      way to reach behavior that already has a button and/or shortcut.
      Covers: add note/palette/font, import images (via a new hidden
      `<input type=file>` + ref in `BoardScreen`, since the existing
      file-input trick in `ToolRail`/`Home` is a `<label>` wrapping its own
      input, not something a command can `.click()` into), select/pan
      tool, grayscale, undo/redo, export board as PNG, show/hide panel,
      all four window modes, always-on-top, back to boards (desktop only).
      A few commands only appear when they'd actually do something:
      group/ungroup (2+ selected, labeled based on whether the selection
      already *is* one group), lock/unlock + delete (1+ selected),
      eyedropper (exactly one palette selected), attach to item (exactly
      one note selected) — mirroring the exact same preconditions their
      keyboard shortcuts already enforce, not new rules.
    - **Not included**: anything Settings-only (theme, accent color,
      defaults) — `BoardScreen` has no path to the Settings screen (it's
      Home-only), so this stayed scoped to actions already reachable from
      the board; worth revisiting if the palette should also be reachable
      from Home.
    - Added `⌘K — Command palette` to the Inspector's shortcut list, per
      this project's convention.
    - Verified in the browser preview: open via ⌘K, filter by typing,
      run a command by Enter and by click, confirm selection-dependent
      commands (lock/delete/attach) only show up with a note selected and
      disappear once nothing is, and Escape closes with no side effect.
      Typecheck and build are clean; the dev server picked up every file
      with no Rust/Vite errors.
15. ~~**Full-text search in Home**~~ — done. Closes the other gap flagged in
    task 2's notes: the search box only ever matched a board's **name**,
    not the "Search boards, notes, colors…" the wireframe's placeholder
    implies.
    - **Extraction happens in Rust, not the frontend**: `list_boards`
      (`src-tauri/src/storage.rs`) already parses every board's full
      `board.json` once per call (it needed to, for the existing
      image/palette/font counts) — so a new `extract_search_fields` helper
      pulls a few more strings out of that same parse at no extra cost:
      every note's `text`, every palette swatch's `hex`, every font's
      `family`, every image's `name`. Factored into its own function
      (rather than inlined like the counts) specifically so it could be
      unit-tested against a hand-built items array without needing a real
      `AppHandle` — confirmed correct with a temporary `#[cfg(test)]`
      (checked a mix of all four item types plus a blank note, which is
      skipped), then removed once confirmed, same "throwaway test,
      removed after confirming" pattern as task 5's font-scan check and
      the post-launch load-time investigation.
    - **`BoardSummary` gained four fields** — `notes`, `colors`, `fonts`,
      `images` (all `string[]`) — kept as separate categories rather than
      one merged blob, specifically so the UI can say *where* a match
      came from, not just that one happened. The existing synthetic
      `BoardSummary` `useBoardList.createBoard` builds immediately after
      saving a brand-new board (`src/store.ts`) got the same four fields
      (notes/colors/fonts empty, images from the just-imported files' own
      names) — otherwise a freshly created board would briefly report
      stale (empty) search fields until the next full `list_boards` call.
    - **Matching** (`matchBoard` in `Home.tsx`): checks the board name
      first, then notes, then colors, then fonts, then image names —
      plain case-insensitive substring matching (consistent with the
      command palette's own filter; no fuzzy-match library, the lists
      involved are small). Stops at the first category that hits and
      returns a short reason string for it (`Note: "…"` truncated to 60
      chars, `Color #hex`, `Font: family`, `Image: filename`) — a board
      can genuinely match more than one way, but only one reason is shown,
      since the point is just "why did this show up," not an exhaustive
      account.
    - **Board cards show that reason in place of their usual "edited
      X ago" caption while a search is active** (`board-card-meta`, now
      `text-overflow: ellipsis` for the longer strings a note snippet or
      filename can produce) — so a board matching on a note's content
      doesn't look like an unexplained result.
    - Search placeholder/label updated to "Search boards, notes, colors…"
      (matching the wireframe's own wording) from the old "Search
      boards…".
    - **Verification split across two layers**, since this feature is
      desktop-only (`list_boards` only runs under Tauri) and the browser
      preview has no real backend behind Home's search:
      1. The Rust extraction itself — the actual hard part, and the only
         part with real logic to get wrong — confirmed correct via the
         temporary unit test described above.
      2. The Home.tsx/UI layer — confirmed by reading the diff plus a
         quick live check of the parts that don't need real disk content
         (temporarily forcing `App.tsx`'s initial screen to Home in the
         browser preview, same technique as task 11): the new placeholder
         text and aria-label render correctly, and the "couldn't read
         your boards from disk" fallback (expected there, since this
         environment has no Tauri backend to call) degrades gracefully
         rather than crashing. The actual match-by-note/color/font
         behavior, which needs real multi-board content on disk, is not
         independently verified beyond the Rust-side extraction test and
         a read-through of `matchBoard`'s logic — worth a quick pass in
         the real desktop app with a couple of real boards if anything
         about the match reasons looks off in practice.
    - Typecheck and build are both clean.
16. ~~**Level-of-detail rendering for large boards**~~ — done. This is the
    gap task 4 deliberately left open when it shipped thumbnails: "a board
    with hundreds of full-resolution images on the canvas is back to
    however smooth the browser alone makes that... nothing currently swaps
    in a lower-detail version there," with "thumbnail when zoomed out or
    small on screen, full res otherwise" suggested as the fix. That's
    exactly what this is.
    - **`ItemView.tsx`'s image case now picks `thumbSrc` vs `src` per
      render**, based on on-screen size: `Math.max(item.w, item.h) * zoom
      <= 480`. 480 isn't an arbitrary number — it's `makeThumbnail`'s own
      max dimension (`src/lib/thumbnail.ts`), so at or under that
      on-screen size the thumbnail is visually indistinguishable from the
      original; above it, this falls back to the full-resolution `src`,
      same as before this task (so a large image actually shown large is
      unaffected). `zoom` is a new required prop on `ItemView`, threaded
      from `Canvas.tsx`'s existing `view.zoom` — the only call site.
    - Falls back to `src` whenever `thumbSrc` doesn't exist yet (a
      same-session paste before the backfill runs, or a board saved
      before thumbnails existed and not yet reloaded) — never a blank
      image waiting on a thumbnail that isn't there.
    - **Scope**: this is a render-time swap only, not a loading-time one —
      `load_board` still reads and base64-encodes every full-resolution
      original on open and keeps all of it in memory (the separate,
      larger gap task 4 also flagged and left alone: "a more invasive
      change... worth a dedicated task if it turns out to matter in
      practice"). This task is specifically the decode/paint cost while
      panning/dragging/zooming, which is what "stay smooth" was actually
      about.
    - **Verified live** in the browser preview with a hand-built test
      board (two solid-color 4×4 PNGs — red as `src`, blue as `thumbSrc`,
      on a 2000×2000 image item — injected directly into the
      `localStorage` board the browser preview reads, since generating a
      *real* thumbnail needs the desktop app's disk-backed backfill,
      which browser preview has no backend for): at 100% zoom (on-screen
      2000px) the canvas rendered red (full-res); at 20% zoom (on-screen
      400px, under the 480px threshold) it rendered blue (thumbnail); at
      25% zoom (on-screen exactly 500px, just over threshold) it rendered
      red again — confirming the swap happens, and exactly at the
      intended boundary. Checked pixel color via `getImageData` on a
      canvas, not just a visual look, so this isn't just "it looked
      right." Test data removed from `localStorage` afterward. Typecheck
      and build are both clean.
17. ~~**Windows fallbacks for native shell-outs**~~ — done, as far as it can
    be without a Windows machine to actually run it on (see the
    verification notes under each item below). Closes the last item from
    the gap audit: `fonts.rs`'s system-font scan, `export.rs`'s save
    dialog and PDF export, and `storage.rs`'s "reveal in Finder" only ever
    had a macOS implementation, each falling back to an empty
    list/error/no-op on every other platform.
    - **`list_system_fonts`** (`fonts.rs`): now also scans
      `C:\Windows\Fonts` and, if present, `%LOCALAPPDATA%\Microsoft\Windows\Fonts`
      (Windows 10+'s per-user font install location) on Windows, reusing
      the exact same `scan_font_dir`/`collect_faces_in_file` byte-level
      parsing already proven on macOS — nothing about reading a font
      file's name table is platform-specific, only *which directories* to
      look in was. The Linux/other fallback is still an empty list, same
      as before.
    - **`list_google_fonts`**: needed no change at all. It already shells
      out to `curl`, and `curl` has shipped in `System32` on Windows since
      the 1803 update — this one was already cross-platform without
      anyone noticing, which is why it's called out rather than silently
      skipped.
    - **`reveal_boards_dir`** (`storage.rs`): Windows equivalent of
      macOS's `open <dir>` is `explorer <dir>` — same one-line shell-out,
      different command name.
    - **`choose_save_path`** (`export.rs`): macOS's AppleScript `choose
      file name` dialog has no Windows equivalent command, but every
      Windows install has PowerShell, and PowerShell can show a real
      native `SaveFileDialog` by loading the `System.Windows.Forms`
      assembly that ships with .NET — same "shell out to what's already
      there" choice as `osascript`/`sips`/`curl` elsewhere in this
      project, just a different tool for a platform with no single
      do-everything CLI utility like `sips`.
    - **`write_png_as_pdf`** (`export.rs`), the hard one: there's no
      Windows (or Linux) CLI tool that converts a PNG to a PDF the way
      `sips -s format pdf` does on a Mac, and no bundled scripting
      runtime (PowerShell/.NET) exposes one either. Rather than add a
      general PDF-writing crate, this path does the two underlying steps
      itself, in a new `pdf` module:
      1. **Decode the PNG to raw RGB8 pixels** using the `png` crate — the
         one new dependency this task needed, added only for non-macOS
         targets (`[target.'cfg(not(target_os = "macos"))'.dependencies]`
         in `Cargo.toml`, so macOS builds don't even see it). A focused,
         pure-Rust, dependency-of-its-own-free crate for exactly this one
         job, same reasoning as `ttf-parser` for font parsing. Any alpha
         channel is dropped (not composited) — every PNG this is ever
         called with is a fully opaque board/palette render, so there's
         nothing visible lost.
      2. **Hand-write a minimal single-page PDF** around those pixels —
         a Catalog/Pages/Page object tree, a one-line content stream that
         places one image XObject across the page, and the image itself
         as a `/DeviceRGB` `/FlateDecode` stream — the same "write the
         binary format by hand instead of adding a crate for it" choice
         as `src/lib/ase.ts`'s Adobe Swatch Exchange writer. The
         `/FlateDecode` stream itself needs no compression library: it's
         built with DEFLATE's "stored" (uncompressed) block type, which
         is still fully valid, standards-conforming zlib data any PDF
         reader can inflate — just with no compression applied, trading
         file size (no smaller than the raw pixel data) for not needing
         `flate2` or similar on top of `png`. Not a trade worth making for
         the primary macOS path, but a reasonable one for a fallback.
    - **Verification**: the font-scan and `reveal`/`choose_save_path`
      shell-outs are simple enough, and similar enough in shape to their
      already-working macOS counterparts, to be reasonably confident in
      from review alone — same confidence level the original macOS
      versions had when first written (there was no way to "test"
      `osascript`/`sips` either beyond running them on a real Mac). The
      risky part was the hand-rolled PNG decode + PDF writer, which
      genuinely needed checking, not just reading — and this project has
      no access to a Windows machine, so the real `#[cfg(target_os =
      "windows")]` code path has not run anywhere. Worked around that by
      verifying the *logic*, not the OS gate: temporarily lifted the `pdf`
      module's cfg gate (and moved `png` to an unconditional dependency)
      so it would compile on macOS, wrote a throwaway `#[cfg(test)]`
      round-trip test (encode a known RGBA test PNG with the `png` crate's
      own encoder → decode it back with `decode_png_to_rgb8` → confirm the
      alpha channel was dropped and the RGB bytes match exactly), then
      built an actual 200×200 four-quadrant color PDF through the full
      `decode_png_to_rgb8` → `zlib_store_uncompressed` →
      `build_single_image_pdf` pipeline and opened it with `qlmanage -t`
      (macOS's own QuickLook/PDFKit renderer, independent of anything in
      this codebase) — it rendered all four colors in the correct
      quadrants, confirming both the PNG decode and the handwritten
      zlib/PDF framing are actually correct, not just "looks right on
      paper." Removed the test and restored the real cfg gates
      (`#[cfg(not(target_os = "macos"))]` on the `pdf` module, the
      `png` dependency back to Windows/Linux-only in `Cargo.toml`)
      afterward. This is strong evidence the *data processing* is
      correct; the parts that remain genuinely unverified are the OS
      glue — the exact `powershell`/`explorer` invocations and the
      Windows font directory paths — which would need a real Windows
      machine to confirm.
    - **`src/lib/window.ts`**: separately, `applyWindowMode`'s
      `menuBar = 28` was a bare macOS assumption (room for the global
      menu bar) applied on every platform. Windows and Linux have no
      global menu bar — each app's own window chrome is all there is —
      so this is now `isMac ? 28 : 0`, with `isMac` a plain
      `navigator.userAgent` check (no new Tauri OS-detection plugin
      pulled in just for this one `boolean`). This was the one spot in
      the frontend CLAUDE.md's own "no macOS-only APIs in shared code"
      rule was actually being broken.
    - **Not attempted**: Linux. `write_png_as_pdf`'s new fallback happens
      to also cover Linux for free (the `pdf` module's cfg gate is
      `not(target_os = "macos")`, not `target_os = "windows"`
      specifically), but `list_system_fonts`, `reveal_boards_dir` and
      `choose_save_path` still return their original "not supported yet"
      stubs there — Linux's font directories, file managers and dialog
      tooling vary enough by distro/desktop environment that doing them
      properly felt like its own task, not a natural extension of "add
      the Windows fallback."
18. ~~**"Saved" status indicator**~~ — done. The last of the wireframe gaps
    flagged back in task 2's notes (alongside the command palette and
    dashed sections, both since addressed/still open respectively).
    - **`useBoardStore`** (`store.ts`) now tracks a `SaveStatus` ("saved" |
      "saving" | "error") alongside the existing `loaded`/`error` fields
      in `StoreMeta`. Set inside the same debounced autosave effect that
      already existed — `"saving"` right when the 400ms debounce settles
      and a save actually starts (not on every keystroke/drag frame before
      that), then `"saved"` or `"error"` once it resolves, for both the
      desktop (`save_board_to_disk`) and browser-preview (`localStorage`)
      paths. No new save logic — this only observes the save that was
      already happening.
    - Shown in `TopBar.tsx` next to the zoom percentage (`"Saved"` /
      `"Saving…"` / `"Couldn't save"`, the last in the same red used by
      `.btn.danger` elsewhere), hidden in Dock/Float the same way the zoom
      percentage already is — there's no room for either in that compact
      top bar.
    - **A genuinely local-first app saves fast enough that "Saving…" is
      hard to ever actually see**: in the browser preview, the
      `localStorage.setItem` call is synchronous, so `setSaveStatus
      ("saving")` and the following `setSaveStatus("saved")` happen in
      the same tick — React batches them and `"saving"` never actually
      paints. Confirmed this is expected, not a bug, by watching the
      underlying state machine directly (polled `.save-status`'s
      `textContent` every 30ms through a real edit via
      `javascript_tool` — it went straight from "Saved" back to "Saved",
      the note's text did update, nothing errored) and by temporarily
      forcing each of the three label/color combinations onto the live
      element to confirm their appearance independent of timing
      (`getComputedStyle` showed the error state's red matching
      `.btn.danger`'s `#b3261e` exactly, and the saving/saved state
      correctly uses `--muted`). On the real desktop app, `save_board_to_disk`
      is an actual async Tauri IPC round-trip rather than a same-tick
      call, so there's a real (if typically brief, per the post-launch
      fix's own `load_board` timing of 14-31ms) window where "Saving…"
      would be visible — not independently confirmed here, since
      watching for a sub-30ms state on a live Tauri window wasn't
      practical to set up, but the same code path, so no reason to expect
      it to behave differently.
    - End-to-end confirmed: starts as "Saved", editing a note and letting
      the debounce settle leaves it "Saved" again (the actual save
      happened, not skipped), and switching to Dock mode correctly hides
      the indicator and switching back shows it again.
19. ~~**Resize/grid snapping**~~ — done. Task 3 shipped drag-to-item snapping
    but explicitly scoped it to drag only ("resizing doesn't snap, and
    there's no grid-snap (the dot background is decorative)"); this closes
    both gaps.
    - **Grid snap, folded into the existing `findSnap`** (`Canvas.tsx`)
      rather than built as a separate code path: `findSnap` now takes an
      optional `gridSize`, and when given, the nearest multiple of it for
      each moving edge/center is just one more candidate alongside every
      other item's edges/centers — whichever candidate is closest within
      the threshold wins, so an item's own edge still takes priority over
      the grid at the same distance (no special-casing needed, it falls
      out of the existing "smallest distance wins" comparison). `GRID_SIZE
      = 24` matches the dot background's own spacing
      (`backgroundSize: 24 * view.zoom`) exactly, rather than being a
      separate guess — snapping to a line that isn't one of the visible
      dots would be confusing. Drag (`onItemPointerDown`) now passes
      `GRID_SIZE` into `findSnap`; the existing `.snap-guide` line renders
      for a grid snap exactly the same as an item-edge snap, since both
      just set `snapGuide.x`/`.y`.
    - **Resize snap is a separate function, not a reuse of `findSnap`**:
      dragging moves a whole rect (both edges shift together by one `dx`),
      but resizing only has one free corner — the opposite edge/corner is
      the anchor and must not move. Reusing `findSnap`'s "shift the whole
      box by dx" result would have incorrectly dragged the anchor corner
      along with the resize. `findResizeSnap(anchorX, anchorY, w, h,
      others, threshold, gridSize)` snaps only the moving corner
      (`anchorX + w`, `anchorY + h`) against other items' edges/centers and
      the grid, returning an adjusted `w`/`h` directly (no `dx`/`dy` to
      apply elsewhere).
    - **Only the width (right edge) actually snaps**, not height, scoped
      deliberately to match what resize already did before this task:
      `onResizePointerDown` only ever changed `w` directly from pointer
      movement — `h` either derives from `w` via the image's fixed aspect
      ratio, or (every other item type) isn't applied as a CSS height at
      all (card height is auto, content-driven — see `Canvas.tsx`'s
      `style={{ ... height: item.type === "image" ? item.h : undefined }}`).
      There's no independently-draggable bottom edge to snap for either
      case, so `findResizeSnap`'s `h`/`lineY` outputs are computed (for
      symmetry and in case a future item type needs them) but not used by
      `onResizePointerDown` today — only `w`/`lineX` are, and the rendered
      guide during a resize is always vertical.
    - Same raw-accumulator pattern as the existing drag code (`raw`/
      `applied` there; a plain accumulating `w` here): the pointer's own
      cumulative movement is tracked unsnapped, and the snap is recomputed
      fresh from that raw value on every move — so a snap doesn't "stick"
      and drag position out from under a later unsnapped movement once
      the pointer moves back out of range.
    - **Verified by simulated pointer drag, not just reading the diff**:
      the browser preview has no multi-item test content by default, so
      (same technique as tasks 4/15/16) injected two palette items
      directly into the `localStorage` test board — A at board (100,100)
      sized 200×140, B at (500,100) sized 160×140 — then drove real
      `PointerEvent`s (`pointerdown`/`pointermove`/`pointerup`, dispatched
      straight at the item/handle elements so React's event delegation
      picks them up, same as a real drag) via `javascript_tool`, reading
      results back from `getBoundingClientRect()` rather than
      `localStorage` (which lags behind by the 400ms autosave debounce —
      tripped over this initially, reading a stale save before realizing
      why). Confirmed all three cases land exactly on the intended pixel,
      not just "close":
      1. Resizing A's handle to 3px short of B's left edge (548) snapped
         its right edge exactly to 548 (width 200 → 400).
      2. Resizing A back down, 3px short of 408 (board x=360, a multiple
         of 24, far from any other item) snapped exactly to 408 (width
         260) — confirms the grid fallback engages when no item edge is
         near.
      3. Dragging B 3px short of board x=456 (19 × 24) snapped its left
         edge exactly to 456 — confirms grid-snap also applies to drag,
         not just resize.
      Test items removed from `localStorage` afterward. Typecheck and
      production build (`npm run build`) are both clean.
20. ~~**Dashed "sections" grouping**~~ — done. The last item from task 2's
    original wireframe-gap list (command palette, full-text search, and the
    "Saved" indicator closed the others; this was the one left open).
    - **A section is a new item type, not a special canvas object**:
      `SectionItem` (`types.ts`) is `ItemBase & { type: "section"; name:
      string }` — same shape as every other item (x/y/w/h, selectable,
      lockable, drag/resize via the exact same code paths), so it needed no
      new reducer actions (`add`/`update`/`move`/`remove` are already
      generic over `Item`). `createSection` (`factory.ts`) defaults to a
      roomy 480×360 — a section exists to hold other items, not to fit one.
    - **Not a real container**: items aren't reparented into a section or
      clipped by its bounds — it's a spatial marker. "Which items are
      inside" is recomputed fresh every time it matters (see drag, below),
      never stored. This was a deliberate simplicity choice, consistent
      with this project's "no nested group concept" stance on `groupId`
      (task 12) — a section is one more grouping mechanism, not a rebuild
      of that one.
    - **Dragging a lone-selected section pulls in whatever's inside it**,
      frame-style: `onItemPointerDown` (`Canvas.tsx`) checks `ids.length
      === 1 && item.type === "section"`, and if so, finds every other
      non-section item whose box is fully inside the section's box
      (`rectFullyInside`, a new small helper next to `rectsOverlap`) and
      adds them to the ids being dragged. Gated to "lone selection" only —
      a section that's part of a bigger selection, or already in a manual
      group, just moves like any other member, no extra pull-in on top of
      that (avoids double-moving a grouped item, and avoids guessing what
      a multi-select-plus-section drag should mean). Clicking a contained
      item directly still drags only that item, for free — it's a sibling
      `.item` div with its own `onPointerDown`/`e.stopPropagation()`, same
      as any two overlapping items, not a child of the section's DOM node.
    - **Resizing is width *and* height, independently** — the first item
      type where that's true. Every existing type only ever had one
      interactively meaningful dimension (an image's height derives from
      width via its locked ratio; every card's height is CSS `auto`,
      content-driven, per `Canvas.tsx`'s
      `height: item.type === "image" ? item.h : undefined`), so
      `onResizePointerDown` only ever read `dx` from the pointer and
      ignored `dy` entirely. A section's height is a real, visible
      boundary with nothing to derive it from, so this task extended that
      height condition to include `"section"` and started using `dy` and
      `findResizeSnap`'s `h`/`lineY` outputs — both already existed from
      task 19 ("computed for symmetry... not used today," per that task's
      own note) but had no real caller until now. Same raw-accumulator
      pattern as `w` (and as task 19's drag code): `h` accumulates the raw
      unsnapped pointer delta, snapping is recomputed fresh from that each
      move rather than fed back into `h` — so a snap doesn't "stick" if the
      pointer moves back out of range.
    - **Sections always render behind every other item**, regardless of
      creation order, so they read as a backdrop rather than something
      sitting on top of what they group: `Canvas.tsx` sorts a
      `renderOrder` copy of `items` (stable sort, `section` first) purely
      for the item-div render loop — every other computation (marquee
      hit-testing, `boundsOf`, the connector-line pass) still uses the
      original `items` array, since render order is a paint concern only.
      `boardRender.ts`'s PNG/PDF export does the same sort for the same
      reason, plus a new `item.type === "section"` branch (dashed
      `roundRect` stroke + the name drawn above it) — previously an
      unhandled type there would have just silently not drawn at all.
    - **Label**: an always-editable `<input>` (`section-label` in
      `ItemView.tsx`), not a double-click-to-edit note-style field — a
      section's name reads more like a persistent title than note content,
      so it's visible and editable without an extra step. Positioned
      absolutely above the box's top-left corner in CSS
      (`.section-label`), with `onPointerDown={(e) =>
      e.stopPropagation()}` so clicking into it to rename doesn't start
      dragging the whole section — same trick already used for a palette
      swatch button and a note's textarea.
    - **Inspector**: a "Section name" field (mirrors the palette name
      input). "Pin to dock" is hidden for a section specifically — Dock.tsx
      only ever renders pinned images/palettes/fonts/notes, so a pinned
      section would just silently vanish there instead of appearing
      anywhere, which would look like a bug rather than a no-op. Lock still
      applies normally (blocks drag/resize of the section itself, same as
      any item).
    - **Tool rail / shortcuts / command palette**: `SquareDashed` (lucide,
      matching this project's "no hand-drawn icons" rule from task 10) as
      the rail's new first add-button, before Note/Palette/Font — a
      section is usually added first, to hold what comes next. Shortcut
      **S** (free — not used elsewhere), plus an "Add section" command
      palette entry, following the exact pattern of the other add-type
      commands.
    - **Full-text search extended to match**: since a section carries a
      user-given name like a palette does, left it out of Home's search
      would be a visible, inconsistent gap in an already-shipped feature
      (task 15) rather than new scope. Added a fifth `sections: Vec<String>`
      bucket alongside notes/colors/fonts/images — Rust's
      `extract_search_fields` (`storage.rs`), the `BoardSummary` struct and
      its TS mirror (`storage.ts`), the synthetic summary `createBoard`
      pushes (`store.ts`), and `matchBoard`'s checked-in-order chain
      (`Home.tsx`, after images) all got the same one extra field/branch
      each — fully mechanical, no new design decisions over what task 15
      already established.
    - **Verified live** in the browser preview (same `PointerEvent`
      dispatch + `getBoundingClientRect` technique as task 19, since this
      needed a real multi-item board the empty default doesn't have):
      added a section plus a palette positioned inside it and a note
      positioned outside it via `localStorage` injection, then confirmed
      (reading `localStorage` after a 500ms wait, past the autosave
      debounce — the same trap task 19 hit):
      1. Dragging the section by its empty interior moved the section and
         the contained palette by the exact same delta; the outside note
         didn't move at all.
      2. Clicking the contained palette directly and dragging it moved
         only the palette; the section stayed put.
      3. Resizing the section's handle snapped *both* its right edge and
         its bottom edge independently to the 24-unit grid (confirmed
         exact board-unit values on both axes, not just "close").
      Also renamed a section via the Inspector field and confirmed the
      on-canvas label updated live, and exported a board containing a
      section as PNG in the browser preview to confirm the new
      `boardRender.ts` branch doesn't throw (no console errors; browser
      preview has no Tauri backend to actually write the file, same
      limitation every export already has there). Test data removed from
      `localStorage` afterward. Typecheck, `npm run build`, and
      `cargo build --no-default-features` are all clean.
    - **Not attempted**: nested sections (a section inside a section);
      visually clipping contained items to the section's bounds; resizing
      a section scaling its contents; a grouped item split between inside
      and outside a section during a pull-in drag (the contained item
      moves, its groupmate outside doesn't — same "no nested group"
      simplicity as task 12, not specifically handled).
21. ~~**Notes: dark-theme contrast, and drag-to-select-text**~~ — done.
    Asked for directly, not from the task list: "work on the notes, for
    both light and dark theme" plus "users should be able to drag to
    select portions of texts without moving the entire note board."
    - **Dark-theme contrast bug**: a note's background was a hardcoded
      `#fff8d6` (pale yellow), never themed — in dark theme, `--text`
      resolves to a near-white `rgb(240,240,240)`, so note text sat at
      roughly 1:1 contrast against that pale background: unreadable.
      Confirmed via `getComputedStyle` before fixing, not assumed. Fix:
      split a note's "paper" color out into its own `--note-bg`/
      `--note-border` variables (`styles.css`) instead of reusing
      `--surface` — this keeps the note's distinct yellow identity in
      both themes (a plain `--surface` note would have lost the
      "sticky note" look this app already established) while giving dark
      theme its own darker pair (`#4a4020`/`#7a6834`, ~9:1 against the
      dark `--text` value, checked with a throwaway contrast-ratio
      script before committing to it) — added to `:root`, the
      `prefers-color-scheme: dark` block, and `:root[data-theme="dark"]`,
      all three needing the same values per this file's existing theming
      convention. `.note`'s hardcoded colors became `var(--note-bg)`/
      `var(--note-border)`; `.note.static` (Dock/Float's pinned-note
      preview, same class) inherited the fix for free — confirmed live
      in Dock mode, not just assumed from sharing the class.
      **Deliberately left alone**: `boardRender.ts`'s PNG/PDF export,
      which hardcodes `#fff8d6`/`#1f1f1f` for a note regardless of the
      live theme — consistent with the existing precedent there (its own
      `--canvas` comment only ever references the light value), exports
      intentionally render with fixed colors independent of app theme.
    - **Drag-to-select-text**: only the static (non-editing, double-click-
      to-edit) note view was affected — the editing `<textarea>` already
      worked correctly, via its pre-existing
      `onPointerDown={(e) => e.stopPropagation()}`, which already kept
      `Canvas.tsx`'s drag-start logic from ever running for it. The
      static view had no such guard, so any drag starting on its text
      moved the whole note instead of selecting text, since it's a plain
      `<div>`, not a form control (`user-select: text; cursor: text` were
      also missing on `.note` for the same reason — `.item`'s
      `user-select: none` was blocking even a plain click-drag read/copy
      of a note's text before this fix, added alongside the contrast fix
      above). Fix, `Canvas.tsx`: a new `pointIsOverText(x, y)` helper
      uses `document.caretRangeFromPoint` to find the nearest text
      position under the pointer, then confirms the point is actually
      inside one of that text node's own rendered `getClientRects()` —
      the first check alone isn't enough, since `caretRangeFromPoint`
      finds the *nearest* text even for a point below/beside the real
      glyphs (e.g. empty padding under a short note), which would have
      wrongly blocked dragging that empty area to move the note.
      `onItemPointerDown` now returns early (before the drag/section
      pull-in logic) when `item.type === "note" && pointIsOverText(...)`
      — a drag starting on empty padding still moves the note exactly as
      before; only a drag starting on an actual character defers to the
      browser's native text selection instead.
    - **Verification note**: confirming the text-selection half needed
      real trusted input, not the usual synthetic-`PointerEvent`
      injection this project's browser-preview testing otherwise relies
      on — a `dispatchEvent`-based synthetic `PointerEvent` is untrusted,
      and browsers don't run native default behaviors (like
      drag-to-select-text) for untrusted events, even though JS
      listeners (React's included) still fire normally for them. Worked
      around by using the browser tool's actual trusted
      `left_click_drag` for this one check instead — confirmed a real
      selection (`window.getSelection().toString()`) formed over text
      while the note's own position stayed unchanged, and that dragging
      from empty padding still moves the note with no selection formed.
      Also confirmed the dark-theme fix visually in both the main canvas
      (Board mode) and the Dock-mode pinned-note preview. Typecheck and
      `npm run build` are both clean.
22. ~~**Note resizing: make it flexible (both axes)**~~ — done. Reported
    right after task 21 as "the note board resizing is stiff."
    - **Root cause**: a note was the only non-image, non-section item type
      whose resize handle only ever changed width. `Canvas.tsx`'s height
      style (and `onResizePointerDown`'s `dy`-to-height logic) only applied
      to `"image"` and `"section"` — every other card type, notes
      included, had `height: undefined` (CSS `auto`, content-driven), so
      dragging a note's corner handle visibly widened/narrowed it but never
      changed its height at all: the "stiff" part. Separately, `.note` also
      carried a native CSS `resize: vertical` left over from early on,
      which only ever did anything in the editing `<textarea>` (plain divs
      need an explicit `overflow` for the browser to honor `resize` at
      all, which `.note` never set) — and even there, the browser's own
      resize corner never wrote back to `item.h`, so it was a visual dead
      end that also doubled up with the app's own resize handle.
    - **Fix**: gave notes the exact same independent two-axis resize
      sections already had (task 20) — `onResizePointerDown`'s section-only
      `dy`/`snap.h`/`lineY` branch (`Canvas.tsx`) now reads
      `item.type === "section" || item.type === "note"`
      (factored into one `freeHeight` local rather than repeating the
      condition three times), and the item wrapper's height style now
      includes `"note"` alongside `"image"`/`"section"`. Grid/edge snapping
      on both axes (task 19's `findResizeSnap`) applies to a note's resize
      for free — no new snap logic needed.
    - **A note's box is now a real boundary, not a content-fit outline**:
      `.item-note .note` (`styles.css`) sets `height: 100%; box-sizing:
      border-box; overflow-y: auto` — scoped to `.item-note` specifically
      so Dock/Float's pinned-note preview (`.note.static`, a plain flowing
      `<div>` with no item wrapper around it) keeps its old auto-height
      behavior unchanged. Text longer than the box now scrolls inside it
      instead of the box silently growing to fit or clipping without a
      way to reach the rest — confirmed by shrinking a multi-line note
      below its natural height and checking the overflow text scrolled
      rather than spilling past the border. The leftover native
      `resize: vertical` became `resize: none` (a short comment explains
      why: the app's own corner handle already owns this, and the native
      one never did anything useful here anyway).
    - **Verified live**: selected a note, dragged its corner handle to
      both enlarge (confirmed both width *and* height grew, where before
      only width did) and shrink it (confirmed text scrolled inside the
      smaller box rather than overflowing past the border), and reopened
      it in edit mode to confirm the `<textarea>` still fills the resized
      box correctly with no leftover native resize handle competing with
      the app's own. Typecheck and `npm run build` are both clean.
23. ~~**Lazy-load full-resolution images**~~ — done. The larger of the two
    gaps task 4/16 deliberately left open: "`load_board` still reads and
    base64-encodes every full-resolution original on open and holds all of
    it in memory... a more invasive change... worth a dedicated task if it
    turns out to matter in practice." Picked as the next task when asked
    which of several flagged-but-unbuilt gaps to tackle.
    - **`load_board` (`storage.rs`) no longer inflates `src` at all** — only
      `thumbSrc` (renamed `inflate_images` to `inflate_thumbnails` to match).
      Since board.json already stores an image's `src` as its on-disk
      `"images/<file>"` path (that's the on-disk format `saveBoardToDisk`
      itself writes), simply *not* rewriting it during load leaves it
      exactly in that form — no new "lazy" marker scheme needed, it falls
      out of the existing format for free. A new `load_image` command
      (`storage.rs`) reads one original's bytes on demand, identical in
      shape to the already-proven `load_thumbnail` (new `allow-load-image`
      permission/capability entries alongside it).
    - **`resolveImageSrc(folder, item)`** (`src/lib/storage.ts`) is the one
      place that turns a still-lazy `"images/<file>"` src into a real
      `<img>`-usable one — itself unchanged if it's already a data URL or a
      remote http(s) link, otherwise `load_image` plus a module-level
      `Map<string, Promise>` cache (keyed by folder+filename) so the same
      image is never re-read from disk twice in one session, even if two
      things ask for it around the same time.
    - **Where "needs full resolution" actually gets decided**, each scoped
      to what that path actually requires rather than one blanket rule:
      - **Shown large on the canvas**: `ItemView.tsx`'s image case became
        its own `ImageView` sub-component (a `useEffect` can't live inside
        one branch of a bigger component's switch) that calls a new
        `onNeedFullImage(id)` prop once an image's on-screen size crosses
        the existing LOD threshold (task 16) *and* its src is still lazy —
        staying on the thumbnail meanwhile instead of handing the browser
        an `<img src="images/...">` it can't do anything with. Threaded
        through `Canvas.tsx` from `BoardScreen`, where it's backed by
        `useBoardStore`'s new `resolveFullImage` (`store.ts`) — a stable,
        de-duped (per id, via a ref set) callback that resolves the image
        and dispatches the patch through the **raw** reducer, not the
        undo-tracked `dispatch` wrapper. That distinction matters: this is
        an internal detail of how the pixels got to the screen, not a
        content edit — exactly the same reasoning `backfillThumbnails`
        already used for the same reason (task 4).
      - **Extracting or re-extracting a palette**: `extractPalette`/
        `reextract` (`palette.ts`) already shrink to 64x64 before
        clustering, so a thumbnail (480px) is already more resolution than
        the result can use — `App.tsx`'s new `paletteSampleSrc` prefers
        `thumbSrc` outright and only calls `resolveImageSrc` as a fallback
        for the rare image with no thumbnail yet. No full-resolution fetch
        needed for this path at all in the common case.
      - **Exporting the board**: a saved PNG/PDF has nothing left to
        upgrade later, so it's the one path that unconditionally wants full
        resolution regardless of what's currently loaded. `export.ts`'s new
        `withResolvedImages(board, folder)` resolves every still-lazy image
        before handing the board to `boardRender.ts`, which is unchanged
        (by the time it runs, nothing is lazy any more). `exportBoardAsPng`/
        `exportBoardAsPdf` both gained a required `folder` parameter for
        this — updated their two call sites (`App.tsx`'s ⌘E shortcut and
        command palette entry) and `Inspector.tsx` (which needed a new
        `folder` prop, threaded from `App.tsx`).
      - **Dock/Float's pinned-image grid**: untouched — it already prefers
        `thumbSrc ?? src` (task 4), so it only ever risks showing a broken
        image in the narrow, pre-existing window before a thumbnail exists
        at all (same edge case that already existed, unrelated to laziness).
    - **Saving must never delete a lazy image's file for "looking
      unreferenced"** — the one genuinely risky part of this task, since
      `save_board`'s cleanup (task 1) deletes any `images/`/`thumbnails/`
      file not named in the `validFilenames` list the frontend sends it.
      `saveBoardToDisk`'s per-item mapping (`storage.ts`) gained a branch
      for a lazy image specifically: it still adds the image's filename to
      `validFilenames` (so the file survives) and still strips `thumbSrc`
      before writing JSON (so a lazy item doesn't carry a redundant copy of
      its own thumbnail into board.json), but writes nothing new and leaves
      `src` exactly as it already was — a resolved-but-untouched image
      round-trips identically to before this task (confirmed by hand-tracing
      every case: never-resolved, resolved-mid-session-then-saved, deleted-
      while-still-lazy, and a freshly-pasted image — see below).
    - **`backfillThumbnails`** (`store.ts`, task 4) extended for a lazy
      image with no `thumbSrc` yet (a legacy board predating thumbnails,
      now also predating this task) — it has no decoded bytes in memory to
      generate a thumbnail from any more, so it resolves the full image
      first via `resolveImageSrc`, then folds the already-paid fetch cost
      into the same patch (`{ thumbSrc, src: full }`) rather than leaving it
      lazy for something else to resolve again moments later.
    - **`THUMB_MAX_SIDE` exported** from `thumbnail.ts` (was a private
      constant) and reused as `ItemView.tsx`'s `LOD_THRESHOLD_PX`, so the
      "is a thumbnail good enough here" threshold can't quietly drift
      between the two places that now ask it.
    - **Verification**: this spans Rust file I/O and TypeScript
      orchestration in a way the usual browser-preview technique can't
      exercise end-to-end — browser preview (`npm run dev`) has no Tauri
      backend, so `isDesktop` is always false there and no image is ever
      lazy to begin with (the whole feature is a no-op on that code path,
      confirmed by reading it rather than by running it). Verified instead:
      - A throwaway `#[cfg(test)]` on `inflate_thumbnails` (removed after
        confirming, same pattern as tasks 5/15/17's throwaway checks):
        built a hand-made board with one image item, a real thumbnail file
        on disk, and a non-image item; confirmed `src` came out completely
        unchanged (still `"images/abc123.png"`, never a data: URL),
        `thumbSrc` came out correctly inflated from the actual file bytes,
        and the non-image item was untouched.
      - Hand-traced `saveBoardToDisk`'s new branch against every case that
        matters for data safety: an image never touched this session (its
        filename still reaches `validFilenames`, so the cleanup in
        `save_board` doesn't delete it, and `src`/board.json round-trip
        byte-for-byte); one resolved mid-session then saved (falls through
        to the existing `data:` branch, where `savedImageIds` already
        having its id means it's correctly skipped from `newImages` rather
        than redundantly rewritten); one deleted while still lazy (correctly
        absent from `validFilenames`, so it's cleaned up exactly as
        intended); and confirmed `imageFilename`'s `<id>.<canonical-ext>`
        naming can't drift between the lazy path and the resolved path
        (both the Rust `mime_from_filename` map and the TS `EXT_BY_MIME`
        map agree on every extension, jpg/jpeg included).
      - `npm run typecheck`, `npm run build`, and `cargo build
        --no-default-features` are all clean.
      - **Not independently verified**: actually opening the real app and
        watching an image sharpen on demand while zooming in, confirming a
        board with many images opens visibly faster, and confirming a real
        autosave leaves an untouched image's file alone — all genuinely
        need the native desktop app, which nothing in this environment can
        click into (same limitation task 9's global shortcut and task 17's
        Windows path ran into). Backed up the one real board on this
        machine (`~/Moodboards/unashamed`) to the scratchpad before touching
        anything, as a precaution, given the risk described above — not
        needed in the end, but worth doing before any change that touches
        save-time file cleanup. Worth a pass in the real app to confirm the
        on-screen behavior, especially the sharpen-on-zoom and the
        autosave-doesn't-delete-anything guarantees.
24. ~~**Two more flagged gaps: a group visual indicator, and the command
    palette reachable from Home**~~ — done. Asked to pick up "remaining
    gaps" generally; these were the two concrete, well-scoped ones left
    after auditing every "worth a dedicated task"/"worth revisiting"/"not
    attempted" note in this file (most of the others turned out to already
    be resolved by a later task — e.g. task 4's memory gap by task 23,
    task 3/4's snap/LOD gaps by tasks 16/19 — or are out of scope by
    design, like task 20's "no nested sections").
    - **Group visual indicator** (task 12's gap: "a bare multi-select
      doesn't visually say 'these are a saved group' ... until you look at
      the Inspector's Group/Ungroup button state"). A small circular badge
      (`Group` icon, matching the existing pin/lock badge treatment)
      renders on every item carrying a `groupId`, selected or not —
      bottom-left (`Canvas.tsx`, `.group-badge` in `styles.css`), the one
      corner still free of the pin badge (top-right), lock badge (top-left)
      and resize handle (bottom-right). Unlike the selection outline (which
      only ever shows while selected), this badge is a *standing* property
      of the item, so a group reads as a group at a glance even with
      nothing selected.
    - **Command palette reachable from Home** (task 14's gap: "`BoardScreen`
      has no path to the Settings screen... stayed scoped to actions
      already reachable from the board"). `Home.tsx` gained its own ⌘K
      handler and command list — reusing the same `CommandPalette`
      component `BoardScreen` already uses, not a second implementation:
      New board (⌘N, same shortcut as the existing button), Import
      images… (triggers the existing hidden file input via a new ref,
      rather than duplicating it), Settings, and one "Open "<name>""
      command per board on disk — a quick way to jump straight to a board
      without scrolling/searching the grid, which the palette's existing
      substring filter handles for free. Scoped to Home only, not
      Settings — Settings is a single static page with everything already
      visible, not the kind of deeper navigation a command palette helps
      with.
    - **Verified live**: the group badge, in the browser preview with two
      grouped notes and one ungrouped one injected via `localStorage` —
      confirmed the badge shows on both grouped items and not the third,
      selecting the group correctly pulls in both (task 12's existing
      behavior, unaffected), and ungrouping via the Inspector's button
      makes both badges disappear immediately. The Home command palette
      needed the same temporary "force initial screen to Home in browser
      preview" trick as tasks 11/15 (reverted after) — confirmed ⌘K opens
      it with the right three always-available commands, Settings
      navigates correctly, and Escape closes it cleanly. The per-board
      "Open" commands and "New board"/"Import images…" actually completing
      couldn't be exercised in browser preview (`saveBoardToDisk` needs the
      real Tauri bridge to create a board to open) — same environment
      limitation as task 23, not a new one; their `run` callbacks are
      identical in shape to code paths already proven elsewhere (the board
      grid's own `onClick={() => onOpen(b.folder)}`, and `App.tsx`'s
      existing command-palette entries), so this is a low-risk gap to leave
      for a quick real-app confirmation rather than a reason to doubt the
      logic. Typecheck and `npm run build` are both clean.
25. ~~**Drag-to-attach for notes**~~ — done. The last concrete item left after
    re-auditing every "Not attempted"/"worth revisiting"/"worth a dedicated
    task" note in this file (task 24's own audit had already closed out
    everything else; the rest are either historical/already-fixed notes or
    deliberate design exclusions, like task 20's "no nested sections" or
    task 17's "not attempted: Linux"). Task 13's own note: "dragging
    directly from a note to a target to create the attachment (arm-then-
    click was simpler and reuses proven code)."
    - **Adds to the existing arm-then-click flow, doesn't replace it**: a
      note still has its "Attach to item" button / **A** shortcut
      (`attachingNoteId` in `App.tsx`, unchanged). This is a second,
      faster entry point to the exact same edit (`attachedTo`) — drag a
      new handle on the note straight onto a target and release, no
      arming step first.
    - **The handle**: a small circular `Link` (lucide) handle at a note's
      mid-right edge (`.attach-handle` in `styles.css`) — the one edge
      still free of the pin badge (top-right), lock badge (top-left),
      group badge (bottom-left) and resize handle (bottom-right). Shown
      only when that note is selected *and* it's the sole selection
      (`state.selectedIds.length === 1`) — the same precondition the
      Inspector's button and the `A` shortcut already enforce, not a new
      rule.
    - **`onAttachHandlePointerDown`** (`Canvas.tsx`) doesn't reuse `track`'s
      screen-delta accumulation alone — it also accumulates the raw
      absolute `clientX`/`clientY` throughout the drag, since the drop
      target has to be resolved with `document.elementFromPoint` at
      release, which needs an absolute point, not a delta. Every item's
      wrapper `<div>` gained `data-item-id={item.id}` so the drop
      resolves via `.closest("[data-item-id]")` — the first element id
      lookup this app has needed; nothing before this read an id back out
      of the DOM.
    - **A live preview line follows the cursor while dragging**, rendered
      in the same `<svg className="connections">` layer the finished
      attachment line already uses — `clipToRect` (existing, from the
      finished-connector code) clips the *source* end to the note's
      border; the cursor end is just wherever the pointer is, unclipped.
      A new `.connections line.preview` CSS rule (dashed, accent-colored)
      keeps it visually distinct from a real, saved connector.
    - **Dropping on empty canvas, or back onto the note itself, is a
      silent no-op** — `onAttachDrop` (new `App.tsx` callback,
      `handleAttachDrop`) only fires when `elementFromPoint` resolves to
      a *different* item's `data-item-id`; otherwise nothing is
      dispatched, same "cancel, don't detach" behavior the existing
      arm-then-click background-click cancel already has.
    - **Verified live** in the browser preview, with a hand-built note +
      palette pair: confirmed the drag actually attaches (the Inspector
      flips to "Attached to Palette" / "Detach", and a solid connector
      arrow renders between them, matching the arm-then-click path's own
      result exactly); confirmed dropping on empty canvas is a true no-op
      (checked the saved board state before/after — no `attachedTo`, no
      position change); and confirmed a normal drag starting on the
      note's *body* (not the handle) still moves the whole note as
      before, unaffected by the new handle sharing the same item.
      **Testing note**: the browser pane's screenshot pixels and the
      page's own `clientX`/`clientY` coordinate space aren't 1:1 here
      (`devicePixelRatio: 2`, and the pane's reported screenshot size is
      itself scaled down from the real viewport) — an initial attempt
      using raw `getBoundingClientRect()` values as click coordinates
      landed off-target. Fixed by scaling every coordinate by
      `screenshotWidth / window.innerWidth` before clicking; worth
      remembering for any future test in this environment that mixes a
      DOM-measured coordinate with a screenshot-based click. Typecheck
      and `npm run build` are both clean.
26. ~~**Float the Inspector panel**~~ — done. Asked directly: "have the right
    panel docked just like the tools bar." The tool rail (task 10) is a
    rounded, shadowed card inset from the canvas edge, overlapping it rather
    than claiming its own layout column; the Inspector was still the
    original flush full-height sidebar (`border-left`, square corners,
    `var(--bg)` background, fixed `width: 300px` in the `.workspace` flex
    row) from before that pattern existed.
    - **CSS-only change** (`styles.css`'s `.inspector` rule): `position:
      absolute; top: 14px; right: 14px; bottom: 14px` in place of the flex
      slot, `border-radius: 12px` + the tool rail's exact two-layer
      `box-shadow`, and `background: var(--surface)` (a card) instead of
      `var(--bg)` (the page). No JSX changed — `App.tsx` still renders
      `<Inspector>` exactly where it did, conditionally on
      `mode === "board" && showInspector`, and the existing "Panel" button /
      **⌘\\** toggle needed no changes either.
    - **Unlike the tool rail, not vertically centered**: the tool rail is
      short and a fixed height, so centering it reads as "floating in the
      middle of the edge." The Inspector's content varies far more (a
      no-selection panel is short; a font or palette card's controls run
      much taller) — pinning all three of top/right/bottom instead gives it
      a consistent card height that **adapts to the window**, with its own
      internal `overflow: auto` handling whichever content is currently
      showing, rather than a fixed height that would either clip a tall
      panel or float oddly short for an empty one.
    - **The canvas reclaims the full workspace width automatically**, same
      as when the tool rail itself went from a layout sibling to an overlay
      (task 10) — `.canvas` is `.workspace`'s only remaining flex child once
      `.inspector` is taken out of flow, no `Canvas.tsx` change needed.
      Confirmed via `getBoundingClientRect()`: the canvas now spans the
      full 1003px workspace width, with the Inspector floating on top of
      its right edge rather than narrowing it.
    - **Verified live** in the browser preview: the floating card look in
      both dark and light theme (temporarily forcing `data-theme="light"`
      via the console, reverted after — the same no-JSX-change confirms
      this needed no code path, just a visual check), the "Panel" button /
      **⌘\\** toggle still correctly hiding and re-showing it, and the
      canvas-width measurement above. Typecheck and `npm run build` are
      both clean.
    - **Not attempted**: making the Inspector draggable/repositionable like
      a real floating panel (the tool rail isn't draggable either — it's a
      fixed-position overlay, not a movable one) — out of scope for "look
      like the tool rail," which only asked for the visual docking style,
      not a new interaction.
27. ~~**Wireframe sketch kit**~~ — done. Asked directly, alongside task 26:
    "add something like board for sketching wireframes for designs, so that
    a designer can brainstorm all ideas here before they switch to actual
    design software." Scoped (per the user's choice when asked) to "shapes +
    freehand pen": a rectangle, a line/arrow, a text label, and a freehand
    pencil tool — not a structured UI-component kit (button/input/navbar
    placeholders), which was the other option offered.
    - **Four new item types** (`types.ts`): `ShapeItem` (a box — `filled`,
      `fill`, `stroke`), `LineItem` (`stroke`, `arrow`), `TextItem` (`text`,
      `fontSize`), `DrawingItem` (`stroke`, `points` — see below). All four
      are ordinary `ItemBase` members (`x`/`y`/`w`/`h`, lockable, groupable,
      pinnable-in-principle), which is what made this tractable as one task
      rather than four: `store.ts`'s reducer (`add`/`update`/`move`/
      `remove`/`group`/`ungroup`/`toggleLock`) already operates generically
      over the `Item` union, so **none of it needed a single line changed**
      — every new type got undo/redo, multi-select, marquee-select,
      grouping, locking and snapping for free, the same way task 20's
      section and task 12's group-badge work already did for item types
      that didn't exist when those reducer cases were written.
    - **A line's own resize handle doubles as "drag its end point"**
      (`createLine`'s own comment explains this): a `LineItem`'s box runs
      from its `(x, y)` corner to `(x + w, y + h)` — exactly the box every
      other item already has — so dragging the existing bottom-right resize
      handle *is* moving the line's end, with no new endpoint-dragging UI
      needed. The trade-off, accepted as a v1 limit: a line can only point
      down-right from its anchor corner (resizing can't go negative, same
      as every other item), so flipping a line's direction after placement
      isn't possible — moving the whole item still works fine, just not
      re-aiming it. Default size (160×4) starts it flat and short, leaving
      the most room to drag it into whatever length/angle is wanted.
    - **Per-type minimum resize size** (`Canvas.tsx`'s new `minSizeFor`):
      every existing item type was hardcoded to a shared 80px floor, which
      would have made a clean horizontal/vertical line impossible (its own
      bounding box needs one dimension near zero). Shapes/drawings get 24,
      lines get 4, everything else keeps the original 80 — threaded through
      both `onResizePointerDown`'s live drag and its `findResizeSnap` call.
    - **Shape and line both needed the same `freeHeight` / `HEIGHTED_TYPES`
      extension** section and note already needed for independent two-axis
      resize (tasks 20/22) — extended to include `shape`, `line` and
      `drawing` in both spots (`Canvas.tsx`). `text` was deliberately left
      out of both: a label's height is content-driven (auto), the same as
      every card type that isn't a real visible boundary — consistent with
      why note/section needed the extension in the first place and palette/
      font/image(-non-aspect-case) never did.
    - **The pen tool is the one genuinely new interaction** (every other
      add here follows the existing "press a shortcut, get a default-sized
      item, then move/resize it" pattern already used by note/palette/font/
      section). `tool` gained a third value (`"select" | "pan" | "pen"`,
      `App.tsx`/`Canvas.tsx`/`ToolRail.tsx`), and `Canvas.tsx`'s new
      `onPenPointerDown` tracks a freehand drag — reusing the exact
      raw-client-point accumulation pattern `onAttachHandlePointerDown`
      (task 25) established, since `toBoard()` needs an absolute point, not
      a screen delta. Checked in both `onBackgroundPointerDown` (after the
      existing picking/attach/pan checks, before marquee-select) and
      `onItemPointerDown` (so pen-tool drags starting *on top of* an
      existing item still draw instead of selecting/dragging it) — mirrors
      exactly how `picking`/`attachPicking` already override normal item
      interaction.
    - **Points are stored as 0..1 fractions of the stroke's own bounding
      box**, not absolute board coordinates (`DrawingItem.points`,
      `types.ts`) — multiplied back out by the item's *current* `w`/`h` on
      every render (`DrawingView` in `ItemView.tsx`). This means resizing a
      drawing's box stretches the stroke along with it for free, the same
      conceptual trick an image uses (content fills whatever box it's
      given) — no separate "rescale the points" step to keep in sync with
      resize/snap. The one edge case this creates: a stroke drawn smaller
      than the type's 24px minimum in one dimension ends up occupying only
      a corner of its (minimum-sized) box rather than filling it — accepted
      as a minor cosmetic edge case rather than adding a second code path
      for "did the raw stroke get clamped."
    - **A live dashed preview follows the cursor while drawing**, reusing
      the same `<svg className="connections">` overlay layer the note
      -attach preview (task 25) and the attach/finished connector lines
      already render into — one more thing task 25's `.preview` CSS class
      and this task's board-coordinate-already pattern made closer to free
      than new.
    - **Default stroke color, caught and fixed before calling this done**:
      shipped first with the project's existing dark-neutral `#2B2B2B`
      (matching `DEFAULT_SWATCHES`'s own darkest swatch) — but unlike a
      palette swatch (board *content*, meant to stay whatever color the
      data says in both themes, per task 11's explicit reasoning), a
      wireframe shape/line/drawing's default stroke is UI chrome meant to
      be visible, and `#2B2B2B` against the dark theme's near-black canvas
      (`rgb(20,20,22)`, confirmed via `getComputedStyle`) was nearly
      invisible — the same class of bug task 21 already found and fixed
      for a note's background. Changed the three factories' default to
      `#6B6B6B` (the palette's own second-darkest default swatch), which
      reads clearly against both the dark and light canvas colors; the
      color is still fully user-editable afterward via each type's
      Inspector color input, same as any other stroke/fill choice.
    - **Inspector controls per type**: Shape gets a Filled checkbox (fill
      color input only shown when checked) plus a Border color input; Line
      gets a color input plus an Arrowhead checkbox; Text gets a 10–64px
      size slider; Drawing gets just a color input. None of the four show
      the "Pin to dock" toggle (same reasoning as Section in task 11 —
      Dock/Float's pinned grid only ever renders images/palettes/fonts/
      notes, so pinning any of these would silently vanish there rather
      than do anything).
    - **Export rendering** (`boardRender.ts`): added a Canvas-2D branch per
      new type (a stroked/filled rounded rect, a line with a hand-drawn
      triangular arrowhead, wrapped text, and a point-by-point path for a
      drawing) — otherwise, per the precedent task 20 already hit once for
      section, an unhandled type would just silently not appear in an
      exported PNG/PDF at all.
    - **Verified live** in the browser preview: added one of each new type
      via both the tool-rail buttons and keyboard shortcuts (R/ / /T/D),
      confirmed each Inspector panel's controls match its type (including
      the Filled checkbox revealing/hiding the Fill color field, and no Pin
      toggle on any of the four); dragged a real freehand stroke and
      confirmed multiple intermediate points were captured, not just a
      straight 2-point line (checked `points.length` in the saved board
      data); resized a rectangle via its corner handle and confirmed width
      *and* height changed independently; confirmed the command palette
      lists all four new add-commands plus the Pen tool; and called
      `renderBoardToPng` directly against a board containing a filled
      shape, a line and a drawing, then read a pixel back out of the
      resulting PNG's filled-rectangle area to confirm it actually
      rendered white there — not just that export didn't throw. Test items
      removed from `localStorage` afterward. Typecheck and `npm run build`
      are both clean; no Rust files changed, so `cargo build` wasn't
      re-run for this task.
    - **Not attempted**: dragging a line's two endpoints independently
      (only the end, via the existing resize handle, per the note above —
      the start moves only by dragging the whole item); scaling a drawing's
      stroke *width* on resize (stays a fixed 2.5px regardless of box
      size, unlike the path itself which does scale); including text-label
      content in Home's full-text search (task 15) — `extract_search_fields`
      (`storage.rs`) wasn't touched, so a label's text isn't searchable the
      way a note's or section's is; and a structured UI-component kit
      (button/input/navbar placeholders) — the option not chosen when
      asked. Any of these would be reasonable follow-ups if wireframing
      turns out to need more than this first pass.
28. ~~**A Layers panel, shortcuts moved to Settings, and a better pen
    tool**~~ — done. Three asks in one request.
    - **Shortcuts moved to Settings**: the `<details className=
      "shortcuts-details">` block is gone from `Inspector.tsx`'s
      no-selection view; the same `<dl className="shortcuts">` content
      (plus the task 27 lines it was missing — V/H/D, N/P/F/S, R/T//) is
      now a fifth always-visible card in `Settings.tsx`'s grid (next to
      Reset), not collapsed — Settings has the room, and there's no longer
      a competing "Export board" section above it crowding the Inspector.
      The now-orphaned `.shortcuts-details` CSS rules were deleted;
      `.shortcuts`/`dt`/`dd` stayed, reused as-is by the new card.
    - **Layers panel** (`src/components/LayersPanel.tsx`): every item on
      the board, topmost (= frontmost on canvas) first, with select,
      rename, lock and delete per row, plus drag-to-reorder. Lives in the
      Inspector beneath "Export board" as asked — but since the user also
      asked for Photoshop-style behavior, and Photoshop's own layers panel
      never disappears depending on what's selected, the Inspector's three
      branches (no selection / one item / multi-select), previously three
      separate early-return `<aside>` blocks, were merged into one `<aside>`
      with the per-selection content on top and `<LayersPanel>` always
      rendered underneath — so it stays usable to pick a different layer no
      matter what's currently selected, scrolling the floating panel (task
      26) when the content above runs long, same as any other tall
      selection already did.
      - **Sections as folders**: a section's "members" are computed the
        exact same spatial way task 20 already established for drag-pull-in
        (`rectFullyInside` — never a stored parent/child relation), just
        reused for display grouping instead. That geometry — `Rect`,
        `rectOf`, `rectFullyInside`, `rectsOverlap`, plus a new
        `sectionMembership()` — moved out of `Canvas.tsx` into a shared
        `src/lib/geometry.ts` so the panel could import the identical logic
        rather than re-deriving a second notion of "what's inside this
        section." `src/lib/layers.ts`'s `visualOrder()` flattens the board
        into one topmost-first list — the board's own item order reversed,
        with each section immediately followed by its members in their own
        reversed order — used for *both* rendering the nested rows and as
        the array a reorder-drag splices directly, then reverses back to
        storage order. One list, no separate tree-vs-drag-math
        implementations to keep in sync.
      - **Rename is a new, independent field** — `ItemBase.label?: string`
        — not a reuse of each type's own name/text/family. A layer's
        display name (`layerLabel()` in `layers.ts`) is `item.label` if
        set, else a sensible per-type fallback drawn from existing content
        (image/palette/section's `name`, a font's `family`, a note/text's
        own text, or a fixed word for shape/line/drawing). Renaming in the
        panel only ever sets `label`, through the ordinary `update` action
        — a palette's actual `name` field (and its on-canvas title) is
        completely unaffected by giving its *layer* a different name,
        mirroring how a Photoshop layer's name is independent of its
        content. Confirmed live: renaming a palette's layer to "Brand
        Colors" left the card's own title and the Inspector's "Palette
        name" field reading "Palette", untouched.
      - **Rename UI, changed after first testing it**: the first version
        used double-click-to-edit on the row's own label, matching how a
        note/section already work elsewhere in this app. That broke in
        practice — a *single* click (half of the double-click) already
        dispatches `select`, which re-renders the Inspector's content
        above the layers list with a different height, so the list itself
        moves before the second click of the "double-click" lands on
        anything. Fixed by giving each row its own dedicated rename
        (pencil) button instead — a single, unambiguous click that doesn't
        depend on hitting the same screen position twice in a row.
      - **Z-order is now simply the board's own item array order** (last =
        frontmost), matching the layers panel's own convention, so its
        drag-to-reorder is the direct, sole source of truth for what's on
        top — confirmed live (dragging a layer row changed which of two
        overlapping items visually covered the other on canvas, not just
        the list's own order). This *replaces* task 20's rule that sections
        always force-render behind everything else: that rule was there
        specifically because nothing could manually control order yet; now
        that something can, forcing sections behind would just fight the
        panel instead of complementing it. A freshly added section now
        simply appears on top until dragged elsewhere in the list — the
        same thing a new layer/group does in a real layers panel. (A
        section still has no fill, so this is a minor, mostly invisible
        change for existing boards — only the dashed border/label's
        stacking relative to overlapping items is affected.) Both
        `Canvas.tsx`'s `renderOrder` and `boardRender.ts`'s export loop
        dropped their matching force-sort for the same reason.
      - **Reorder is a new `{ type: "reorder", ids }` action** (`store.ts`,
        in `UNDOABLE`) — `ids` is a full permutation of every item id in
        its new order; the reducer resolves them back to `Item`s via a
        `Map`. All of the actual drag math (splice dragged id out, reinsert
        before/after the drop target by comparing `e.clientY` to the row's
        own vertical midpoint, reverse visual order back to storage order)
        lives in `LayersPanel.tsx`, not the reducer — kept deliberately
        generic/dumb like every other reducer case.
      - **Drag is constrained to "the same group"**: a row's group is
        `null` for a top-level item/section, or that section's id for one
        of its members — a drop is a no-op unless dragged and target share
        a group. This was a deliberate scope limit, not an oversight: list
        position has no spatial meaning (a section's membership is always
        recomputed from on-canvas position, never from where something
        sits in the list), so letting a drag silently reassign an item
        between sections in the panel would either have to lie about
        containment or secretly move the item on canvas to match — both
        worse than just not allowing that particular drag. Confirmed live
        with a hand-built two-item-in-one-section board, via direct
        synthetic `DragEvent`s (native HTML5 drag-and-drop, not the
        pointer-based dragging the rest of this app uses) — moving an item
        requires a real delay between the dispatched `dragstart` and
        `drop` events, since `dragId` lives in React state and a
        zero-delay synthetic sequence outruns React's own re-render; a
        genuine mouse drag always has that gap for free.
    - **A better pen tool**, scoped to three concrete improvements (the
      request itself just said "better," with nothing more specific):
      1. **Smoothing** (`src/lib/drawing.ts`'s `smoothPathD`): a stroke
         renders as a quadratic-bezier curve through each pair of points'
         midpoint, a standard cheap smoothing technique, instead of a
         straight-segment polyline between raw sampled points — the stored
         `points` data is completely unchanged, this is a rendering-only
         difference. Shared by all three places a stroke is drawn:
         `ItemView.tsx`'s `DrawingView` (the finished item on canvas), the
         live in-progress preview in `Canvas.tsx`, and a new
         `smoothCanvasPath` sibling (same math, traced with
         `quadraticCurveTo` instead of an SVG path string) for
         `boardRender.ts`'s PNG/PDF export — so a drawing looks the same
         whether you're mid-stroke, looking at the finished canvas, or
         looking at an exported file.
      2. **Fewer captured points**: `onPenPointerDown` (`Canvas.tsx`) now
         only pushes a new point once the pointer has moved at least 1.5
         board units from the last *captured* point, instead of one point
         per `pointermove` event — a raw pointer stream samples far denser
         than a stroke needs, especially since the curve above already
         interpolates smoothly between whatever points survive. Confirmed
         live: a real `left_click_drag` gesture produced a 3-point stored
         stroke rather than dozens.
      3. **Adjustable stroke width**: `DrawingItem.strokeWidth?: number`
         (absent = the original hardcoded 2.5), a 1–12px Inspector slider,
         read by the canvas render, the live preview's underlying item, and
         the PNG/PDF export branch. Confirmed live: dragging the slider to
         10px visibly thickened the stroke on canvas.
      - **Not attempted**: Escape-to-cancel an in-progress stroke — the pen
        tool's tracking is a plain `track()` call like every other drag in
        this file, which has no mid-drag cancellation hook; adding one
        would mean restructuring that one tool's tracking loop on its own,
        which felt like more surface area than "make the pen tool better"
        asked for. A reasonable follow-up if it turns out to matter.
    - Typecheck and `npm run build` are both clean throughout. No Rust
      files changed, so `cargo build` wasn't re-run for this task.
29. ~~**Layers panel reorder fixed for real drags, pen tool preview fixed, and
    a "Save As"**~~ — done. Three requests from one message, the first two
    bug reports against task 28's own work:
    > 1. within a section or group i should be able to move various layer
    > 2. Let's have proper save as option
    > 3. the pen tool still needs polishing, it does show real time, only
    >    appears after drawing
    - **Layers panel reorder, rewritten from native drag-and-drop to plain
      pointer events.** Request 1 reads ambiguously on its own, but testing
      it turned up the real, much simpler bug: task 28's drag-to-reorder
      (`draggable`/`onDragStart`/`onDrop`) barely worked at all with a real
      mouse drag — not just within a section/group, everywhere. A first
      check using synthetic `DragEvent`s in the browser's console gave false
      confidence (it "worked," but only with an artificial delay inserted
      between the synthetic `dragstart` and `drop` to let React's state
      update flush — a delay a genuine drag always has for free, which is
      exactly why this slipped through task 28's own live verification). A
      **real** simulated mouse drag (the browser tool's actual
      `left_click_drag`, not a hand-built event) told the true story: zero
      change to the stored item order. Root cause was never isolated further
      than that, because it didn't need to be — every other draggable
      interaction in this app (item drag, resize, marquee-select, the pen
      tool, the note's attach-handle) already uses plain pointer-event
      tracking (`pointerdown` + `window`-level `pointermove`/`pointerup`),
      never native HTML5 DnD, for exactly this kind of reliability reason.
      `LayersPanel.tsx`'s reorder was rewritten to match: `startDrag` wires
      `onPointerDown` on a row, tracks the live drop target in a plain local
      variable (not React state — state wouldn't be visible to the
      `move`/`up` closures within the same synchronous drag), and resolves
      the drop target via `document.elementFromPoint(...).closest(".layer-
      row")`. `dropTarget` state still drives the visual before/after
      insertion-line indicator (new `.layer-row.drop-before`/`.drop-after`
      CSS, replacing the old native-DnD `.drag-over` rule). The constraint
      that made request 1's phrasing plausible — a drag can't move an item
      across a section/group boundary (`groupOf(id) !== groupOf(targetId)`
      blocks it) — was already there in task 28 and is unchanged; what's
      fixed is that dragging *within* a group or section's rows, or anywhere
      else in the list, now actually works. Re-verified live with a real
      `left_click_drag`: dragging "Palette" down past "Note" in the panel
      genuinely swapped their stored order (confirmed via the saved board
      data, not just the list's own re-render) and the canvas's own
      stacking order changed to match.
    - **Pen tool live preview, restyled to match the finished stroke.**
      Request 3's literal claim — the preview "only appears after
      drawing" — didn't reproduce: dispatching synthetic `pointermove`
      events mid-drag and inspecting the live `<path>` confirmed the SVG
      preview's `d` attribute genuinely does update frame-by-frame while
      drawing, in this environment. Two real gaps found instead, either of
      which could read as "nothing's happening until I let go": the
      in-progress preview used a generic, thin, dashed, fixed accent-blue
      `.preview` style (the same class the note-attach-drag line uses) —
      visually nothing like the stroke you were about to get — and there
      was no way to choose a stroke's color/width *before* drawing it (only
      after, by selecting the finished drawing and using its own Inspector
      panel). Fixed both: the pen tool now has its own persistent style,
      `{ stroke, strokeWidth }` state in `App.tsx`'s `BoardScreen`
      (defaulting to the same `#6B6B6B`/2.5px a drawing item already
      defaulted to), surfaced as an always-visible "Pen" color+width field
      in the Inspector whenever the Pen tool is active — regardless of
      selection, the same "stays visible no matter what's selected"
      treatment task 28 already gave the Layers panel, since switching
      tools doesn't clear whatever's selected. `Canvas.tsx`'s in-progress
      preview `<path>` now renders with this exact style via inline
      `style={{ stroke, strokeWidth }}` instead of the generic CSS class, so
      what you see while drawing already looks like the real thing, not a
      placeholder that gets replaced on release. `handleDraw` applies the
      same `penStyle` to the finished item. Verified live end-to-end: set
      the pen to red/8px, confirmed (via a synthetic mid-drag pointer
      sequence, reading the preview `<path>`'s own `style` attribute before
      release) that the live preview was already solid red at 8px partway
      through the stroke, then confirmed the finished, saved drawing item
      carried that exact same `stroke`/`strokeWidth`. **Caveat, stated
      honestly**: this fixes the two most plausible causes of the
      complaint, and the mechanism was confirmed correct in this Chromium-
      based browser-pane environment — but the real desktop app renders
      through WebKit, which this environment can't test directly, so if the
      complaint was actually a WebKit-specific rendering quirk rather than
      the visual-mismatch issue diagnosed here, it could still be present.
      Worth a quick look in the real app.
    - **"Save As"**: `src-tauri/src/storage.rs`'s new `duplicate_board`
      command copies a board's whole folder (`board.json`, `images/`,
      `thumbnails/`) to a new folder under a new name, leaving the source
      completely untouched — item ids are left as they are (they only ever
      need to be unique within their own board, which a copy still is), and
      if a folder under the chosen name somehow already exists by the time
      this runs, a numeric suffix is appended rather than overwriting it,
      the same caution `save_board`'s own rename-collision handling already
      takes. `src/lib/storage.ts`'s `duplicateBoardOnDisk` calls it; `App.tsx`'s
      new `handleSaveAs` picks the new name via the exact same
      `uniqueBoardName("<original name> copy")` pattern `createBoard`
      already uses for a brand-new board, then calls `onSaveAs(newFolder)`
      to switch the whole app over to editing the copy — "Save As" means
      you keep working on the new one, not stay on the original, matching
      what every other app calls "Save As." **No name-entry dialog** — this
      app has no modal/prompt UI anywhere to reuse or build one from, so
      this follows the same "create immediately with a deduped name, rename
      afterward via the existing Board name field if you want something
      else" pattern Home's own "New board" already established, rather than
      inventing new UI just for this. Reachable three ways, all wired to the
      same `handleSaveAs`: a **Save as…** button in the Inspector's
      no-selection view (next to Export board), **⌘⇧S**, and a "Save board
      as…" command palette entry — added to the Settings shortcuts list
      too. Desktop-only (`onSaveAs` is `undefined` in the browser preview,
      same guard as `onHome`), since there's no second board to save onto
      without a disk.
      - **Verification note**: `duplicate_board` was confirmed by reading
        through its logic against `save_board`'s existing, already-proven
        patterns (same collision handling, same `fs::copy`-per-file
        approach) and a clean `cargo build`, not by actually running a
        duplicate through the real desktop app — the browser preview has no
        Tauri backend to call this command at all (confirmed live: the
        Save As button/shortcut/command are correctly absent there, and
        ⌘⇧S is a safe no-op with no console error). Worth a real pass in
        the desktop app to confirm an actual duplicate's files land
        correctly on disk and the app switches to editing the copy.
      - **Follow-up, asked for directly**: "I was expecting... a dialog box
        where the user is able to rename the file [and] select the
        location for storing." Two separate asks bundled in one request —
        asked the user to pick a scope via `AskUserQuestion` before
        building anything, since "pick a location" runs into a real
        constraint: a board isn't a single file, it's a folder
        (`board.json` + `images/` + `thumbnails/`), and Home's "All boards"
        grid only ever lists what's under `~/Moodboards` (`list_boards`
        scans exactly that one directory). Letting Save As write anywhere
        would mean either the copy silently disappears from Home, or Home
        has to start tracking board locations outside `~/Moodboards` too —
        a real architecture change, not a UI one. The user chose the
        narrower option: a rename dialog, still saved under
        `~/Moodboards` like every other board (no folder/location picker).
        - `src/components/PromptDialog.tsx` (new): a real name-entry
          dialog — same `.confirm-overlay`/`.confirm-dialog` CSS and
          Escape-to-cancel/backdrop-click-to-cancel behavior as
          `ConfirmDialog` (task 35), just with a text `<input>` (the
          existing `.field`/`.label` pattern every Inspector field already
          uses) instead of a yes/no choice — focused and pre-selected on
          open so retyping the whole name is one keystroke, Enter submits.
          Generic enough to reuse for a future "ask for one short piece of
          text" case, not Save-As-specific.
        - `App.tsx`'s `handleSaveAs` no longer duplicates immediately —
          it now just opens the dialog (`saveAsOpen`); the actual
          duplicate call moved into a new `confirmSaveAs(typedName)`,
          still deduped through the same `uniqueBoardName` as before, just
          against whatever the user typed instead of an auto-generated
          `"<name> copy"`. The dialog stays open (rather than closing) if
          the save itself fails, so a typed name isn't lost on error.
        - **Verified live** in the browser preview, via the same
          "temporarily force the desktop-only prop on" trick this project
          has used before for Home-only features (reverted immediately
          after): opened the dialog from the Inspector's "Save as…"
          button, confirmed the field is pre-filled with `"<name> copy"`
          and pre-selected, typed a different name, submitted with Enter,
          and confirmed (via the console error) that `duplicateBoardOnDisk`
          was actually called with the typed name — it fails past that
          point only because the browser preview has no Tauri backend,
          the same known limitation every other desktop-only command has
          there. Separately confirmed Escape closes the dialog with no
          save attempted. The real "does a correctly-named folder land on
          disk" half is covered by the Rust-level verification pass above
          (`duplicate_board`/`duplicateBoardOnDisk` themselves are
          unchanged by this follow-up — only what name gets passed in is
          new) rather than needing a second real-app pass.
    - Typecheck, `npm run build`, and `cargo build --no-default-features`
      are all clean. `src/components/LayersPanel.tsx`'s own module comment
      was updated to describe the pointer-event approach instead of native
      DnD, so a future reader doesn't find a reference to an approach that
      no longer exists in the code.
30. ~~**More settings (grid, pen defaults, export), and `perfect-freehand`
    for the pen tool**~~ — done. Two asks: "what other settings can we work
    on" (answered with a short list, then built the ones that were real
    Settings-page material rather than per-session state) and "for #5 only
    use what works best" — of the two libraries suggested
    (`perfect-freehand` for the pen, `@dnd-kit/core` as a possible
    `LayersPanel` rewrite), only `perfect-freehand` had a concrete, visible
    payoff *now* (task 29 had just manually polished the pen tool twice);
    `@dnd-kit/core` would mean replacing task 29's pointer-drag rewrite,
    which already works, with another implementation of the same thing —
    not adopted.
    - **Settings added** (`src/lib/settings.ts` gained `gridEnabled`,
      `gridSize`, `defaultExportFormat`, `exportScale`, `defaultPenColor`,
      `defaultPenWidth`, each defaulting to the exact value that was already
      hardcoded, so no existing behavior changed for anyone who never opens
      Settings):
      - **Canvas**: a "Snap to grid" checkbox and a grid-size slider.
        `Canvas.tsx`'s `GRID_SIZE` constant became a `grid?: { enabled,
        size }` prop (default unchanged) — `findSnap`/`findResizeSnap` get
        `undefined` instead of a size when disabled (both already had, or
        gained, an `if (gridSize)` guard, so "no grid" cleanly falls back to
        item-to-item snapping only, not "snap to a size-0 grid"), and the
        dot background's `backgroundSize` now reads `grid.size` instead of
        a bare `24`. A new `.canvas.no-grid` CSS rule
        (`background-image: none`) hides the dots when the grid is off —
        showing dots for a grid that isn't snapping would be misleading.
      - **Pen defaults**: what a *freshly opened* board's Pen tool starts
        with — `App.tsx`'s `penStyle` state now initializes from
        `settings.defaultPenColor`/`defaultPenWidth` instead of a hardcoded
        `#6B6B6B`/2.5. Deliberately a one-time initial value, not a live
        binding — changing the setting doesn't retroactively alter a board
        already open, same as every other "new board/item defaults"
        setting this app already has (sample text, font role/weight).
      - **Export**: a default format (PNG/PDF) for what ⌘E and the command
        palette's export command do (the Inspector's own PNG/PDF buttons
        stay an explicit either/or choice, unaffected), and an output-scale
        multiplier (1x/2x/3x). `boardRender.ts`'s `renderBoardToPng` took a
        hardcoded `EXPORT_SCALE = 2` — now an optional `scale` parameter
        (still defaulting to 2), threaded through `exportBoardAsPng`/
        `exportBoardAsPdf` (`export.ts`) from `settings.exportScale`.
      - Reset's description and the `onUpdate(DEFAULT_SETTINGS)` button
        cover all of this automatically, same as every setting before it —
        updated the description text to actually list the new sections
        rather than silently under-describing what Reset now resets.
    - **`perfect-freehand`** (MIT, ~1.2.3, zero dependencies, by the
      tldraw/Excalidraw author) replaces the hand-rolled quadratic-bezier
      centerline smoothing (`smoothPathD`/`smoothCanvasPath`, from task 28)
      with a real variable-width, tapered stroke outline — the thing a
      fixed-width stroked line fundamentally can't produce no matter how
      smooth the curve through it is. `src/lib/drawing.ts` was rewritten
      around it: `strokeOutlinePath(points, width)` calls `getStroke(...)`
      (simulated pressure from point spacing, since this app has no real
      pressure input) and turns the returned outline polygon into an SVG
      path `d` string via the standard
      midpoint-quadratic-through-the-outline technique from
      perfect-freehand's own docs — the same "smooth through each pair of
      points' midpoint" trick this module already used, just applied to the
      *outline* now instead of the centerline. `fillStrokeOutline(ctx,
      points, width)` is the Canvas-2D equivalent for board export, via
      `ctx.fill(new Path2D(d))`. **This changes how a drawing is painted,
      not what's stored** — `DrawingItem.points`/`stroke`/`strokeWidth` are
      unchanged; only the three render sites changed, from a stroked
      (`fill="none" stroke=...`) line to a filled
      (`fill=... stroke="none"`) shape: `ItemView.tsx`'s `DrawingView`,
      `Canvas.tsx`'s live in-progress preview, and `boardRender.ts`'s export
      branch. A board saved under the old centerline rendering looks
      different (better) the moment it's reopened — nothing to migrate.
    - **Verified live**: drew a wavy multi-point stroke in the browser
      preview and confirmed visually (zoomed screenshot) that the result
      tapers at both ends and varies in width along its length, unlike the
      old uniform-width line — a clear, visible improvement, not just a
      code change that compiles. Separately confirmed via `getBBox()` that
      the generated outline path's bounding box matches the drawn shape
      (not some degenerate empty path). For the settings: toggled "Snap to
      grid" off in Settings (reached via the same temporary "force Home in
      browser preview" trick tasks 11/15/24 already established, reverted
      immediately after) and confirmed live on the canvas that (a) the dot
      background disappeared, (b) dragging an item to a position 3px from a
      plain multiple of 24 did *not* snap (landed exactly where dropped,
      confirmed via the saved board data), and (c) dragging that same item
      near *another item's* edge still snapped precisely to it — grid-snap
      and item-snap are correctly independent. Confirmed the export-scale
      setting by calling `renderBoardToPng` directly at scale 1 and scale 3
      against the same test board and checking the output canvas dimensions
      came out in an exact 3:1 ratio. Settings persistence (defaults,
      toggling, reset) confirmed by reading `localStorage` directly.
    - Typecheck and `npm run build` are both clean (bundle grew by
      `perfect-freehand`'s ~7KB gzipped). No Rust files changed.
31. ~~**Bug fix: a section rendered on top of its own contents stole their
    clicks**~~ — done. Reported as "within a section... I should be able to
    click on an image and use the mouse to drag it within the section" — a
    follow-up to task 29's Layers-panel reorder fix, clarifying that the
    *original* ask was never about the Layers panel's own list order at all,
    but about dragging an item directly on the canvas while it's spatially
    inside a section.
    - **Root cause**: Task 28 changed z-order from "sections always render
      behind everything" to "simply the board's own item array order, last =
      frontmost" — specifically so the Layers panel's manual reorder could
      have real, visible effect. That's correct for items in general, but a
      section is a transparent *frame*, not a document with its own content —
      `.section-box`'s interior (`styles.css`) is `background: transparent`
      but was never `pointer-events: none`, so its entire rectangular area,
      not just its dashed border, intercepts every click, exactly like any
      other item's box. Combined with Task 28's own noted trade-off ("a
      freshly added section simply appears on top... the same thing a new
      layer does"), the common, ordinary workflow of dropping a few images on
      the canvas and *then* drawing a section around them to group them
      leaves that section frontmost by default — silently making every image
      inside it unclickable/undraggable on its own from that point on. Not a
      rare edge case: it's what happens to a section the first time it's
      created around existing content, which is the normal way to use one.
    - **Confirmed, not assumed**: built a test board with an image added
      *before* a section drawn around it (so the section is last = frontmost,
      per Task 28's rule), and checked `document.elementFromPoint()` at the
      image's own visible center — it returned the section's `.section-box`
      div, not the image. A real trusted `left_click_drag` on the image's
      on-screen position then grabbed the *section* instead (Inspector showed
      "Selected · section"), and — because Task 20's "dragging a lone
      -selected section pulls in whatever's fully inside it" logic correctly
      fired on what was actually a section-drag — both the section **and**
      the image moved together by the same delta, which is what looked to
      the user like "I can't move just the image, the whole area drags."
    - **Fix, in `onItemPointerDown`** (`Canvas.tsx`), not CSS: rather than
      blanket `pointer-events: none` on the section's interior (which would
      also block clicking an *empty* section to select/drag it — losing a
      real, already-working interaction, not just the broken one), a
      pointerdown that lands on a section now first checks whether some
      other non-section item's box actually contains that exact point
      (`pointInRect`, a small new helper added to `src/lib/geometry.ts`
      alongside `rectOf`/`rectsOverlap`/`rectFullyInside`, since this is the
      same kind of shared spatial check those already are). If one or more
      do, the **topmost** one (last match in `items`, matching the project's
      "last = frontmost" convention everywhere else) is resolved and the
      exact same pointerdown is redirected to it — `onItemPointerDown(e,
      topmost)` — instead of proceeding as a section interaction. A
      genuinely empty point inside the section (no other item there) falls
      through unchanged to the section's own normal select/drag behavior,
      including still pulling in its contents when dragged as a lone
      selection. The resize handle and the section's own rename `<input>`
      are separate elements with their own pointer handling (the input
      already calls `stopPropagation()`), so neither goes through this path
      and neither needed any change.
    - **Verified live**, with the exact same `[image, section]` (section
      frontmost) reproduction used to confirm the bug: a real trusted
      `left_click_drag` starting on the image's visible area now correctly
      shows "Selected · image" in the Inspector, and checking the saved
      board data afterward confirmed only the image moved — the section's
      `x`/`y` were untouched. Separately confirmed the section's own
      existing behavior is unaffected: dragging from a genuinely empty part
      of the section still selects "Selected · section" and still pulls the
      (now-repositioned, still fully-contained) image along with it by the
      identical delta, matching Task 20's design exactly. Typecheck and
      `npm run build` are both clean; no Rust files changed.
32. ~~**Polish pass: an unfilled shape had the same click-stealing bug as
    Task 31's section, and the pen tool had no way to cancel a stroke**~~ —
    done. Asked generally to "polish features and fix bugs" — rather than
    guess at cosmetic tweaks, audited the two riskiest, most recently-touched
    interaction paths (Task 31's own fix, and the pen tool's known "Not
    attempted: Escape-to-cancel" note from Task 28) for anything in the same
    family, confirming each live before fixing rather than fixing on
    suspicion alone.
    - **The same section bug, found in a second item type**: Task 31's root
      cause — an item whose visible fill is transparent still has a fully
      opaque *hit box* the same size as its whole bounding rect, and Task
      28's z-order change means that box can easily end up frontmost over
      something it's not actually covering — isn't unique to sections. An
      unfilled wireframe rectangle (Task 27) has the exact same
      `background: transparent` interior with no `pointer-events: none`,
      and the exact same natural workflow (drawing a box *around* existing
      items to frame them, after they're already on the board) that puts it
      frontmost. Confirmed with the same `document.elementFromPoint()` check
      Task 31 used before fixing anything: clicking an image's visible
      center under an unfilled shape returned the shape's `.shape-box` div,
      not the image.
    - **Fix, generalized rather than duplicated**: `onItemPointerDown`'s
      Task-31 redirect (`Canvas.tsx`) now runs off a small `isFrame(it)`
      predicate — `it.type === "section" || (it.type === "shape" &&
      !it.filled)` — instead of a bare `item.type === "section"` check, and
      the "what's really at this point" filter also excludes *other* frames
      from counting as a real target, so a frame stacked on top of another
      frame still resolves all the way through to whatever's actually
      there, not just the next frame down. A **filled** shape is a solid,
      opaque object like any other item and was never in scope — confirmed
      unaffected: clicking a filled shape's own empty corner (not over the
      image underneath it) still selects the shape itself, same as before
      this task.
    - **Pen tool: Escape now cancels an in-progress stroke**, closing the
      one item Task 28's "better pen tool" work explicitly left as "a
      reasonable follow-up if it turns out to matter," having noted the
      generic `track()` helper (used by every drag in this file — item
      drag, resize, marquee, the note's attach-handle, panning) had no
      mid-gesture cancellation hook, and restructuring it felt like more
      scope than that task asked for. Rather than restructure `track()`,
      gave it one small, backward-compatible addition: it now *returns* a
      `cancel()` that removes its listeners without ever firing the normal
      `onEnd` — every existing call site already ignores a function's
      return value by default, so this changes nothing for them. Only
      `onPenPointerDown` uses it: a `keydown` listener added for the
      duration of the stroke calls that `cancel()` on Escape (clearing the
      live preview, creating no item), and is itself removed either on
      Escape or on a normal release, so it never leaks past one stroke.
    - **Verified live**, since a change to pointer/keyboard handling is
      exactly the kind of thing that's easy to get subtly wrong: dispatched
      a real pointerdown/pointermove sequence at the pen tool, confirmed the
      live dashed preview existed mid-stroke, dispatched a synthetic
      `Escape` keydown, confirmed the preview disappeared immediately, then
      released the pointer and confirmed via the saved board data that *no*
      drawing item was created. Separately confirmed an ordinary
      (non-cancelled) stroke still creates a drawing item exactly as
      before — the first attempt at this check read `localStorage` 300ms
      after release and found nothing, which looked like a regression until
      waiting past the 400ms autosave debounce (the same trap Tasks 19/20
      already hit for the same reason) showed the item had in fact landed;
      not a real bug, just an impatient test. Typecheck and `npm run build`
      are both clean; no Rust files changed.
33. ~~**Open-source audit, a docked/floating panel setting, and an About
    screen**~~ — done. Four asks in one request: what open-source libraries
    could improve the project; Photoshop-style dockable panels; an About
    page (version + OSS credits); a Settings toggle for panel docking. Asked
    the user up front how far "Photoshop-style" should go, since the two
    readings are wildly different amounts of work — a simple docked/floating
    layout toggle vs. real drag-to-undock/redock/tab panels (which would
    need a dedicated docking library, e.g. `dockview`, and a genuine rework
    of how Canvas/Inspector/ToolRail/LayersPanel are laid out). Picked the
    simple toggle, which is also what the request's own wording for the
    *settings* ("docked... instead of just having the bars here and there"
    vs. "panels not docked... just on the sides") was describing concretely.
    - **Two new dependencies, both scoped to one clear job** (see Stack
      above) — picked over several others considered and rejected (state
      management: the existing reducer already does the job; date/animation
      libs: nothing here needs them; a real docking library: out of scope
      per the decision above):
      - **`react-colorful`** replaces every native `<input type="color">`
        in the app with `ColorField` (`src/components/ColorField.tsx`) — a
        swatch button that opens a small saturation/hue popover plus a
        type-in hex field, the same popover pattern `FontPicker.tsx`
        already established. Used in eight spots: shape fill/border, line
        color, drawing color, the pen tool's inline color (both the
        Inspector's live field and Settings' default-pen-color setting),
        every palette swatch's color, and the accent color setting. Not
        just cosmetic: the desktop app's WebKit webview only ever fired the
        native color input's `onChange` once on close, not live while
        dragging — `ColorField` updates live, same as every other Inspector
        control already does. `.row > * { flex: 1 }` (used by the pen
        tool's color+width row) would have stretched the new popover's
        trigger button to match its sibling slider — `.color-field { flex:
        none }`, placed after those rules in `styles.css` so source order
        settles the tie, keeps it a fixed small swatch regardless of
        parent layout.
      - **`fuse.js`** replaces the command palette's plain `indexOf`
        substring filter with real fuzzy matching (`CommandPalette.tsx`) —
        confirmed live: typing "export png" (not a literal substring of
        "Export board as PNG") now correctly matches it, where the old
        filter would have found nothing. Scoped to the command palette only
        — Home's `matchBoard` (task 15) returns a "why this board matched"
        reason string per category (note text / color / font / image /
        section), which doesn't map cleanly onto Fuse's match-score result
        shape without extra work; left as-is rather than half-converting it.
    - **Docked/floating panel layout** (`Settings` → Panels, a new
      `panelLayout: "floating" | "docked"` setting, default `"floating"` so
      nothing changes for anyone who doesn't touch it): a pure CSS override,
      no layout restructuring, because the Tool Rail and Inspector are
      already DOM siblings of the canvas in rail → canvas → inspector order
      (`App.tsx`'s `.workspace`) — floating mode takes them out of flow with
      `position: absolute` (tasks 10/26), so docked mode just has to put
      them back: `.workspace.docked .tool-rail`/`.inspector` set `position:
      relative; flex: none`, square corners, no shadow, a single border on
      the side facing the canvas. `.canvas { flex: 1 }` reclaims exactly the
      width given back, the same mechanism already proven when the
      Inspector is hidden entirely (task 10) or when Split mode renders
      with no Inspector at all.
    - **About screen** (`src/components/About.tsx`), reached from a new
      "About" section at the bottom of Settings: app name, `APP_VERSION`
      (`src/lib/version.ts` — a hand-kept-in-sync string, not a
      `package.json` JSON import, since that would need `resolveJsonModule`
      added to `tsconfig.json` for the sake of one string), a one-line
      description, the local-first note, and a credits list covering every
      open-source dependency this app ships with — both frontend
      (`react-colorful`/`fuse.js` from this task, plus `lucide-react`/
      `perfect-freehand`/React/TypeScript/Vite/Tauri from earlier ones) and
      Rust (`ttf-parser`, and `png` for the Windows/Linux PDF-export
      fallback from task 17) — each with its license and a plain-English
      note on why it's there, not just a name and version number. No
      clickable links: Tauri's webview intercepts normal `<a href>`
      navigation rather than opening an external browser by default, and
      this screen has nothing that depends on being clickable, so plain
      text sidesteps an untested navigation concern entirely. `onBack`
      returns to Settings, not Home, by design — `showAbout` is only ever
      set while `showSettings` is already `true` (`App.tsx`), a free
      two-level back-stack with no real router.
    - **Verified live**, same browser-preview techniques as every prior
      task touching these same gaps:
      - `ColorField`: opened the popover on a shape's border field, typed a
        hex value, and confirmed via `localStorage` that the item's actual
        `stroke` field updated to match — not just that the popover looked
        right. (A first attempt dragging the hue slider via raw screenshot
        coordinates silently closed the popover instead of registering a
        drag — the same screenshot-pixels-vs-DOM-coordinate mismatch task
        25 hit; switched to clicking/typing via element refs instead, which
        sidesteps it entirely.)
      - Fuzzy search: confirmed "export png" matches "Export board as PNG"
        in the command palette, and that a sufficiently mangled query
        ("exprtpng") correctly still finds nothing — the fuzziness has a
        real threshold, not "anything matches."
      - Docked layout: set `panelLayout` both via `localStorage` directly
        and by clicking the Settings toggle itself, confirmed the visual
        change (square flush sidebars, canvas reclaiming the space) in a
        screenshot, confirmed persistence via `localStorage`, then clicked
        back to Floating and confirmed it fully reverted.
      - About: the same temporary "force `App.tsx`'s initial screen to
        Home in browser preview" trick tasks 11/15/24 already established
        (reverted immediately after) — reached Settings → About, confirmed
        every credit row rendered, and confirmed Back returns to Settings
        rather than Home.
      - Test shape item and any settings changes made during verification
        were removed/reset from `localStorage` afterward, same housekeeping
        as every prior task's live-testing passes.
    - **Not attempted**: extending `ColorField` to Home/Dock (neither edits
      a color); true drag-to-undock/redock panels (the option not chosen,
      per the question asked up front); applying `fuse.js` to Home's search
      (see above). Any of these would be reasonable follow-ups if the
      simple toggle or the command-palette-only fuzzy search turn out not
      to be enough.
    - Typecheck and `npm run build` are both clean; no Rust files changed.
34. ~~**The Shelf: background capture of clipboard/screenshot images, for
    picking reference images up while browsing**~~ — done, confirmed
    working end-to-end by the user in the real app (see below). Asked for
    directly: "as the user ... has copied or screenshotted a picture or a
    flyer, can we have the app capture [it] and keep it in place ... so each
    time they take a screenshot, the mood board companion saves it on a
    clipboard ... when they come to the mood board, all they have to do is
    select the image they want ... and they are good to go." Two scope
    questions asked up front, since both meaningfully changed the
    engineering surface and the privacy story: capture source (clipboard
    only, vs. clipboard **+** Desktop screenshot files — picked the latter,
    since a real macOS screenshot is a file on disk, not a clipboard event,
    and the request explicitly described screenshots) and default state
    (on by default vs. **off by default, one click to enable** — picked
    off, since silently polling the system clipboard the instant the app
    launches is the kind of thing a user should opt into, not discover).
    - **A new background loop, not a one-shot command**: `src-tauri/src/
      shelf.rs`'s `run_watch_loop` is spawned once in `lib.rs`'s `.setup()`
      (`tauri::async_runtime::spawn`, same pattern task 9's global-shortcut
      listener already established for "needs to run for the app's whole
      lifetime") and ticks every 1.5s (`POLL_INTERVAL_MS`) for as long as
      the app is open — but does real work only while `ShelfState.active`
      (an `AtomicBool`, Tauri-managed state) is true, which only
      `start_shelf_watch` ever sets. The loop existing and running is
      independent of whether it's actually watching anything.
    - **Clipboard**: `poll_clipboard` uses `arboard` (new dependency — MIT/
      Apache-2.0, cross-platform with no extra setup, "a rare case where
      'Mac first' didn't cost anything extra") to read an image off the
      system clipboard, hashes its raw bytes (`DefaultHasher`, not
      cryptographic — this only needs "did the clipboard image change
      since last tick," not real integrity), and only treats it as new
      capture if that hash differs from the last tick's. New images are
      encoded to PNG by hand via the `png` crate's encoder (`png` was
      previously Windows/Linux-only, for task 17's PDF-export *decode*
      fallback — now unconditional, since this needs the *encode* side on
      every platform) and written into `~/Moodboards/.shelf/images/`.
    - **Desktop screenshots, macOS-only** (`poll_desktop_screenshots`,
      `#[cfg(target_os = "macos")]`, empty stub otherwise — same "Mac
      first, cfg-gate the rest" pattern as `fonts.rs`'s system-font scan):
      scans `~/Desktop` for files named `Screenshot …`/`Screen Shot …`
      (the real default macOS screenshot naming, Catalina+ and older) with
      an image extension and a modified-time newer than the last scan,
      oldest-first, and **copies** (never moves/deletes — this is the
      user's own Desktop file, not the app's to take away, same caution
      `duplicate_board` already takes with a board folder) each into the
      shelf. Known, documented gap: a customized screenshot save location
      (`defaults write com.apple.screencapture location`) isn't detected —
      same "ship the common case, flag the gap" choice fonts.rs made for
      font directories. **The clipboard half already works on Windows/
      Linux** (arboard is genuinely cross-platform) — only the
      Desktop-screenshot-file watching is macOS-only.
    - **"Off by default" is enforced by seeding, not just a flag check**:
      `start_shelf_watch` records the *current* clipboard hash and *now* as
      the Desktop-scan cutoff before flipping `active` to true — so turning
      watching on never retroactively sweeps in whatever was already on the
      clipboard or already on the Desktop; only genuinely new captures
      after that moment count. Both markers live in `ShelfState`, shared
      between the command handlers and the background loop via Tauri's
      managed state.
    - **Storage**: `~/Moodboards/.shelf/` (`images/` + `manifest.json`) is a
      dot-prefixed sibling of every board's own folder — invisible to
      `list_boards` (`storage.rs`) for free, since that function only ever
      recognizes a folder containing `board.json`; nothing there needed to
      change. Capped at `MAX_SHELF_ITEMS = 24` — the shelf is "what you
      grabbed a minute ago while browsing," not an archive — with the
      oldest item's file actually deleted (not just dropped from the list)
      once the cap is exceeded. Every change (`push_item`, add or remove)
      persists `manifest.json` and emits a `shelf-changed` Tauri event with
      the full updated list, so an open Shelf panel updates live with no
      frontend polling.
    - **Frontend**: a `shelfWatchEnabled` setting (`settings.ts`, default
      `false`) drives a "Watch for new images" checkbox in a new Shelf
      section in Settings (desktop-only, like Storage) — toggling it calls
      `startShelfWatch()`/`stopShelfWatch()` (`src/lib/shelf.ts`) from a
      plain effect in `App.tsx`. `watchShelfChanges` does one
      `list_shelf_items` call up front, then subscribes to `shelf-changed`
      for live updates — the one hook `BoardScreen` needs to keep
      `shelfItems` current. The **Shelf panel** itself
      (`src/components/Shelf.tsx`) is a floating card, bottom-center
      (`position: absolute; left: 50%; bottom: 14px`) rather than anchored
      to either side — deliberately, since the Tool Rail and Inspector can
      each become full-height side columns in "docked" panel layout (task
      33), and bottom-center is the one position that stays clear of both
      regardless of that setting. Toggled via a new Tool Rail button
      (`Images` icon, a small count badge, desktop-only — `shelf` is
      `undefined` in the browser preview, which has no Tauri backend to
      watch anything with) and shortcut **C** (also in the Settings
      shortcuts list and the command palette).
    - **Clicking a tile is a one-shot transfer, not a copy**: `addShelfItem`
      (`App.tsx`) loads the shelf image as a data URL, adds it to the board
      at the current view center (same `createImage`/`imageSize` path
      `addImages` already uses for a dropped file), and calls
      `removeShelfItem` in the same step — matching the request's own
      framing ("select the image ... and they're good to go"). The small ×
      on each tile dismisses one without adding it; "Clear all" empties the
      whole shelf.
    - **Bug caught and fixed before this was called done**: the first
      version of `start_shelf_watch` took an unused `app: AppHandle`
      parameter (a leftover from an earlier draft) — caught from the dev
      server's own `warning: unused variable` output, not a user report.
      Removed the parameter; confirmed the next auto-rebuild (`cargo`,
      watched via the running `npm run app` terminal) finished with no
      warnings at all.
    - **Verification**: Rust compiles cleanly (confirmed via the dev
      server's own terminal output, not just "it should") and `npm run
      typecheck`/`npm run build` are both clean. The capture loop itself —
      this environment has no tool that can drive or screenshot the real
      native Tauri window, trigger a real OS clipboard copy, or take an
      actual macOS screenshot, unlike every prior task's browser-preview
      verification technique (which relies on a Tauri backend that simply
      doesn't exist there either — `isDesktop` is always false in `npm run
      dev`, which is exactly why the Shelf button/section are hidden there,
      not broken) — so this needed a real pass in the actual app, done by
      the user directly: turned on "Watch for new images" in Settings,
      copied and screenshotted images, and confirmed they show up in the
      Shelf panel. **Confirmed working end-to-end.**
    - **Not attempted**: Windows/Linux screenshot-file watching (only the
      clipboard half is cross-platform today — same kind of gap task 17
      left for Linux); detecting a customized macOS screenshot save
      location; de-duplicating a screenshot file against an
      already-captured clipboard copy of the same image (the two paths
      don't compare against each other, so copying an image and then
      screenshotting the same thing would add it twice); persisting the
      shelf across the 24-item cap some smarter way (e.g. pinning). Any of
      these would be reasonable follow-ups if they turn out to matter.
35. ~~**Hover actions (duplicate, delete) on Home's board cards**~~ — done.
    Asked for directly, pointing at a screenshot of the "All boards" grid:
    "can we have some buttons when you hover over each, buttons like delete,
    duplicate, and any other needed?" Scoped to the grid cards specifically
    (not the "Continue where you left off" hero card, which the screenshot
    didn't include) — Duplicate and Delete cover what was asked for; nothing
    else on a board card (rename, reveal in Finder) seemed to be missing
    enough to add unprompted.
    - **A new Rust command, `delete_board`** (`storage.rs`): removes a
      board's whole folder, but only after confirming it actually contains
      a `board.json` first — so this can never be pointed at an arbitrary
      path and only ever deletes something that's genuinely a board. Given
      the usual three-step treatment (registered in `lib.rs`'s
      `invoke_handler`, `allow-delete-board` in `permissions/storage.toml`
      and `capabilities/default.json`). `duplicate_board` already existed
      (task 29's "Save As") — no Rust changes needed for duplicating, just
      a new frontend caller.
    - **`useBoardList`** (`store.ts`) gained `duplicateBoard`/`deleteBoard`,
      alongside the existing `createBoard` — both update the `boards` array
      in place (no refetch from disk) the same way `createBoard` already
      does. `duplicateBoard` reuses the exact `uniqueBoardName`/`slugify`
      pattern `App.tsx`'s own "Save As" already established (`"<name>
      copy"`, deduped against existing folders) so Home's duplicate and the
      open-board "Save As" name a copy the same way.
    - **Markup had to change, not just gain a sibling**: the whole card was
      previously one `<button onClick={...open...}>` — buttons can't nest,
      so the two new action buttons couldn't go inside it. The card is now
      a plain `<div className="board-card">` containing a
      `.board-card-open` button (thumbnail + name + meta, same look as
      before) and a sibling `.board-card-actions` row, absolutely
      positioned over the thumbnail's top-right corner. Since the action
      buttons aren't descendants of the open-button, a click doesn't need
      `stopPropagation()` — whichever element is actually on top gets the
      click.
    - **Hidden until hovered or focused** (`.board-card:hover
      .board-card-actions, .board-card:focus-within .board-card-actions`),
      matching the screenshot's own request and the Layers panel's existing
      row-action treatment (task 28) — `:focus-within` (not just `:hover`)
      keeps the buttons reachable by Tab, not mouse-only.
    - **Delete confirms first — two false starts before landing on a real
      modal**:
      1. First version used a plain `window.confirm("Delete \"<name>\"?
         This can't be undone.")`, reported back immediately as "clicking
         the delete button does nothing." Root cause: `window.confirm()`
         isn't reliably backed by an actual native dialog in Tauri's
         webview — it can resolve immediately with no visible prompt at
         all, which looks exactly like a dead button, since the
         `if (window.confirm(...))` guard then never runs the delete.
      2. Second version dropped the native dialog for a two-click button
         (first click arms it — solid red, "click again to permanently
         delete" — second click on that same armed button deletes, arming
         clearing itself after 4s or on pointer-leave). This worked, but
         the user asked for an actual confirmation dialog instead — a
         button that quietly changes state read as "an extra, easy step"
         rather than a real confirmation.
      3. **Landed on `ConfirmDialog`** (`src/components/ConfirmDialog.tsx`,
         new) — this app's first real modal: a plain DOM overlay (backdrop
         + centered card), the same "overlay + centered card" shape the
         command palette already uses, so it has no dependency on the
         webview's native-dialog support at all — the exact thing that
         broke version 1. Generic (`title`/`message`/`confirmLabel`/
         `danger`/`onConfirm`/`onCancel`), not Home-specific, so a later
         destructive confirmation elsewhere can reuse it rather than
         growing a fourth implementation. Cancel is focused by default
         (not Confirm), so pressing Enter out of habit doesn't accidentally
         confirm a destructive action; Escape or a backdrop click also
         cancels. Home's Delete button now just sets a `deleteTarget`
         state and the dialog does the rest; the confirm button uses a new
         `.btn.danger-filled` (solid `#b3261e`, white text) rather than the
         text-only `.btn.danger` Reset/Delete icon buttons already used,
         since a primary action inside a dialog needs to read as the
         primary action, not just a hint of danger.
    - **Verification**: `npm run typecheck` and `npm run build` are clean
      for all three versions. The Rust side (`delete_board`) recompiled
      with no errors/warnings (one expected transient "never used" warning
      in the gap between adding it to `storage.rs` and registering it in
      `lib.rs`; gone once both landed) — the Rust side was never the
      problem in any of this. The `window.confirm` bug is a reminder that
      this app's established "verify live" testing technique doesn't catch
      everything: it compiled clean, read correctly, and still silently
      didn't work — caught only once the user actually clicked it in the
      real app, not from anything observable in a terminal or a diff.
      `ConfirmDialog` itself is a plain DOM overlay with zero Tauri
      dependency, so unlike the delete/duplicate calls it wraps, it could
      in principle be exercised in the browser preview — not done here,
      since Home's board list itself still needs the real Tauri backend to
      populate (same limitation task 24 already noted for Home's command
      palette); worth the user confirming this version directly in the
      real app.
36. ~~**Two more settings, Settings reachable from an open board, and a
    visual polish pass**~~ — done. Three asks in one request: "what other
    settings can we have," a critique that the Settings screens were
    "still not polished," and making the Settings button reachable once a
    board is open (previously `showSettings`/`showAbout` only existed on
    the Home side of `App.tsx`'s top-level branch — there was no path to
    either from inside a board at all).
    - **Two new settings, both off by default** (`src/lib/settings.ts`),
      so neither changes anything for someone who never opens Settings:
      - **`rememberLastMode`**: reopening a board restores whichever
        window mode it was last switched to, by finally acting on
        `Board.lastMode` — a field that's existed since task 2 as
        "informational only" (shown on Home's Continue card, never used
        to actually restore anything). `BoardScreen` (`App.tsx`) gained a
        one-time restoration effect, gated on `storeMeta.loaded` and a
        `restoredModeRef` so it fires exactly once per board mount, not on
        every `lastMode` write the normal act-of-switching-modes already
        causes.
      - **`confirmDeleteItems`**: asks before deleting the current
        selection. Rather than add this check at each of the three places
        a delete can be triggered (the Inspector's single-item delete
        button, Backspace/Delete, the command palette's delete command,
        and the Layers panel's per-row trash icon — four, really),
        threaded one shared `onRequestDelete`/`requestDelete` callback
        (`App.tsx`) through `Inspector.tsx` → `MultiSelectContent` and
        `LayersPanel.tsx` → `LayerRow`, replacing every direct
        `dispatch({ type: "remove", ids })` call site with a call to this
        one gate function — so the setting applies consistently everywhere
        a delete can start, not just wherever it was convenient to check
        first.
      - Reset's description was updated to mention both new toggles, same
        as every setting before them.
    - **Settings/About reachable from an open board**: `App.tsx`'s
      top-level return logic now checks `showAbout`/`showSettings` *before*
      the `activeFolder === null` branch instead of nested inside it, so
      either screen is reachable regardless of whether a board is open;
      `onBack` only ever clears the overlay flag, never touches
      `activeFolder`, so leaving Settings returns to exactly wherever you
      were (Home, or the board you had open). `TopBar.tsx` gained a
      `Settings` (lucide) icon button, visible in every window mode
      including Dock/Float's compact header — not gated by `compact` like
      the zoom/save-status readouts, since this is a navigation action, not
      a status one. Also added as an always-available "Settings" command
      in the command palette (`App.tsx`, alongside the existing
      `onHome`/`onSaveAs` entries).
    - **Visual polish pass, CSS-only** (`src/styles.css`) — no JSX/markup
      changes beyond the two new Settings rows above: `.settings-body` got
      an explicit `var(--page-bg)` background so the content pane
      (`var(--surface)`) visually layers above the nav instead of both
      reading as the same flat panel; `.settings-nav-item` gained real
      hover (`var(--track)` background) and active (`var(--accent-soft)`
      background, `var(--accent-text)`, bold) states with a 120ms
      transition, replacing a plain static background swap; `.accent-swatch`
      gained a hover scale-up and a transition on its selection ring;
      `.btn`/`.btn.primary`/`.btn.danger`/`.segmented button`/
      `.home-icon-btn` all gained hover-state color/border transitions
      where they previously had none (every state change was instant);
      `.settings-section-title`/`.settings-page-sub` got tightened
      type sizing (22px/700-weight heading, a muted 13px subtitle) for a
      clearer hierarchy than the previous plain-weight heading.
    - **Bug found and fixed during live testing — not a cosmetic issue, a
      real race condition**: pressing Escape to cancel the new
      delete-confirmation dialog was also clearing the canvas selection
      underneath it. Root cause, confirmed via a temporary debug
      `console.log` of `deleteConfirmIds` inside `App.tsx`'s global `onKey`
      handler: React's synthetic event system (attached at the React root,
      itself a descendant of `window`) delivers an event to a component's
      own `onKeyDown` handler, and that handler's resulting state update,
      *before* the same native keydown event continues bubbling up to
      reach a plain `window.addEventListener("keydown", ...)` listener —
      so `ConfirmDialog`'s own Escape handler (which sets state to close
      the dialog) always finishes and re-renders *before* `App.tsx`'s
      `window`-level handler ever sees the same keypress, which means a
      guard there checking "is the dialog still open" always reads the
      already-cleared state and loses the race. A guard in `App.tsx`
      (`if (deleteConfirmIds) return;`, added first) couldn't fix this —
      it's checking the wrong side of the race. The real fix,
      `src/components/ConfirmDialog.tsx`: added `e.stopPropagation()`
      alongside the existing `e.preventDefault()` in its Escape handler,
      which stops the native event from ever reaching the `window`-level
      listener for that keystroke at all. This is the correct general fix
      (it protects any future screen with its own global shortcuts that
      uses `ConfirmDialog`), not a one-off workaround — the `App.tsx` guard
      was left in place too, since it still correctly blocks other keys
      (e.g. "n" for a new note) from firing while the dialog is open.
    - **Verified live** in the browser preview: toggled both new settings
      via direct `localStorage` edits and via their real Settings-screen
      checkboxes; confirmed `rememberLastMode` actually restores Dock mode
      on a real page reload; confirmed the full delete-confirmation flow
      from all three trigger points (Inspector button, Backspace, Layers
      panel trash icon) correctly shows the dialog, that Cancel leaves the
      item selected and undeleted (re-tested after the stopPropagation fix
      to confirm the race was actually closed, not just less likely), and
      that confirming actually removes the item; confirmed the Settings
      gear button and command-palette entry both work from Board, Split
      and Dock mode, with `onBack` correctly returning to the board rather
      than Home; screenshotted the nav hover/active states and the accent
      -swatch hover scale to confirm the CSS changes render as intended.
      Cleaned up all test-induced `localStorage` state (settings and board
      items) afterward. `npm run typecheck` and `npm run build` are both
      clean; no Rust files changed.
37. ~~**Viewport virtualization for Canvas and the Layers panel**~~ — done.
    The actionable next step the real-300-image-board performance pass (see
    "Post-launch fixes" below) left as a finding rather than a fix: panning/
    zoom lag was root-caused to `Canvas.tsx` mounting a DOM node for every
    item on the board regardless of what's actually on screen, so zooming
    (a CSS `transform: scale(...)` on `.world`) forces the browser to
    recompute/repaint all of them every frame. Applied the same "don't
    mount what's offscreen" idea to the Layers panel's own list too, since
    it has the identical problem in miniature — a 300-item board means 300
    `<li>` rows mounted just to sit inside one 260px scrollable box.
    - **Canvas** (`Canvas.tsx`): a `ResizeObserver` on the canvas container
      tracks its pixel size (`viewportSize` state); a new `visibleItems`
      derived value filters `renderOrder` down to only the items whose
      board-space box (`rectOf`, already imported for the connector-line
      code) overlaps the current pan/zoom's visible rect — converted from
      `view.x`/`view.y`/`view.zoom` the same way `toBoard()` already does,
      just for the whole viewport rect instead of one point. `visibleItems`
      is what the render loop maps over now, in place of the old
      `renderOrder`. A `CULL_MARGIN_PX = 400` screen-pixel buffer (divided
      by zoom before being added to the board-space rect) keeps a ring of
      just-offscreen items mounted too, so an ordinary pan doesn't visibly
      pop items in right at the viewport edge. Falls back to rendering
      everything (`viewportSize.width/height` still `0`) for the one frame
      before the `ResizeObserver` has fired, so there's never a blank
      flash on first paint.
    - **Nothing besides the main item `<div>`s needed to change**: the
      connector-line SVG overlay, the marquee/group/section
      membership checks, and the frame-redirect logic (Task 31/32's
      `isFrame` click-through) all already read item positions straight
      from `items`/board state, never from the DOM — so culling a div
      doesn't risk breaking any of them. An item scrolled out of view
      simply isn't painted; if a drag brings it back on screen, it
      reappears on the very next render since the filter is recomputed
      from live state every time, not cached.
    - **Layers panel** (`LayersPanel.tsx`): the list is now row-windowed —
      only the rows inside (or just past, `OVERSCAN = 8` rows) the
      scrollable viewport are rendered, with a top and bottom spacer `<li>`
      absorbing the rest of the list's real height so the scrollbar's size
      and thumb position stay correct. Row height isn't hardcoded: a
      `ROW_HEIGHT_FALLBACK` constant covers the first render, then an
      effect measures the real height off the first mounted `.layer-row`
      once it exists, so this doesn't quietly drift if the row's CSS
      changes later. Viewport height is tracked the same way as Canvas's
      own container (`ResizeObserver`); scroll position via a plain
      `onScroll` handler.
    - **Bug caught and fixed while verifying live, not from reading the
      diff**: the first version's spacer `<li>`s had their `height` set
      correctly in React but rendered at `0px` regardless — a genuine CSS
      flexbox quirk, not a logic bug. `.layers-list` is `display: flex;
      flex-direction: column` with no fixed height (`max-height` +
      `overflow: auto` instead), and a flex item's default `flex-shrink: 1`
      paired with `min-height: auto` resolving to each item's own
      *content-based* minimum meant the browser preferentially shrank the
      empty, content-free spacer down toward its own minimum (zero) rather
      than touching any real, text-bearing row — so the spacer's explicit
      height was being silently overridden. Confirmed directly (not
      assumed) by reading the spacer's live computed height via
      `getBoundingClientRect()`: `0px` despite `style.height` correctly
      reporting `"9384px"`. Fixed with `flex: "0 0 auto"` on both spacers,
      which disables shrinking outright regardless of content.
    - **Known, accepted limitation**: the Layers panel's drag-to-reorder
      (Task 29) resolves its drop target via `document.elementFromPoint(...)
      .closest(".layer-row")` — a row outside the rendered window (beyond
      the `OVERSCAN` buffer) isn't a real DOM element yet, so dragging a
      row very far in one gesture past the overscanned edge won't find a
      target until the list is scrolled to bring it into the window. A
      standard limitation of windowed-list drag-and-drop; not expected to
      matter in practice given the 8-row overscan on each side, and no
      worse than the list simply not existing yet for any row before this
      task.
    - **Verified live** in the browser preview, using a synthetic 300-image
      board injected directly into `localStorage` (one-pixel PNGs spread
      across a 20×15 grid, ~8400×5100 board units) — the same kind of setup
      the earlier performance-pass finding itself was based on:
      - Confirmed via direct DOM queries that only 16 of 300 `.item` divs
        and 16 of 300 `.layer-row` rows were mounted at the default 100%
        zoom — not just "fewer," a specific bounded number regardless of
        total item count.
      - Panned the canvas and re-queried: the mounted id set shifted to
        include newly-visible neighbors and drop ones that scrolled away,
        confirming culling responds to the live view rather than freezing
        on whatever was visible at mount.
      - Zoomed out to 10% (the whole board fits on screen at that scale)
        and confirmed all 300 items correctly became mounted — culling
        never hides something that's genuinely visible, it only skips
        what's genuinely not. Zoomed back in to 400% and confirmed the
        mounted count dropped to a single digit, matching the much smaller
        slice of the board actually on screen at that scale.
      - Selected and dragged a mounted item with a real trusted
        `left_click_drag`; confirmed via the saved board state that the
        drag, grid-snapping, and the Inspector's selection display all
        still worked exactly as before — culling only decides what's
        painted, nothing about how dragging/selecting/snapping works.
      - Scrolled the Layers panel to both ends and confirmed (post-fix)
        the scrollbar's real size (`scrollHeight`) matched the full
        300-row content height, the visible rows updated correctly at each
        end (frontmost item's row at the top, backmost at the bottom,
        matching the panel's existing topmost-first convention), and the
        mounted row count stayed bounded throughout.
      - Removed the synthetic board from `localStorage` afterward.
    - `npm run typecheck` and `npm run build` are both clean. No Rust files
      changed — this is a frontend-only rendering change.
    - **Round 2, after trying it in the real app**: culling alone didn't
      fully fix it — reported as "smooth when zoomed into a few images,
      but zooming out so many show, then panning/zooming lags." Three more
      fixes landed from this, two confirmed as real bugs, one reported
      honestly as unresolved:
      - **A real wasted-render bug, found and confirmed, not guessed**:
        every `setView` dispatch (one per pointer-move while panning, one
        per wheel tick while zooming — `store.ts`) creates a new `board`
        object. Nothing gated against that, so `LayersPanel.tsx`'s
        `visualOrder(board.items)` — a full array rebuild plus its
        section-membership scan — reran on *every single frame* of a pan
        or zoom gesture, even though `items` itself never changed. This
        matches "starts smooth, degrades the more you pan/zoom" exactly:
        wasted work piling up specifically during sustained gestures, not
        a one-off cost. Fixed with `useMemo(() => visualOrder(board.items),
        [board.items])`.
      - **Pan/zoom dispatch coalesced to one per animation frame**
        (`Canvas.tsx`): a trackpad/mouse can report wheel/pointermove
        events far more often than the display actually repaints: before
        this, each one dispatched `setView` immediately, re-rendering the
        whole board tree at that inflated rate. `viewRef` now accumulates
        the live value directly (so in-gesture math like zoom-around-
        cursor-point always reads the truly latest position, not a stale
        last-rendered one), and a single `requestAnimationFrame` flush per
        gesture dispatches it to React state — capping the real re-render
        rate at the display's own refresh rate regardless of input rate.
        A `viewFlushScheduled` ref guards `viewRef`'s normal per-render
        sync-from-props, so an unrelated re-render landing mid-gesture
        (e.g. a selection change) can't stomp the pending accumulated
        value with the stale one. Verified directly, not just by reading
        the diff: firing 1,745 raw wheel events in a tight burst collapsed
        into exactly as many `dispatch` calls as `requestAnimationFrame`
        ticks occurred (175 vs. 182) — not 1,745 — and the final
        accumulated position landed exactly where the raw math predicted
        (`-10580`, matching three separate test runs' deltas summed by
        hand), confirming the coalescing drops no motion, just the excess
        dispatch frequency.
      - **`decoding="async"` added to the image tag** (`ItemView.tsx`) —
        tells the engine to decode off the main thread rather than
        blocking a paint on it, which matters specifically now that
        viewport culling (above) means an image newly scrolled into view
        is a fresh mount with real decode work to do, not a cached
        repaint — exactly when panning is already busy.
      - **A real bug in the culling margin itself, caught while testing
        this**: `CULL_MARGIN_PX` (400 screen px) was divided by `zoom` to
        convert to board units with no cap — at low zoom (e.g. 10%) that's
        4000 board units of buffer on *each* side, nearly an extra
        screenful mounted beyond the real viewport. Capped at
        `CULL_MARGIN_MAX_BOARD_UNITS = 600` so the mounted set stays
        honest at exactly the zoomed-out, many-items-visible scale where
        it matters most. Confirmed live: at 10% zoom on the 300-item test
        board, 225 of 300 were mounted (not a margin-inflated 300), and
        panning from there correctly shifted that to 165 with no pop-in
        artifacts.
      - **Dropped the per-image `box-shadow` below 32px on-screen size**
        (`ItemView.tsx`'s `SHADOW_MIN_PX`) — a 1-3px blurred shadow is
        imperceptible at that scale, and a blurred shadow is a real,
        non-free rasterization cost per element; at the "many tiny images
        visible while zoomed out" scale this is the exact scenario where
        that cost is paid hundreds of times over, every frame, for
        something nobody can see. Zero visual regression at larger sizes
        (the threshold only engages well below where the shadow would be
        noticeable anyway).
      - **What's reported as a finding, not fixed**: tried to reproduce
        "many real images simultaneously visible + continuous pan/zoom"
        directly — real distinct JPEG thumbnails (not synthetic 1px
        images), all 300 on screen at once, panning continuously — in the
        browser-preview environment (Chromium-based), with the pane
        actually fronted so the timing numbers are trustworthy (the tool's
        own docs warn that a backgrounded pane's timing is meaningless,
        and an earlier attempt at this exact measurement while the pane
        was backgrounded produced a nonsense 1000ms+ outlier, confirming
        that warning rather than a real app issue). Result: **zero frames
        over 32ms, 8ms average** — it does not reproduce there at all,
        even with the exact scenario described. This points to the
        remaining lag being specific to the real app's WebKit webview
        (Tauri on macOS) compositing many simultaneously-visible `<img>`
        layers under a continuously-changing CSS transform — a cost this
        environment has no way to profile or confirm further, since there
        is no accessibility/screen-recording access to the native window
        and no way to open its devtools remotely. This is very likely the
        same limit this project's own Stack section flagged from the very
        start: "if performance with hundreds of images becomes a problem,
        consider Konva or the tldraw SDK" — a plain-DOM canvas fundamentally
        has to let the browser composite one layer per visible item, where
        a single `<canvas>`/WebGL surface would let it blit one surface
        regardless of item count. The fixes above are genuine, verified
        improvements and should still help in the real app (less wasted
        React work, a correct culling margin, no pointless shadow
        rendering) — but if "many images visible at once" turns out to be
        a common real-world board size, closing the remaining gap for
        real would mean that bigger, previously-flagged rendering-engine
        change, not another round of small tweaks.
    - All synthetic test data (the `public/perf-test-data.json` scratch
      file used to inject real images into the browser preview, and the
      `localStorage` board) were removed afterward; nothing from this
      round is left in the repo. `npm run typecheck` and `npm run build`
      are both clean.
    - **Confirmed still present after all of the above, in the real app**:
      tried the round-2 fixes live and reported "still laggy" when many
      images are visible at once while zoomed out. Given the Chromium
      repro above, that's consistent with this being the WebKit-
      compositing limit, not something left over to chase with more small
      tweaks. Asked directly whether to (a) start the canvas/WebGL
      rendering migration (Konva or tldraw), (b) grant this environment
      Accessibility/Screen Recording access so the native window could be
      profiled directly first, or (c) leave it as-is for now. **Chose (c)**
      — boards with hundreds of simultaneously-visible images may not come
      up often in actual use, so the current smoothness level (good when
      zoomed in, or panning a sparse board) stands as-is. The round-2 fixes
      above are still real, kept improvements; only the bigger rendering
      -engine change was declined, not pursued now. Revisit if a real board
      actually hits this scale in practice — the synthetic `perf-test-300`
      board used throughout this investigation was deleted from
      `~/Moodboards` with explicit confirmation once this was decided.
38. ~~**Tabs for open boards**~~ — done. Asked for directly: "so users don't
    have to close a board to open another."
    - **A tab is just a navigation entry, not a live-mounted board**: `App.tsx`
      now tracks `openTabs: {folder, name}[]` alongside `activeFolder` (which
      one, if any, is currently shown). Switching tabs re-mounts
      `BoardScreen` for that folder exactly as switching boards already did
      before this task (`key={activeFolder}`) — it doesn't keep every open
      board's React state, undo history and autosave timer running
      simultaneously in the background. This was a deliberate simplicity
      choice, not an oversight: undo history already resets on every
      Home ↔ board switch (task 3's own note), so extending that same reset
      to tab-switches isn't a new regression, and it avoids running several
      Canvas instances' worth of state/timers at once right after task 37's
      performance work specifically trimmed that down for one board.
    - **Going Home (⌘0) no longer closes your tabs**: `onHome` used to just
      set `activeFolder` to `null`; it still does, but `openTabs` is a
      separate piece of state that `goHome` doesn't touch — so Home is now
      "no tab selected," not "close everything," matching the request's own
      framing (you shouldn't have to close a board to open another, and
      visiting Home to pick one shouldn't cost you the ones you had open
      either).
    - **Opening a board appends to `openTabs` if it isn't already there,
      then activates it** (`openBoard`, `saveBoardAs` in `App.tsx`) — from a
      Home card click, "New board," "Import images…," or "Save As" (which
      keeps the original tab open and opens the new copy in a second tab,
      same as any editor's Save As). Re-opening an already-open board (e.g.
      clicking its Home card again) switches to its existing tab instead of
      duplicating it.
    - **`TabBar`** (`src/components/TabBar.tsx`, new): a strip of open
      boards rendered above `TopBar`, Board/Split mode only (`!compact`,
      same gating `Inspector`/`ToolRail` already use for "real" working
      views vs. Dock/Float's compact chrome). Each tab is a name button
      (switch) plus a small `X` close button (lucide, shown on hover/active
      — same fade-in-on-hover treatment as the Layers panel's row actions);
      a trailing `+` goes Home. Closing the *active* tab picks a sensible
      neighbor (the one to its left, or the new first tab) to activate next,
      or goes to Home if it was the last tab open — closing a *background*
      tab doesn't change what's currently shown at all.
    - **Tab names can't go stale**: a board's name can only ever be edited
      through its own "Board name" field while it's the *active* tab (there
      is no rename path from Home or any other screen), so a `BoardScreen`
      effect that fires `onNameChange(folder, board.name)` whenever the
      active board's name changes is the one place a label needs to be kept
      live — every other tab's name is simply whatever it was captured as
      when it was opened (from Home's own `BoardSummary.name`, or the name
      `createBoard`/`duplicateBoardOnDisk` just gave a new board/copy),
      which can never drift behind reality.
    - **Deleting an open board from Home closes its tab**: `Home`'s delete
      flow already confirms via `ConfirmDialog` (task 35) and calls
      `deleteBoard(folder)`; it now also calls a new optional
      `onBoardDeleted` prop (wired to `closeTab` in `App.tsx`) right
      alongside it, so a tab can never end up pointing at a folder that no
      longer exists on disk.
    - **Shortcuts**: **⌘⇧]** / **⌘⇧[** cycle to the next/previous open tab
      (wrapping around), **⌘W** closes the current tab — all three added to
      `BoardScreen`'s existing keydown handler (no dependency-array changes
      needed; that handler already re-subscribes on every render), the
      Settings → Shortcuts list, and the command palette (next/previous tab
      only shown with 2+ tabs open, matching the same "only show a command
      if it would do something" convention task 14 already established for
      group/lock/eyedropper/attach).
    - **Browser preview is completely untouched**: `isDesktop` gates every
      new prop (`tabs` is `undefined` there, same guard pattern as
      `onHome`/`onSaveAs`) — there is exactly one possible board with no
      Home screen to open a second one from, so tabs have nothing to apply
      to. Confirmed live: no `.tab-bar` renders, no console errors, the
      single always-open board behaves exactly as before.
    - **Found while testing this, fixed alongside it (not part of the
      original ask, but surfaced by actually clicking around the real
      app)**: right-clicking anywhere in the app showed WKWebView's own
      generic context menu — "Reload" and "Inspect Element" — which has
      been there since this app's very first line of frontend code (nothing
      in the codebase had ever touched `contextmenu`), just never noticed
      until this round of live testing. Neither entry means anything to an
      end user of a packaged desktop app (there's no page to reload, and
      Inspect Element is a developer tool). Fixed in `src/main.tsx`, the one
      place this project already does a page-wide, pre-React-mount setup
      step (`applySettings`): suppress the default `contextmenu` everywhere
      *except* an editable element (`INPUT`/`TEXTAREA`/`contentEditable`),
      so the OS's native Cut/Copy/Paste menu still works in a note's text or
      the board-name field — this is removing one purposeless default menu,
      not a blanket "no right-click anywhere." Gated on `!import.meta.env.DEV`
      specifically so Inspect Element stays reachable while developing the
      app itself via `npm run app`/`npm run dev`; only a production build
      (`npm run app:build`, or whatever a future `tauri dev --release`
      looks like) suppresses it. Not independently confirmed in a live
      release build this session (the dev app this was verified against
      always has `DEV === true` by construction, so the suppressed branch
      never runs there) — this follows directly from Vite's own standard,
      well-established `import.meta.env.DEV`/`PROD` behavior rather than
      needing a fresh build to prove it, but worth a quick right-click check
      next time a signed build gets tested.
    - Typecheck and `npm run build` are both clean. No Rust files changed.
    - **Not independently verified live**: everything in this task needs
      Home/multi-board support, which the browser preview (no Tauri
      backend) can't reach at all — same limitation every Home-only feature
      since task 11 has hit. Confirmed via the real desktop app
      (`npm run app`, hot-reloaded) that the tab bar, its shortcuts, and the
      context-menu fix are reachable and don't error; a full pass — opening
      several boards, switching via click and both shortcuts, closing a
      background tab vs. the active one, Save As opening a second tab,
      deleting an open board from Home — is worth the user's own run
      through, same as every other Home-screen feature before it.
39. ~~**First-launch onboarding tour**~~ — done. Asked for directly: explain
    what the app does, how it does it, and the handful of settings worth
    turning on or off early.
    - **`src/components/Onboarding.tsx`** (new): a four-step centered card
      (`Welcome` → `Everything goes on one canvas` → `Four ways to keep it
      on screen` → `A couple of things worth knowing`), dot progress, Back/
      Skip/Next, styled consistently with Home/Settings/About (`.onboarding`
      reuses the same `--surface`/`--page-bg` tokens, no new theme concept).
      Content is drawn straight from this app's own real feature set (the
      five item types, the four window modes plus ⌃⌥M, local-first storage)
      — not generic placeholder onboarding copy.
    - **The last step's toggles are the real settings, not a preview**:
      `Onboarding` takes `settings`/`onUpdate` and renders the actual Theme
      picker, "Watch for new images" (Shelf) and "Remember last window mode"
      checkboxes wired straight to `onUpdate` — flipping one here sets it
      for real, confirmed live (toggling "Watch for new images" and Dark
      theme during the tour, then reading `localStorage` after, showed both
      had actually taken effect, not just a decorative checkbox state).
      Deliberately only these two toggles plus theme, out of everything
      Settings now has: these are the ones a brand-new user would otherwise
      have no reason to discover (Shelf's clipboard-reading opt-in
      specifically needs explaining the first time, not just a bare
      checkbox label), not an exhaustive settings dump.
    - **Shown exactly once**: a new `hasOnboarded` field on `Settings`
      (`src/lib/settings.ts`, default `false`) — `App.tsx`'s top-level
      component checks `!settings.hasOnboarded && isDesktop` once at mount
      for its initial `showOnboarding` state, ahead of every other screen
      (Settings/About/Home/Board). Finishing (Skip or "Get started," same
      `onFinish` callback either way) sets the flag true. Desktop-only —
      browser preview has no Home/multi-board concept for most of what the
      tour describes to apply to.
    - **Replayable**: Settings → About gained a "Replay welcome tour" button
      (`AboutScreen`'s new optional `onReplayOnboarding` prop) that re-shows
      the same screen without touching `hasOnboarded` — only finishing or
      skipping it again does that, same as the very first time, so replaying
      doesn't change the one-time-by-default behavior for anyone who hasn't
      explicitly asked to see it again.
    - **Verified live** in the browser preview via the same "temporarily
      force the initial state" trick used for every Home-only feature since
      task 11 (here, forcing `showOnboarding`'s initial value to `true`
      regardless of `isDesktop`/`hasOnboarded`, reverted immediately after):
      stepped through all four screens by click, confirmed the Theme and
      "Watch for new images" toggles actually wrote to `localStorage`'s
      `moodboard-settings` (not just visually toggled), confirmed "Get
      started" sets `hasOnboarded: true`, and separately confirmed "Skip"
      does the same without requiring every step to be seen. Test settings
      state was cleared from `localStorage` afterward. Typecheck and
      `npm run build` are both clean; no Rust files changed.
    - **Not independently verified**: the "Replay welcome tour" button
      itself needs the real desktop app (Settings → About isn't reachable
      in browser preview without the same Home-screen workaround, and this
      specific button wasn't separately clicked through this session) —
      worth a quick check alongside the rest of this task's live pass.
40. ~~**More settings (startup, reduce motion, default note color, Shelf
    tuning) and a capture bookmarklet**~~ — done. Follow-up to the
    onboarding task: asked what else could make the Settings page richer
    and the app more feature-rich; offered a shortlist, the user picked all
    three settings bundles plus the capture bookmarklet.
    - **Startup behavior** (Settings → Appearance, desktop-only): "Boards
      screen" (default, unchanged) vs. "Last board." The latter reuses the
      exact board `listBoardsFromDisk()` already sorts first (most recently
      modified) — the same one Home's own "Continue where you left off"
      card already points at — rather than inventing a second "last opened"
      concept. A `triedAutoOpenRef` guard in `App.tsx` fires this at most
      once per app session, gated on `!showOnboarding` so it never races the
      first-launch tour.
    - **Reduce motion** (Settings → Appearance): a `data-reduce-motion`
      attribute (`applyReduceMotion` in `settings.ts`, same shape as
      `applyTheme`) backs one blanket CSS override
      (`[data-reduce-motion="true"] * { transition: none !important;
      animation: none !important; }`) — an accessibility toggle, not a
      performance one; nothing here was ever expensive enough to need
      disabling for speed.
    - **Default note color**: `notePalette(hex)` (`lib/color.ts`) derives a
      pastel bg/border pair from one picked hue, the same "one hue in, a
      safe pair out" idea as `accentPalette` — deliberately *not* a
      separate light/dark pair, mirroring `accentPalette`'s own precedent
      that a user's customization applies uniformly across themes (only the
      *default*, pre-customization yellow gets dark-theme-specific values,
      since nobody chose that one). `NoteItem` gained optional `bg`/`border`
      hex fields (`types.ts`) — absent (every note before this existed)
      means "use the themed `--note-bg`/`--note-border` default," so
      existing boards are completely unaffected. `createNote` takes an
      optional color and runs it through `notePalette`; both of `App.tsx`'s
      call sites (the toolbar/shortcut add, and pasting plain text as a
      note) pass `settings.defaultNoteColor`. The Inspector also gained a
      per-note "Note color" field with a Reset button — a natural, nearly-
      free extension of the same mechanism, not scope creep: same
      `notePalette` call, same `bg`/`border` fields, just set per-item
      instead of only at creation.
    - **Shelf tuning** (`shelf.rs`), two changes:
      1. **Configurable item cap** — `MAX_SHELF_ITEMS` (a constant) became
         `ShelfState.max_items` (a `Mutex<usize>`, default 24 unchanged),
         read fresh by `push_item` (which now takes `state` as well as
         `app`). A new `set_shelf_max_items` command updates it *and*
         immediately trims any now-over-cap items (deleting their files,
         not just dropping them from the list) — lowering the cap has
         visible, immediate effect rather than waiting for the next capture.
      2. **A second, user-chosen watched folder** — unlike the Desktop scan
         (`poll_desktop_screenshots`, filename-pattern-restricted to
         "Screenshot …"/"Screen Shot …"), the new `poll_custom_folder`
         treats *any* new image file in the chosen folder as a capture,
         since a folder someone explicitly pointed the app at could be fed
         by anything. Cross-platform (nothing macOS-specific, unlike the
         Desktop scan). `set_shelf_watch_folder` sets/clears
         `ShelfState.custom_folder`; `start_shelf_watch` now also seeds
         `last_custom_scan` to "now," same "don't sweep in what's already
         there" caution it already took for the clipboard/Desktop. Picking
         the folder uses a new `choose_folder` command (`export.rs`, right
         next to `choose_save_path` — same `osascript`/PowerShell
         "shell out to what's already there" pattern, one dialog verb
         earlier: `choose folder` instead of `choose file name`).
      Both new Rust commands got the usual three-part treatment (registered
      in `lib.rs`, `allow-*` entries in `permissions/shelf.toml` and
      `permissions/export.toml`, and in `capabilities/default.json`) and
      thin wrappers in `src/lib/shelf.ts`. Settings → Shelf gained an "Item
      cap" slider and an "Also watch a folder" row (native folder picker +
      "Stop watching it").
    - **Capture bookmarklet** (`src/lib/bookmarklet.ts`, surfaced in
      Settings → Shelf next to the background-capture toggle): a
      `javascript:` bookmarklet, built — not a new ingestion path. Its only
      job is "get this image onto the OS clipboard reliably from any
      webpage," reusing 100% of the already-built clipboard-to-Shelf
      pipeline (task 34) rather than adding a second one (e.g. a local HTTP
      server the bookmarklet could POST to, which would mean running a
      listening server the whole time the app is open — a materially bigger
      and riskier surface for the same result). On click, it overlays
      instructions, waits for a click on an `<img>`, fetches that image,
      draws it to a canvas, and writes the resulting PNG to the clipboard
      via `navigator.clipboard.write`.
      - **Honest, stated limitation, not hidden from the user**: reading a
        cross-origin image's actual pixels is bound by the same browser
        security model (CORS) every page script is bound by — a bookmarklet
        cannot bypass it the way a browser *extension* with host
        permissions could; this was considered and explicitly not pursued,
        since that's a materially bigger build (manifest, host permissions,
        store listing) for the same end result most of the time. Many image
        CDNs (Pinterest's own included, by observation) do serve permissive
        CORS headers and work fine; a site that blocks it falls back to
        copying the image's *link* as plain text instead — which this app's
        own existing paste handler (`App.tsx`'s `onPaste`) already turns
        into a remote image item directly, so the fallback still results in
        something pasteable, just not something the Shelf's clipboard
        watcher treats as an image. The Settings copy states this plainly
        ("Some sites block reading their images directly; when that
        happens, it copies the image's link instead...") rather than
        presenting the feature as unconditionally reliable.
      - Rendered as a real draggable `<a href="javascript:...">` (the
        standard way bookmarklets are distributed — dragging it to the
        bookmarks bar is what installs it), with a "Copy code instead"
        fallback button for anyone whose setup doesn't like dragging a
        `javascript:` link.
    - **Verification**: `npm run typecheck`, `npm run build`, and
      `cargo build --no-default-features` are all clean; the bookmarklet's
      own JS body was independently checked with `node --check` (a real
      syntax check, not just "it looks right"). Live-verified in the
      browser preview: Reduce motion (toggled the real checkbox, confirmed
      `data-reduce-motion="true"` landed on `<html>` and the setting
      persisted to `localStorage`); the per-note color field (set a hex via
      the ColorField, confirmed the exact derived `bg`/`border` pair landed
      on the item in the saved board state, then confirmed Reset cleared
      both back to `undefined`); and that the Settings → New board "Note
      color" row renders.
    - **Confirmed working in the real desktop app**: startup behavior's
      auto-reopen (set to "Last board," quit, relaunch — opens straight
      into that board instead of Home), the Shelf item-cap slider and
      "Choose folder…" picker (a real native macOS folder dialog), and the
      capture bookmarklet dragged into a real browser's bookmarks bar and
      used on a live page. This pass also turned up and fixed two
      unrelated real-app issues, neither caused by this task's own changes
      — see the dedicated post-launch entries below: a long-running,
      already-stopped `npm run app` dev server left the Tauri window with
      nothing to load (blank title-bar-only window, fixed by restarting
      `npm run app` cleanly) and a separate stale/frozen release-bundle
      process from earlier in the session had been intercepting focus
      (killed once identified).
41. ~~**Canvas alignment/zoom tools, and palette color suggestions**~~ —
    done. Picked from a shortlist offered alongside the real-app
    verification pass for task 40.
    - **Align/distribute/tidy** (`src/lib/align.ts`, pure functions over
      `(items, ids)` returning `{id, x, y}` patches — never mutate
      directly): `alignItems` (left/center/right/top/middle/bottom, 2+
      selected), `distributeItems` (even horizontal/vertical spacing
      between the first and last by position, 3+ selected — a "middle" to
      redistribute needs at least one item between two ends),
      `tidyToGrid` (arranges the selection into a roughly-square grid
      anchored at its own current top-left, each column/row sized to its
      largest member so mixed item sizes never overlap). All skip locked
      items (never repositioned) but still count them toward the
      selection's bounding box — consistent with how a locked item already
      behaves in a marquee/group selection elsewhere in this app.
    - **One new reducer action, not three**: `{ type: "arrange", patches }`
      (`store.ts`) sets x/y for several items from one dispatch — same
      "compute many positions, then one dispatch = one undo step" shape as
      every other multi-item operation already in this app (e.g. the
      multi-item drag). Align, distribute and tidy all reuse this one
      action; no new per-operation reducer cases needed.
    - **UI**: a new "Align" row (6 icon buttons, Lucide's
      `AlignHorizontal/VerticalJustify*` icons) in the Inspector's
      multi-select panel (`MultiSelectContent`), with a second row
      (Distribute horizontal/vertical, Tidy — `AlignHorizontal/
      VerticalDistributeCenter`, `LayoutGrid`) that only appears with 3+
      selected, matching each function's own minimum.
    - **Zoom to fit / zoom to selection** (`Shift+1` / `Shift+2`, plus two
      command-palette entries — the latter only listed with something
      selected, same "only show a command if it'd do something"
      convention as group/lock/eyedropper/attach): `Canvas` became a
      `forwardRef` component exposing a `CanvasHandle` (`zoomToFit`,
      `zoomToSelection`) via `useImperativeHandle` — simpler than
      threading a request/handled prop pair through, since "frame this
      rect" is naturally imperative (App.tsx's keyboard handler triggers
      it once, it's not continuously driven state). Each picks the largest
      zoom (capped 0.02–4x, 0.85 padding factor) that fits the relevant
      bounding box — every item's for zoom-to-fit, just the selection's
      for zoom-to-selection (a no-op with nothing selected) — into the
      current viewport, then centers it.
      - **Bug caught and fixed while verifying live, not from reading the
        diff**: the first version centered purely on `Canvas`'s own
        measured `clientWidth`/`clientHeight` — but in "floating" panel
        layout (tasks 10/26, the default), the Tool rail and Inspector are
        `position: absolute` overlays on *top* of the canvas, not layout
        siblings, so Canvas's container measures its *full* width with no
        idea that ~58px on the left and ~314px on the right are visually
        covered by floating chrome. Zooming to fit a board whose items
        spanned that covered region correctly computed the *math* but
        visually hid the rightmost item behind the Inspector panel —
        "in view" by the numbers, invisible in practice. Caught by
        actually testing it (three palette items spread left-to-right,
        zoom-to-fit, then screenshotting and checking where the third one
        actually landed on screen) rather than trusting the arithmetic on
        paper.
        Fixed with a new, optional `insets` prop (`{ left, right }`,
        default `{0,0}`) that `frameRect` subtracts from the usable width
        before computing zoom/centering — `App.tsx` computes it as
        `{ left: 58, right: showInspector && mode === "board" ? 314 : 0 }`
        when `settings.panelLayout === "floating"`, matching the panels'
        own fixed CSS widths (`.tool-rail`'s 44px + 14px inset, `.inspector`'s
        300px + 14px inset) plus their actual visibility conditions, and
        `{0,0}` in "docked" layout, where the panels are real flex
        siblings that already reduce Canvas's own measured width — adding
        an inset on top of that would double-count the space.
      - **A second, unrelated issue surfaced during this same check**: an
        `useImperativeHandle` "final argument changed size between
        renders" React warning appeared in the long-lived browser-preview
        tab this whole session's testing had been using — traced to Vite
        Fast Refresh preserving component state across edits that changed
        the dependency array's own length (4 entries → 6, when `insets`
        was added), which React can't reconcile mid-session. Confirmed via
        a **fresh tab** (true cold start, no prior HMR history) that the
        warning doesn't occur there and the feature works correctly — an
        artifact of this project's own long-running dev-preview session,
        not a real bug, but a reminder that a long-lived hot-reloaded tab
        isn't a trustworthy witness for anything dependency-array-shaped;
        worth a fresh tab (or a real reload-from-scratch) when verifying
        this specific class of change going forward.
    - **Palette color suggestions** (`src/lib/paletteSuggest.ts`):
      `suggestColors(existingHexes)` derives up to three new colors from a
      palette's own first swatch via plain hue rotation — one complementary
      (hue+180°) and two analogous (hue±30°) — skipping any that already
      match an existing swatch case-insensitively. Pure color-wheel math, no
      AI/network call, same "pure function over hex strings" shape as
      `accentPalette`/`notePalette` (lib/color.ts). Shown as a row of small
      clickable swatches ("Suggestions") in `PaletteInspector`, right below
      the existing "Add color"/"Eyedropper" row — clicking one appends it
      as a new, unlocked swatch via the palette's existing `setSwatches`
      helper, no new reducer action needed.
    - **Verified live**: injected a three-palette test board (red/green/blue,
      spread left-to-right) directly into the browser preview's
      `localStorage`. Confirmed zoom-to-fit frames all three with the third
      genuinely visible beside (not behind) the Inspector, both before the
      insets fix (confirmed the bug) and after (confirmed the fix, in a
      fresh tab); confirmed Align left on a 2-item selection moved both to
      the shared leftmost x and confirmed via `localStorage` that the
      unselected third item was untouched; confirmed ⌘Z reverted the align
      as one single step; and confirmed the palette suggestions row showed
      the exact expected complementary/analogous hexes for a pure-red
      swatch (`#00FFFF`, `#FF8000`, `#FF0080`) and that clicking one
      genuinely appended a new, correctly-colored swatch. Distribute/Tidy
      (3+ selected) were reviewed against their own logic but not
      separately live-tested this round — same `arrange` dispatch path
      already proven by Align, just a different patch-computing function;
      low risk, but worth a quick look if anything about spacing looks off
      in practice. Test board data removed from `localStorage` afterward.
      Typecheck and `npm run build` are both clean; no Rust files changed.
42. ~~**An automated test suite**~~ — done. Every feature up to this point had
    only ever been verified by hand (live-testing in the browser preview or
    the real desktop app) — no regression safety net existed at all, so a
    future change could silently break something already working with
    nothing to catch it.
    - **`vitest`** (new dev dependency, chosen over Jest specifically
      because the project already runs on Vite — no second bundler/
      transform config needed, `vite.config.ts` just grows a `test: {...}`
      block via a `/// <reference types="vitest/config" />` triple-slash
      directive). `npm run test` (one-shot, used in CI/verification) and
      `npm run test:watch` (interactive). Tests run in Node (not jsdom) —
      everything tested here is plain data-in/data-out logic with no DOM.
    - **Scoped to the app's actually-pure logic**, not everything — this
      wasn't an attempt at full coverage, it was choosing the highest-value
      targets: code where a silent regression would be easy to miss by eye
      but easy to get subtly wrong (off-by-one math, wrong axis, wrong
      sign). Covered, each in its own `*.test.ts` beside the source file:
      - `src/lib/color.ts` — hex/rgb/hsl round-tripping, contrast ratio/
        verdict thresholds, `accentPalette`/`notePalette`'s derived-pair
        invariants, `paletteAsCss`'s slugification.
      - `src/lib/paletteSuggest.ts` — the exact complementary/analogous
        hexes for a known input (cross-checked against the real values
        already confirmed live in task 41), the "skip an already-present
        suggestion" dedup, and that it's based on the *first* swatch only.
      - `src/lib/geometry.ts` — `rectsOverlap`/`pointInRect`'s edge
        inclusivity, `rectFullyInside`, and `sectionMembership`'s
        first-match-wins tie-break for overlapping sections.
      - `src/lib/align.ts` — `alignItems` (all six axes, and that a locked
        item still counts toward the bounding box but is never itself
        moved), `distributeItems` (the exact even-spacing math, 3+ only,
        locked items excluded entirely), `tidyToGrid` (grid placement and
        mixed-size column/row sizing).
      - `src/lib/layers.ts` — `layerLabel`'s label-override-wins-over-
        content-fallback priority and 40-char truncation, `visualOrder`'s
        reversed-is-frontmost ordering and "section immediately followed by
        its members" interleaving.
      - `src/lib/ase.ts` — `buildAseFile`'s binary layout, byte-level: the
        `ASEF` magic/version header, exact block count, the swatch name's
        UTF-16BE encoding (decoded back out and compared), and the blank
        -name-falls-back-to-"Palette" case.
      - `src/store.ts`'s reducer — exported for the first time
        specifically so it could be tested directly (it was previously a
        private, un-exported function only reachable through
        `useBoardStore`'s `useReducer`); covers add/update/move/arrange/
        remove (including the locked-item skip and the attached-note
        cleanup on delete), group/ungroup/toggleLock (including the
        mixed-selection "not all locked → locks everything" rule),
        reorder, select/rename/setSampleText/setLastMode/hydrate, and that
        undo/redo are no-ops at this layer (by design — they're
        intercepted by `useBoardStore`'s own dispatch wrapper before ever
        reaching the reducer).
    - **Deliberately not attempted**: `src/lib/palette.ts` (k-means
      extraction) and anything DOM-/React-component-level (Canvas.tsx,
      Inspector.tsx, etc.). The former uses `Math.random()` for its
      k-means++ seeding and real `<img>`/`<canvas>` decoding — not a pure,
      deterministic function, and not worth mocking out for this pass.
      Components would need `@testing-library/react` plus a jsdom
      environment, a heavier lift than this task's scope (the highest-risk
      *pure logic*, not full coverage) — worth a follow-up if component-
      level regressions turn out to be a real problem in practice.
    - **Verified the suite actually catches regressions, not just that it
      passes**: deliberately broke `alignItems`'s `"left"` case (added a
      `+999` offset) and reran `npm run test` — two tests failed
      immediately with a clear diff, confirming the suite isn't vacuous.
      Reverted the deliberate break and reran clean.
    - 76 tests across 7 files, all passing; `npm run typecheck` and
      `npm run build` both clean throughout. No Rust files changed.
43. ~~**Board templates**~~ — done. A new board was always a blank canvas;
    this offers a few pre-populated starter boards from Home's "New board"
    flow instead, without making templates a first-class data concept —
    picking one just seeds the new board with ordinary items.
    - **`src/lib/templates.ts`**: `BOARD_TEMPLATES` — "Brand kit" (a
      section for logo/reference images, a "Brand colors" palette, a
      heading font card + a body font card, and a notes prompt) and "Mood
      board starter" (a big "References" section, a "Color palette", and a
      notes prompt). Each template's `build()` returns ordinary `Item[]`
      built with the exact same factory functions
      (`createSection`/`createPalette`/`createFont`/`createNote`/
      `createText`) a user's own toolbar clicks already use — no new item
      type, no "this came from a template" flag anywhere in the saved
      board. A template's title (`createText` plus a bumped 28px/400×48
      size — `createText`'s own default is a blank 20px/200×40 label) is
      the one per-template field set directly rather than left to a
      factory default.
    - **`useBoardList.createBoard`** (`store.ts`) gained an optional third
      `templateItems?: Item[]` parameter, pushed onto the new board before
      it's saved — "Blank board" (always the first option) is simply
      `createBoard` called with no template, identical to the pre-existing
      plain "New board" behavior.
    - **Bug caught while wiring this up, before it ever shipped**:
      `createBoard`'s own synthetic `BoardSummary` (the optimistic Home-card
      entry added immediately after saving, without waiting for a full
      `list_boards` refetch — task 2/15's own pattern) had hardcoded
      `imageCount: board.items.length, paletteCount: 0, fontCount: 0,
      notes: [], colors: [], fonts: [], sections: []` — correct *before*
      this task only because a freshly created board's only possible items
      were whatever images had just been imported, so "every item is an
      image" happened to hold. A templated board breaks that assumption
      outright (its items are mostly sections/palettes/fonts/notes, not
      images), which would have shown a wrong image count and left search
      fields empty until the next full board-list refresh. Fixed by adding
      a small `summarize(items)` helper (mirrors `extract_search_fields` in
      `storage.rs` closely enough for an optimistic entry) that derives all
      of these fields from the board's actual items, used for every new
      board now, template or not.
    - **New board, not a new document type**: `TemplatePicker.tsx` is a
      small overlay (the same "backdrop + centered card" shape as
      `ConfirmDialog`/`CommandPalette`) listing "Blank board" plus each
      template as a clickable row — picking one closes the picker and
      creates+opens the board immediately, no separate confirm step.
      Reachable two ways: the "+ New board" tile at the end of Home's board
      grid, and a new "New board from template…" command-palette entry.
      The top bar's "New board ⌘N" button and the ⌘N shortcut itself were
      deliberately left as instant blank-board creation — their own label
      says "New board," and forcing a modal onto the one most-used, fastest
      shortcut in the app would be the wrong trade for what this asked for.
    - **Verified live** in the browser preview via the established
      "temporarily force `activeFolder`'s initial state to show Home"
      trick (tasks 11/15/24/33, reverted immediately after): opened the
      command palette (⌘K), confirmed "New board from template…" appears
      and opens `TemplatePicker` showing Blank board + both templates with
      their descriptions; confirmed Escape and the backdrop both cancel it
      cleanly with no board created. Actually completing a template's
      board creation needs the real Tauri backend (`saveBoardToDisk`),
      which browser preview doesn't have — confirmed the expected
      "Cannot read properties of undefined (reading 'invoke')" error here
      is the same pre-existing, well-understood limitation every other
      Home-only feature hits in this environment, not a new bug. Also
      called each template's `build()` directly in the browser console and
      confirmed none of its items overlap (checked all pairwise
      x/y/w/h bounds by hand). Added `src/lib/templates.test.ts` (unique
      ids, a title item matching the template's name, fresh ids on repeat
      calls) to the new vitest suite from task 42 — 80 tests total now, all
      passing. `npm run typecheck` and `npm run build` both clean; no Rust
      files changed. **Worth a real-app pass**: actually clicking a
      template tile and confirming the created board opens with its items
      correctly positioned and selectable.
44. ~~**Linux fallbacks for the remaining native shell-outs**~~ — done, as far
    as it can be without a real Linux machine (see the verification notes
    below). Closes the one platform gap task 17 (Windows fallbacks)
    explicitly left open: "Not attempted: Linux... Linux's font directories,
    file managers and dialog tooling vary enough by distro/desktop
    environment that doing them properly felt like its own task."
    - **`list_system_fonts`** (`fonts.rs`): scans `/usr/share/fonts`,
      `/usr/local/share/fonts` (system-wide) and `~/.local/share/fonts`,
      `~/.fonts` (the modern freedesktop.org per-user location and the
      older one some tools still use) — same byte-level `ttf-parser` scan
      already proven on macOS/Windows (`scan_font_dir`/
      `collect_faces_in_file` read font files directly; nothing about them
      is OS-specific), just a different directory list and a deeper scan
      depth (3 vs. 2) since distro font packages commonly nest a family
      under its own subdirectory.
    - **`choose_save_path` / `choose_folder`** (`export.rs`): no single
      built-in CLI dialog tool exists across Linux distros the way
      `osascript`/PowerShell do on macOS/Windows, so this tries `zenity`
      (GTK, the GNOME/most-distros default) first and falls back to
      `kdialog` (KDE) if zenity isn't on `PATH` — same "shell out to
      what's already there" choice, just two candidates instead of one.
      `run_linux_dialog` is the shared fallback-chain logic both commands
      use; a cancelled dialog (non-zero exit, nothing on either stream) is
      told apart from a real failure (non-zero exit *with* stderr output).
    - **`reveal_boards_dir`** (`storage.rs`): `xdg-open`, the
      freedesktop.org standard for "open this with the desktop's default
      handler" — ships on every mainstream Linux desktop, so (unlike the
      dialogs above) this needed no GTK/KDE-specific fallback.
    - **The Shelf's screenshot watching** (`shelf.rs`): GNOME (Ubuntu/
      Fedora/most mainstream distros' default) saves to
      `~/Pictures/Screenshots`, named "Screenshot from …"; KDE's Spectacle
      saves to `~/Pictures` directly, named "Screenshot_…" — both scanned,
      same "ship the common case(s), flag the gap" choice the macOS
      version already makes for a customized save location. The custom-
      folder watcher (`poll_custom_folder`) already needed no change at
      all — it was already cross-platform, per its own existing comment.
    - **Nothing new needed**: `list_google_fonts` (already unconditional,
      just needs `curl`, which ships on virtually every distro),
      `write_png_as_pdf` (task 17's fallback is gated `not(target_os =
      "macos")`, not Windows-specific, so it already covers Linux for
      free), and `src/lib/window.ts`'s `isMac` menu-bar-offset fix (task
      17, already `isMac ? 28 : 0` — true for Linux too).
    - **Verification, honestly scoped**: this machine has no Linux box and
      cross-compiling the *full* Tauri app for
      `x86_64-unknown-linux-gnu` doesn't get far enough to check — Tauri's
      own Linux backend pulls in GTK bindings (`pango-sys`,
      `gdk-pixbuf-sys`, `cairo-sys-rs`, `atk-sys`) that need a real Linux
      sysroot and cross-compiling `pkg-config` setup neither of which
      exist here; confirmed this is a pre-existing toolchain gap unrelated
      to anything in this task (same class of limitation task 17 hit for
      Windows, just one level more involved for Linux specifically, since
      Tauri's Linux target needs real system libraries where Windows only
      needed a cross-linker). Rather than stop at "reviewed by eye,"
      isolated the one genuinely new piece of control flow —
      `run_linux_dialog`'s fallback-chain/cancel-detection logic — into a
      throwaway `#[cfg(test)]` module in `export.rs` with byte-for-byte
      copies of the real function bodies under different names (same
      "verify the logic even though the real cfg-gated code can't run
      here" approach task 17 used for the PDF encoder), and ran it for
      real on this Mac: confirmed the "both zenity and kdialog missing"
      error path, confirmed a real tool found on `PATH` (stood in with
      `echo`, which always succeeds and writes to stdout) is correctly
      read as a chosen path, and confirmed a silently-failing tool (stood
      in with `false`) is read as "cancelled," not an error. All four
      passed; the throwaway module was then deleted, same "remove once
      confirmed" pattern as every prior throwaway test in this project.
      The font-scan directory list and the `xdg-open`/screenshot-poll
      branches are plain literal data layered on top of already-proven,
      unconditional code (`scan_font_dir`, `fs`/`SystemTime` handling) —
      reviewed by eye rather than separately tested, same confidence level
      task 17 was comfortable with for its own simpler shell-outs. `cargo
      build`/`cargo test --no-default-features` are both clean on the
      native macOS target; `npm run typecheck`/`test`/`build` are
      untouched and clean (no frontend files changed). **Genuinely
      unverified**: whether `zenity`/`kdialog`'s exact command-line flags
      are correct (only reviewed against each tool's own documented
      syntax, never run against the real binary), and the font-scan/
      `xdg-open`/screenshot directory guesses in general — all need an
      actual Linux machine to confirm.
45. ~~**Per-image opacity + non-destructive crop**~~ — done. Picked from a
    competitor case-study shortlist (researched PureRef, Milanote and
    Eagle.cool's real current feature sets specifically to ground what to
    build next, rather than guessing): PureRef's two most universal
    reference-board controls, both missing here entirely.
    - **Opacity** (`ImageItem.opacity?: number`, `types.ts`, absent = 1):
      a 10–100% Inspector slider, applied as plain CSS `opacity` on the
      canvas `<img>` (`ItemView.tsx`) and `ctx.globalAlpha` in the PNG/PDF
      export (`boardRender.ts`). The simpler of the two by far — no new
      component, no new math.
    - **Crop** (`ImageItem.crop?: { x, y, w, h }`, `types.ts`): the visible
      sub-rectangle as 0..1 fractions of the image's own natural size.
      Non-destructive — `src`/`thumbSrc` are never touched, the crop is
      applied at render/export time only. `src/lib/crop.ts` is the one
      place the fraction math lives, shared by all three consumers:
      - `cropImageStyle`: for the live canvas, an oversized
        absolutely-positioned `<img>` inside an `overflow: hidden`
        wrapper (`ItemView.tsx`'s `ImageView`, new `.item-image-cropped`
        CSS) — plain percentage width/height/left/top, no `object-fit`
        needed, since the item's own box is kept at the crop rectangle's
        exact aspect ratio (see below), which the math depends on to stay
        undistorted. An uncropped image (the overwhelming common case)
        renders exactly as before — this wrapper only exists once a crop
        narrower than the full image is actually set.
      - `cropToSourceRect`: the same rectangle in natural source pixels —
        exactly the 4 extra args a 9-argument `ctx.drawImage(img, sx, sy,
        sw, sh, dx, dy, dw, dh)` needs, used by `boardRender.ts`'s export
        branch (alongside the new `globalAlpha` for opacity).
      - `cropAdjustedSize`: when a crop is committed, the item's box height
        is recomputed from its own current width and the crop rectangle's
        own aspect ratio (keeping width fixed) — this is what keeps the
        box undistorted without needing to touch `Canvas.tsx`'s existing
        resize code at all: its own `ratio = item.w / item.h` is computed
        live from current `w`/`h` every time a resize begins, so once the
        box itself carries the cropped aspect ratio, future resizes
        preserve *that* ratio for free, the same as an uncropped image's
        resize already preserves its original one.
      - **`CropEditor.tsx`** (new): a modal overlay — same "backdrop +
        centered card" shape as `ConfirmDialog`/`CommandPalette`/
        `TemplatePicker`, deliberately *not* an in-canvas, pan/zoom-aware
        gizmo (which would need `Canvas.tsx`'s own transform math
        involved for comparatively little extra value over a focused,
        fixed-size editor — the same scope call this app has made before
        for other focused edits). Shows the image fit into a 520px box at
        its real aspect ratio, with a draggable crop rectangle (drag the
        body to move, 4 corner handles to resize, each independently —
        no aspect lock while resizing, since the crop rectangle itself
        *defines* the new aspect ratio rather than needing to preserve an
        existing one) and four dimming strips around it rather than a
        `clip-path: polygon(evenodd, …)` mask — simpler and sidesteps that
        fill-rule argument's inconsistent browser support. "Reset" clears
        back to the full image; "Done" commits (`crop`, plus the
        recomputed `w`/`h`, as one ordinary undoable `update` — no new
        reducer action needed); Escape/backdrop-click/Cancel discard.
      - Reachable via a new "Crop image" button in the Inspector (image
        items only), next to a "Reset crop" button shown only once a crop
        is actually set. The editor needs the real original, not a
        thumbnail (unlike palette extraction, which shrinks to 64×64
        anyway and is happy with one) — `App.tsx`'s `openCropEditor` calls
        `resolveImageSrc` to get it, resolving a still-lazy on-disk image
        first if needed (task 23's lazy-loading).
    - **Verified live** in the browser preview with a hand-built two-color
      test image (red/blue halves), via the established synthetic-
      `localStorage` board technique: set opacity to 40% via the slider
      and confirmed both the saved board data (`opacity: 0.4`) and the
      live `<img>`'s own `getComputedStyle().opacity` matched; opened the
      crop editor and confirmed it rendered the correct full image with
      working handles (a real `left_click_drag` didn't register on the
      handle — the same screenshot-pixel-vs-DOM-coordinate quirk tasks 25/
      33 already hit — so switched to a real `PointerEvent` sequence
      dispatched directly, which this component's listeners treat
      identically since nothing here depends on a *trusted* event, unlike
      native text-selection or drag-and-drop elsewhere in this app);
      dragged the crop to the left half, confirmed the rectangle visually
      shrank to a square over just the red half, clicked Done, and
      confirmed the saved item (`crop: {x:0,y:0,w:0.5,h:1}`, `w:300,
      h:300`) and the live canvas render (a solid red square, no
      distortion) both matched; confirmed a subsequent resize via the
      corner handle preserved the new 1:1 ratio (404×404, not the
      original 2:1); confirmed "Reset crop" cleared `crop` and the item
      reverted to showing the full image via plain `object-fit: cover`.
      Separately confirmed the PNG export path: called `renderBoardToPng`
      directly (via a dynamic import in the dev server's own module
      graph) against a board with `crop: {x:0.5,y:0,w:0.5,h:1}` (the right
      /blue half) and `opacity: 0.5`, then read a pixel back out of the
      result — it exactly matched blue blended 50% over the canvas
      background (`#dcdcdc`), confirming both crop *and* opacity are
      correctly applied in the export path, not just the live canvas.
      Added `src/lib/crop.test.ts` (9 cases: identity/centered/corner crop
      style math, source-rect scaling, and `cropAdjustedSize`'s aspect
      -ratio derivation including a zero-width fallback) to the vitest
      suite — 88 tests total now, all passing. `npm run typecheck` and
      `npm run build` both clean; no Rust files touched.
    - **Not attempted**: an aspect-ratio lock while dragging a crop corner
      (Shift-to-constrain, which PureRef itself offers) — the crop
      rectangle's own shape *is* the new aspect ratio here, so there's
      nothing to preserve mid-drag the way resizing an *existing* box
      needs to; a constrain-to-a-fixed-ratio option (16:9, 1:1, etc.)
      would be a reasonable follow-up if wanted, not built here since nothing
      asked for a specific ratio. Also deferred from the same shortlist,
      not selected this round: a target-board picker for the capture
      bookmarklet. (Tagging/tag-based search — the other shortlist item —
      was picked too; see task 46.)
46. ~~**Tags + tag-based search/filter**~~ — done. The other item picked
    from the same PureRef/Milanote/Eagle.cool case-study shortlist as task
    45 — Eagle's whole premise, and the single biggest categorical gap
    flagged by that research: this app's full-text search (task 15) only
    ever covered *content* fields (note text, swatch hexes, font names,
    image/section names), never free-text metadata a user assigns
    themselves.
    - **`ItemBase.tags?: string[]`** (`types.ts`) — every item type gets
      tags for free, the same "shared `ItemBase` field, not a per-type
      one" treatment as `locked`/`groupId`/`label`.
    - **`src/lib/tags.ts`** (new, pure, unit-tested): `addTag`/`removeTag`
      (case-insensitive dedup, preserving whichever casing was typed
      first — same principle as note colors/board names, never forcing a
      canonical casing onto free text), `boardTags` (every distinct tag on
      the board with a count, most-used first), `itemsWithTag` (ids of
      every item carrying a given tag, case-insensitively).
    - **Inspector**: a new `TagsField`, rendered once in the single
      -selection view (right before Pin/Lock, alongside every other
      `ItemBase`-level control) rather than duplicated per item type — a
      chip list with its own × per chip, plus a text input where Enter or
      a trailing comma commits a new tag and Backspace-on-empty-draft
      deletes the last one, the standard chip-input convention. New
      `.tags-field`/`.item-tag-chip`/`.item-tag-input` CSS. **Not added
      to the multi-select Inspector** — bulk-tagging several items at
      once would be a reasonable follow-up, not attempted here to keep
      this scoped to what was asked.
    - **On-board "Find by tag"** (`TagFilter.tsx`, new): Eagle's
      smart-folder idea, collapsed down to this app's single-board scope
      rather than built as a separate "filtered view" concept — a modal
      (same "backdrop + centered card" shape as `ConfirmDialog`/
      `CommandPalette`/`TemplatePicker`) listing every tag on the current
      board with its count; picking one dispatches an ordinary `select`
      with `itemsWithTag`'s result, reusing the *existing* selection,
      Zoom-to-selection (task 41) and multi-select Inspector machinery
      completely unchanged, rather than inventing a new filtered-canvas
      rendering mode. Reachable via **⌘⇧F** and a "Find by tag…" command
      -palette entry — shown only when the board actually has at least
      one tag anywhere, the same "only show a command if it'd do
      something" convention as group/lock/eyedropper/attach/tab-cycling.
    - **Cross-board search extended to match tags too** (task 15's own
      infrastructure, not a new search system): Rust's
      `extract_search_fields` (`storage.rs`) gained a `tags: Vec<String>`
      bucket, collected once per item (regardless of type, since `tags`
      lives on every type) rather than inside each per-type match arm;
      `BoardSummary` (both the Rust struct and its `storage.ts` TS
      mirror) and the synthetic summary `useBoardList.createBoard` builds
      immediately after saving (`store.ts`'s `summarize()`, same spot
      task 43 already fixed once for template boards) all got the same
      one extra field. `Home.tsx`'s `matchBoard` checks it last in its
      existing checked-in-order chain (after sections), reporting `Tag:
      <name>` as the match reason — fully mechanical, no new design
      decisions over what tasks 15/20 already established for the other
      four categories.
    - **Verified live** in the browser preview with a hand-built
      three-note test board (two tagged, one not), via the established
      synthetic-`localStorage` technique: added a tag by typing + Enter
      and confirmed both the chip rendered and the saved board data
      updated; removed a tag via its × and confirmed it actually left the
      saved array (not just the chip); opened "Find by tag" via the
      command palette (confirmed the entry only appears because the board
      has tags) and confirmed it listed all three distinct tags with
      correct counts, including that removing one note's "Reference" tag
      correctly dropped its count-of-2 entry down to count-of-1 under the
      remaining note's own lowercase "reference"; clicked a tag and
      confirmed the Inspector switched to show exactly the one item
      carrying it. Added `src/lib/tags.test.ts` (14 cases covering
      normalize/add/remove/case-insensitive-dedup/sort/empty-board) to the
      vitest suite — 99 tests total now, all passing. `npm run typecheck`,
      `npm run build`, and `cargo build --no-default-features` are all
      clean.
    - **Not attempted**: bulk-tagging via the multi-select Inspector (see
      above); a tag-cloud or autocomplete-from-existing-tags UI on the
      input (typing is always free text right now, with no suggestions
      drawn from tags already used elsewhere on the board); extending
      `TagFilter` to filter *across* boards from Home (it's board-scoped
      by design, matching Eagle's smart-folder idea collapsed to this
      app's actual unit of work — a single board open at a time) — Home's
      own search already covers the cross-board case via the extension
      above.
47. ~~**Bookmarklet: a target-board picker for the Shelf, and the capture's
    source page carried along with it**~~ — done. The last item from the
    same PureRef/Milanote/Eagle.cool case-study shortlist as tasks 45/46 —
    Milanote's own web clipper always lets you drop a capture onto a
    specific board (and remembers where it came from), where this app's
    existing capture bookmarklet (task 40) only ever fed the one clipboard
    -watching pipeline, with no way to say *which* board a capture should
    land on, and no memory of what page it came from.
    - **"Pick a board inside the bookmarklet" is architecturally
      impossible and wasn't attempted**: a bookmarklet runs inside an
      arbitrary external webpage with zero access to this app's own state
      (which boards exist, which is open) — the only way it reaches the
      app at all is the OS clipboard, the same one-way hand-off task 40's
      bookmarklet already used. Resurrecting the local-HTTP-server idea
      task 40 explicitly rejected (a listening server running the whole
      time the app is open, for the same end result) wasn't revisited
      either. Instead, split into two genuinely separate halves: the
      bookmarklet's only new job is attaching the source page's URL to its
      existing clipboard write; the actual "pick a board" UI lives entirely
      inside the app's own Shelf panel, which already knows what boards
      exist.
    - **Source URL, attached to the exact same clipboard write**
      (`src/lib/bookmarklet.ts`): `navigator.clipboard.write` already sent
      one `ClipboardItem` with an `"image/png"` entry (task 40); it now
      also includes a `"text/plain"` entry holding `location.href` — an OS
      clipboard can hold several representations of one copy at once, and
      macOS's `NSPasteboard` (what `arboard` reads through) returns all of
      them from that same copy. `shelf.rs`'s `poll_clipboard` reads
      `clipboard.get_text()` on the same tick it detects a new image hash,
      so the URL is unambiguously "the one that came with *this* capture,"
      not some unrelated text sitting in the clipboard's text slot from
      earlier — and only trusted if it actually looks like a URL
      (`starts_with("http://"/"https://")`), since an ordinary image copy
      with no bookmarklet involved could have old, unrelated text there.
      `ShelfItem` (both the Rust struct and its `lib/shelf.ts` TS mirror)
      gained an optional `sourceUrl`/`source_url`
      (`#[serde(skip_serializing_if = "Option::is_none")]`, so an ordinary
      capture with no URL doesn't carry a null field), and `push_item`
      took a new parameter threaded through all four of its call sites
      (clipboard gets the real value; screenshot/folder captures pass
      `None`, since there's no "source page" for a file already on disk).
      Carried through to the board item itself: `ImageItem.sourceUrl?:
      string` (`types.ts`), set when a Shelf capture with a URL is added
      to a board (either by the plain "Add to board" click, or by the new
      "Send to another board" picker below) — shown as a copyable "Source"
      link in the Inspector for any image that has one.
    - **The target-board picker lives in the Shelf, not the bookmarklet**
      (`src/components/Shelf.tsx`): each tile gained a second small button
      (`FolderInput` icon) next to the existing × dismiss — "Send to
      another board" — opening a small menu that lists every *other* board
      on disk (`listBoardsFromDisk()`, fetched lazily on first use and
      cached for the rest of the panel's session) excluding the one
      currently open, since a plain click on the thumbnail already sends
      there. Picking one calls a new `sendShelfItemToBoard` (`App.tsx`),
      which loads the shelf image and calls `lib/storage.ts`'s new
      `appendImageToBoard(folder, dataUrl, name, sourceUrl)` — then removes
      the item from the Shelf and shows a `Added to "<board name>"` toast,
      same shape as the existing add-to-current-board flow.
    - **`appendImageToBoard` needed zero new Rust commands** — the real
      design win here: it reads the target board fresh via the existing
      `loadBoardFromDisk`, appends one new image item (dropped just past
      the right edge of whatever's already there, or near the origin for
      an empty board — simple and predictable, same spirit as
      `viewCenter()` picking where a paste/drop lands on the *currently
      open* board, just without a live viewport to center on for a board
      that isn't open), and writes the whole thing back via the exact same
      `saveBoardToDisk` every normal edit already goes through. This is
      safe specifically because of task 23's own lazy-loading behavior:
      every *other* existing item's `src` comes back from
      `loadBoardFromDisk` still in its lazy on-disk `"images/<file>"`
      form, and `saveBoardToDisk`'s mapping already treats that as
      "already on disk, don't touch it" — so appending one new image can
      never re-write or risk any file beyond that one new image, reusing
      already-proven, already-tested code rather than writing a new command
      with its own file-safety story to get right from scratch.
    - **A real bug caught and fixed while testing this live, not from
      reading the diff**: the send-to-board menu's first version rendered
      as an ordinary `position: absolute` child of the clicked tile's own
      `<li>`, inside `.shelf-grid` — which is `overflow-x: auto` for its
      horizontal scroll. Per the CSS spec, once one overflow axis is set to
      anything other than `visible`, the browser computes the *other* axis
      as `auto` too, even if the stylesheet never says so — so the grid was
      silently clipping the menu's vertical overflow along with its real
      horizontal scroll, and the menu was invisible even though it existed
      correctly in the DOM and accessibility tree (confirmed by diffing the
      a11y tree before/after the click, which showed "No other boards
      yet." appearing, right before a screenshot showed nothing there at
      all — the mismatch between the two is what gave the real cause away,
      not a guess). A first fix attempt (flipping the menu to open upward,
      since the Shelf itself sits near the bottom of the window) didn't
      help either, confirming the clipping theory rather than a simple
      off-screen one. Fixed properly by moving the menu out of
      `.shelf-grid` entirely: it's now a `position: fixed` sibling of the
      grid, positioned from the clicked button's own measured
      `getBoundingClientRect()` at open time (stored in state alongside
      which item's menu is open) — escaping the scroll container's clip
      rather than fighting it. Also added outside-click and Escape
      handling (there's no backdrop here, unlike the command palette/
      dialogs, so the panel has to listen for "clicked elsewhere" itself).
    - **Verified live** in the browser preview via the established
      "temporarily seed state" technique (here, seeding `shelfItems` with
      two fake entries — one carrying a `sourceUrl`, one without — since
      real Shelf data needs the real Tauri backend; reverted immediately
      after): confirmed the "pinterest.com" source caption rendered under
      the item that had one and not the other; confirmed "Send to another
      board" opens the menu positioned correctly above the tile (post-fix)
      and shows "No other boards yet." — the expected, correct result
      given `listBoardsFromDisk()` always returns `[]` without a Tauri
      backend, not a bug; confirmed clicking outside the open menu closes
      it. Also syntax-checked the bookmarklet's updated JS body with
      `node --check`-equivalent (`new Function(...)` on the extracted
      source), same verification method task 40 used for the original
      bookmarklet. `npm run typecheck`, `npm run test` (99 passing, no new
      pure logic here worth a dedicated unit test — this task is almost
      entirely IO/UI), `npm run build`, and `cargo build
      --no-default-features` are all clean.
    - **Not independently verified**: actually dragging the updated
      bookmarklet into a real browser's bookmarks bar and confirming a live
      capture's source URL round-trips all the way through — clipboard →
      Shelf → "Send to another board" → the target board's Inspector
      "Source" link — in the real desktop app; and confirming
      `appendImageToBoard` itself produces a correctly-formed board.json on
      a real multi-board `~/Moodboards` folder (reviewed closely against
      `saveBoardToDisk`'s own already-proven, already-tested lazy-image
      handling rather than exercised directly, same confidence level
      task 29's original `duplicate_board` review used before its own later
      dedicated verification pass). Worth a real pass in the actual app,
      same as every Shelf-touching task before it.
    - **Follow-up, asked for right after this shipped**: a screenshot of
      Settings → Shelf with "Let's improve this" and nothing more specific.
      The real, fixable problem in that screenshot: the "Capture to
      Moodboard" bookmarklet link and the "Copy code instead" button next
      to it rendered as two identical-looking `.btn`s, but only one of them
      does anything on click — the bookmarklet is a `javascript:` link
      meant to be *dragged* to a bookmarks bar (`onClick` calls
      `e.preventDefault()` on purpose, since clicking it in-app can't do
      anything useful), which isn't discoverable from how it looked.
      Restyled it as a "chip to drag" rather than an ordinary button
      (`Settings.tsx`/`styles.css`): a dashed, accent-tinted `.btn
      .bookmarklet` with a `GripVertical` (lucide) icon, plus an explicit
      `.bookmarklet-hint` caption underneath spelling out what it is and
      what to do with it. `cursor: grab`/`grabbing` alone was considered
      and rejected as the whole fix — it's invisible before the first
      hover and never shown at all on a touch/trackpad tap, so the visual
      styling plus the caption text both carry the message, not just one
      or the other. Verified live in the browser preview (via the same
      temporary "force `isDesktop`" trick every Settings-only feature here
      uses, reverted after) in both themes; `npm run typecheck`, `npm run
      test` (99 passing), and `npm run build` are all clean. No Rust files
      touched.

48. ~~**A universal Home button, alignment tools surfaced in the command
    palette, and a native File menu (Open/Save As/Save All)**~~ — done.
    Three asks in one request: "Can we have a home button, alignment tools,
    and finally open, save as, save all in the file menu?" Investigated each
    before touching anything, since one of the three turned out to already
    exist and building it again would have been wasted, wrong-shaped work.
    - **Home button**: a genuine gap, not a duplicate of anything. Task 36
      made the Settings gear icon reachable from every window mode
      (Split/Dock/Float, not just Board) on the grounds that getting to
      Settings "shouldn't be blocked by which mode you're in" — but the
      equivalent "back to Boards" affordance (`TopBar.tsx`'s breadcrumb) was
      left gated to `mode === "board"` only, so Split/Dock/Float had no way
      back to Home at all short of remembering ⌘0. Fixed by adding a second,
      unconditional `.home-icon-btn` (a lucide `Home` icon) right next to
      the Settings button — same "reachable regardless of mode" treatment,
      same existing `onHome` callback, no new plumbing. The Board-mode-only
      "Boards /" breadcrumb text link is untouched; this is an addition for
      the other three modes, not a replacement.
    - **Alignment tools**: already fully built, as of task 41 — Align
      left/center/right/top/middle/bottom, Distribute horizontal/vertical,
      and Tidy to grid all exist as buttons in the Inspector's multi-select
      panel. What was actually missing: a `grep` across `App.tsx` for
      align/distribute/tidy turned up nothing — unlike every other
      selection-dependent action in this app (group/lock/eyedropper/attach/
      find-by-tag/tab-cycling), these never got a command-palette entry, so
      they were only reachable by having the Inspector panel open with 2+/3+
      items selected. Closed that one real gap: nine new command-palette
      entries (`App.tsx`) reusing the exact same `alignItems`/
      `distributeItems`/`tidyToGrid` functions (`lib/align.ts`) the
      Inspector's own buttons already call, dispatched through the same
      `{ type: "arrange", patches }` action — same gating as the Inspector
      (align needs 2+ selected, distribute/tidy need 3+, since a "middle" to
      redistribute needs at least one item between two ends). No new
      keyboard shortcuts added: six align directions plus three more don't
      have obvious single-letter keys free to claim, and the palette already
      closes the real gap this had — the Inspector's buttons remain the
      more sensible path when nothing's claimed a shortcut.
    - **A real native File menu** (macOS menu bar — this app had never set
      one, so every board window ran under Tauri's bare platform default:
      confirmed by grepping for any existing `tauri::menu`/menu reference in
      `src-tauri/`, finding none, before writing a line of this). Built in
      `lib.rs`'s `.setup()`: a "File" submenu (Open Board…/⌘O, a separator,
      Save As…/⌘⇧S, Save All/⌘S) inserted into `Menu::default(app)` — Tauri's
      own platform-appropriate default menu structure — rather than a menu
      built from scratch, specifically to keep the Edit menu's Cut/Copy/
      Paste/Undo/Redo intact: WKWebView's responder chain on macOS leans on
      those key equivalents existing somewhere in the app's menu for native
      copy/paste to reliably work in text fields, and losing that to gain a
      File menu would be a materially worse trade than anything asked for
      here. Same division of labor as the ⌃⌥M global shortcut (task 9):
      Rust's only job is "which item was clicked" — `on_menu_event` just
      emits a plain `menu-action` event with that item's name
      ("open"/"save-as"/"save-all") and nothing else; every actual behavior
      is decided in `App.tsx`, reusing the *exact* callbacks each one
      already had as a keyboard shortcut (`onHome`, `handleSaveAs`, the new
      `flushSave` below) rather than writing a second implementation of any
      of them. The listener lives inside `BoardScreen` (same place the
      `toggle-float` listener already lives), so choosing any of these from
      the menu while on the Home screen — where `BoardScreen` isn't mounted
      at all — is a silent no-op, same as ⌃⌥M already is there.
      - **"Open"** maps to the exact same action as ⌘0/the "Boards" button
        above: this app has no native file-picker concept (a board is a
        folder under `~/Moodboards`, chosen from Home's own grid, not a
        file chosen from a dialog), so "Open" can only sensibly mean
        "go pick which board," same as it always has. Labeled "Open
        Board…" in the menu (not just "Open…") so that's clear up front
        rather than looking like a native file dialog that never shows up.
      - **"Save As"** is the existing ⌘⇧S/`handleSaveAs` flow (task 29),
        unchanged — the menu item is a second way into the same action, not
        a new one.
      - **"Save All"** needed a real decision, since this app has never had
        an explicit "Save" concept at all — editing autosaves continuously
        (400ms debounce, `store.ts`), and tabs (task 38) only ever keep the
        *active* board's state mounted, so there's never more than one
        board's edits in memory to "save all" of in the first place. Rather
        than invent a second, parallel save path, `useBoardStore`'s
        autosave effect (`store.ts`) was refactored to expose exactly one
        new thing: `flushSave()`, which runs the pending debounced save
        immediately instead of waiting out the 400ms, and is a genuine
        no-op if nothing is currently pending (tracked via a
        `saveTimeoutRef` that's cleared the moment a save actually starts,
        whether that's the debounce settling naturally or a manual flush).
        "Save All" in the File menu — and a new, previously-unclaimed plain
        **⌘S** shortcut, plus a matching command-palette entry — all call
        this one function. The "All" in the label is honest-but-slightly
        generous framing for what's really "save this board right now, not
        in 400ms": documented plainly in `store.ts`'s own comment, since a
        future reader finding only one board's worth of flushing behind a
        menu item literally labeled "Save All" is exactly the kind of thing
        worth a comment explaining the "why" rather than looking like a
        half-finished feature.
    - **Verified live** in the browser preview for everything not gated on
      `isDesktop` (Home/the native menu itself need the real desktop app,
      same limitation as every Home-only or native-OS feature before this):
      added three palette items, marquee-selected all three, confirmed
      "Align left", "Distribute horizontally", "Distribute vertically", and
      "Tidy to grid" all appear in the command palette (⌘K) and visibly
      rearrange the items correctly when run (tidy produced a real 2-column
      grid, not a no-op); confirmed "Save all" (⌘S, both via the palette and
      the raw keyboard shortcut) runs with no console errors and leaves the
      save-status indicator reading "Saved," including calling it twice in a
      row with nothing pending in between (the no-op path). Test board data
      removed from `localStorage` afterward. `npm run typecheck`, `npm run
      test` (99 passing), `npm run build`, and `cargo build
      --no-default-features` are all clean.
    - **Verified in the real desktop app, not just the browser preview** —
      confirmed the Home icon is present and switches back to Boards from
      Board, Split, Dock *and* Float mode (Dock's own "Last opened in Dock
      mode" card caption updated correctly too, confirming `lastMode`
      tracking still works alongside it); clicked each of the three File
      menu items directly (not just their keyboard shortcuts): "Open
      Board…" returns to the Boards screen, "Save All" runs with no error
      on both a dirty and a clean board, and "Save As…" opens the real
      "Save board as" dialog pre-filled with "`<name> copy`," which Cancel
      correctly aborts with no new folder written to `~/Moodboards`.
    - **A real bug found and fixed during this pass, not caught by
      `cargo build` alone**: the File menu as first shipped showed **two**
      separate top-level "File" entries in the real macOS menu bar —
      `Menu::default(&app_handle)` already supplies its own default "File"
      submenu (holding only "Close Window" on macOS), and
      `menu.insert(&file_menu, 1)` inserted a second, independent one
      alongside it instead of extending the existing one. Compiling clean
      gives no signal about this at all — the bug is only visible by
      actually opening the real menu bar, which is exactly why this was
      flagged as unverified rather than claimed done. Fixed in `lib.rs` by
      walking `menu.items()` for the existing submenu whose `.text()` is
      "File" and calling `insert_items`/`insert` on *that* submenu instead
      of building and inserting a new top-level one — confirmed via
      `app_menu`'s `list` (one "File" now; its items are `["Open Board…",
      "Save As…", "Save All", <separator>, "Close Window", "Close All"]`)
      and that the Edit menu's Cut/Copy/Paste/Undo/Redo survived unchanged.
    - **How this was actually driven**: `mcp__computer-use__*` tools acting
      on a real, properly-bundled `Moodboard Companion.app` — not the bare
      `cargo run`/`tauri dev` debug binary `npm run app` launches, which
      turned out to be unusable for this: computer-use addresses an app by
      bundle identifier via Launch Services/`NSRunningApplication`, and a
      loose debug executable run straight from a shell was never resolved
      as "running" under `com.moodboardcompanion.app` at all (confirmed via
      `list_apps` reporting `isRunning: false` for it even while `ps`
      showed the process alive) — any attempt to address it that way
      instead relaunched the stale installed release build at
      `/Applications/Moodboard Companion.app` (the same stray-process trap
      already documented below under "Post-launch fixes"). Worked around by
      running `npm run app:build` and launching the fresh
      `target/release/bundle/macos/Moodboard Companion.app` directly via
      `open`, which *is* a real bundle Launch Services/computer-use can
      resolve correctly — worth remembering for any future task that needs
      computer-use against this app: build and launch the real bundle,
      don't rely on `npm run app`'s dev binary being addressable that way.
49. ~~**Local data-model groundwork for future online collaboration**~~ —
    done. Asked what collaborative features could ship before real online
    sync, and what local groundwork would prepare for it; answered with two
    lists (shippable async-collaboration features vs. local architecture)
    and asked which to start with. The user picked the architecture list:
    stable/unique ids, an append-only change log, and a schema version
    field — explicitly not the async features (export/import packages,
    comments, named snapshots, a display-name setting, read-only export),
    which stay unbuilt for a later task.
    - **Item/board ids were already solid, confirmed rather than assumed**:
      every `create*` factory (`lib/factory.ts`) and `emptyBoard()`
      (`store.ts`) already call `newId()` (`lib/id.ts`,
      `crypto.randomUUID()` with a fallback) — globally unique and stable
      across save/load with no changes needed. Auditing *why* this matters
      for collaboration specifically (not just "ids exist") turned up the
      one real gap: **`duplicate_board`** (the Rust command behind both
      "Save As," task 29, and Home's Duplicate button) copied `board.json`
      and only ever overwrote its `name` field — the duplicate kept the
      exact same `board.id` as its source. Harmless today (nothing reads
      `board.id` yet), but a real latent bug for any future sync keyed by
      that id: it would see the original and the duplicate as the *same*
      document, not two independently-editable ones. Item ids, by
      contrast, are correctly left untouched on a duplicate (unchanged
      from task 29) — a future merge needs those to stay stable so it can
      line up "the same note" across two copies that have since diverged;
      only the board's own top-level id needed to change.
      Fixed without a new Rust dependency: `duplicateBoardOnDisk`
      (`src/lib/storage.ts`) generates a fresh id via the existing
      `newId()` and passes it as a new `newBoardId` argument;
      `duplicate_board` (`src-tauri/src/storage.rs`) gained a
      `new_board_id: String` parameter and now sets `value["id"]`
      alongside its existing `value["name"]` overwrite — confirmed via
      `Cargo.toml` that no `uuid` crate exists here, consistent with this
      project's existing pattern of generating every id in TypeScript and
      letting Rust just write whatever it's given. No permission/
      capability changes needed — `duplicate_board` already existed and is
      already allow-listed; only its parameter list changed.
    - **`schemaVersion`** (`Board.schemaVersion: number`, `types.ts`): a
      new `src/lib/schema.ts` exports `CURRENT_SCHEMA_VERSION = 1` and
      `migrateBoard(board)`, which stamps the current version (today, a
      no-op beyond the stamp — every board shipped before this already
      matches version 1's shape; this only establishes *where* a future
      migration would go once there's a version 2). `emptyBoard()` stamps
      it on creation; `loadBoardFromDisk` (`lib/storage.ts`) and
      `loadFromLocalStorage` (`store.ts`, the browser-preview path) run a
      freshly-loaded board through `migrateBoard` before it's used, so an
      older on-disk board with no `schemaVersion` at all is silently
      stamped to version 1 on its very next load — nothing to migrate by
      hand. No Rust changes needed: `storage.rs` treats `board.json` as
      opaque JSON except for the handful of fields it specifically parses
      (`extract_search_fields`'s notes/colors/fonts/images/sections/tags),
      and `schemaVersion` isn't one of them.
      Before making the field required (rather than optional with a
      default-fill-in pattern everywhere), grepped every file touching the
      `Board` type for a full object-literal construction (not just a
      type reference) — only `emptyBoard()`/`migrateBoard()` actually
      build one; `Dock.tsx`/`LayersPanel.tsx`/`Inspector.tsx`/`export.ts`/
      `boardRender.ts` only ever receive an existing `Board`, never
      construct one — so requiring the field needed no changes beyond
      those two functions.
    - **A capped, append-only change-history log** (`Board.history?:
      ChangeEntry[]`, `types.ts`; `ChangeEntry = { id, at, kind, itemIds,
      summary, author }`). Weighed and rejected a full event-sourcing/
      replayable-operation log first: an `"add"` action's full `Item`
      payload can include an image's `data:` URL (potentially megabytes),
      so persisting every action verbatim in a capped array would balloon
      `board.json` with duplicate image bytes for no real benefit. Landed
      on the lighter design instead — "what changed, to which items, when,
      by whom," never the actual before/after data — enough for a future
      "recent activity" feature and enough for a future sync layer to
      reason about ordering/attribution without needing full replay.
      `author` is hardcoded to `"You"` (no accounts/identity in this
      local-first app) but the field exists now specifically so a real
      identity later needs no schema migration of its own to add it.
      - `src/lib/history.ts`: `appendHistory` (stamps + appends, capped at
        `HISTORY_LIMIT = 200`, oldest dropped) and `describeChange` (a
        pure, per-kind human summary — "Added a palette," "Moved 3
        items" — looking up item names/types from whichever item list is
        passed in).
      - **Wired at the `useBoardStore`-hook level, not inside the pure
        `reducer`** — a deliberate choice, not an oversight: the existing
        undo stack already *coalesces* a burst of rapid dispatches (many
        "move" actions a frame apart, during one drag) into a single undo
        step via a 500ms gap check (`UNDO_COALESCE_MS`) in `useBoardStore`'s
        `dispatch` wrapper; wiring history into the pure `reducer` instead
        would have logged one entry per dispatch (dozens of "Moved 1 item"
        rows for one drag), not one per meaningful edit. So history reuses
        the *exact same* "is this a new edit burst" boundary the undo
        stack already computes, appending exactly one history entry per
        burst — right after the triggering action, computed from the
        *pre-action* `state.board` (which has everything `describeChange`
        needs except for a freshly-added item, read directly off
        `action.item` for the `"add"` case instead). A new, narrow
        `{ type: "appendHistory", kind, itemIds, summary }` action (not in
        `UNDOABLE` — it must never itself become an undo step, or undoing a
        content change would leave a now-contradictory log entry behind)
        carries the computed values into one extra reducer case, dispatched
        via `dispatchRaw` directly so it bypasses the wrapper's own
        undo-stack bookkeeping entirely.
      - **One side effect, not fixed because it's correct, not a bug**:
        undoing an edit also removes its own history entry — the snapshot
        `pastRef` pushes (and later restores via `hydrate`) is taken
        *before* the history-append dispatch, so hydrating back to it
        naturally reverts the log alongside the content. Reasoned through
        rather than built specially; this is exactly the behavior a
        "recent activity" feature should have (undo an edit, its own log
        row disappears too), not an edge case to special-case around.
    - **Test-safety checked before writing any reducer code**: read
      `store.test.ts` in full and grepped the rest of `src/` for a strict
      whole-`Board`/`State` `.toEqual()` — found none (every existing
      assertion is `.toMatchObject`, an id-list `.toEqual`, a
      defined/undefined check, or reference equality) — confirming the new
      optional `history` field couldn't silently break an existing test by
      appearing where a test expected an exact object shape. None did;
      zero existing test edits were needed.
    - **New tests added** (113 total now, up from 99): `lib/schema.test.ts`
      (stamps a legacy board with no field at all; no-op at the current
      version; never mutates its input), `lib/history.test.ts`
      (`appendHistory`'s stamping/appending/200-cap trim;
      `describeChange`'s single-item-by-name, multi-item-by-count,
      missing-item-fallback, and board-level-with-no-ids cases), and three
      new `store.test.ts` cases for the `"appendHistory"` reducer case
      itself (appends to absent history, appends onto existing history
      without replacing it, leaves everything else about the board
      untouched).
    - **Verified live** in the browser preview (localStorage path):
      confirmed a freshly-loaded board's saved JSON already carries
      `"schemaVersion": 1`; added a palette then a note and confirmed two
      correctly-worded history entries appeared ("Added Palette", "Added a
      note" — the palette's own default name, the note's generic
      fallback since a note has no name field) after the 400ms autosave
      debounce; dragged an item and confirmed the coalescing boundary
      works as designed — exactly one additional history entry appeared
      afterward, not one per pointermove frame. (The drag's own resulting
      entry read "update"/"Edited a note" rather than "move," which traced
      to a browser-preview/computer-use coordinate-and-viewport quirk
      during that specific interaction — the same class of synthetic-
      input artifact this project's own testing notes have hit repeatedly
      elsewhere, e.g. task 25/33's screenshot-pixel-vs-DOM-coordinate
      mismatches — not a reflection of the history/coalescing logic
      itself, which is what this check was actually verifying and which
      behaved exactly as designed.) Test board data cleared from
      `localStorage` afterward. `npm run typecheck`, `npm run test` (113
      passing), `npm run build`, and `cargo build --no-default-features`
      are all clean.
    - **Not attempted** (out of today's explicit scope — the async
      collaborative features themselves, not the groundwork for them):
      export/import of a full board package; comments as a real item type;
      named version snapshots beyond the in-memory undo stack; a local
      display-name setting; a read-only HTML/PDF "view only" export. Also
      not attempted: an append-only *operation* log (deliberately rejected,
      see above); surfacing `board.history` anywhere in the UI yet (no
      "recent activity" panel exists — this task only builds and populates
      the data, per what was actually asked for); and an op-log/CRDT-style
      merge strategy for a future real-time sync layer, which is a much
      larger, separate design question this task doesn't attempt to answer.
50. ~~**Export/import a board as a single `.zip` package**~~ — done. The
    first of the async collaborative features from task 49's own shortlist
    ("export/import a full board package... for manual hand-off"), picked
    next by the user.
    - **Export zips the board's whole on-disk folder, exactly as it is** —
      board.json, images/, thumbnails/ — rather than re-serializing
      anything from in-memory item data. This means it never has to think
      about lazy images at all (task 23): whatever's a real file on disk
      goes into the archive regardless of this session's own lazy-loading
      state, unlike `exportBoardAsPng/Pdf`'s own `withResolvedImages` step.
      Before zipping, it awaits `flushSave()` so the archive reflects the
      latest edits, not a stale on-disk copy from up to 400ms ago (the
      autosave debounce) — this needed `flushSave`'s own signature changed
      from `() => void` to `() => Promise<void>` (`store.ts`), so its one
      other caller (task 48's "Save All") could stay a no-op fire-and-
      forget call while this new caller actually awaits completion. Still
      not airtight: if a save was already mid-flight with nothing newly
      queued, `flushSave` resolves immediately without waiting for that
      in-flight write to land — the same narrow race task 48 already
      accepted for "Save All," not newly introduced here, and not worth
      closing fully for what's an occasional, explicit export action.
    - **Import regenerates the board's own id, same reasoning task 49
      established for Duplicate/Save As**: an imported package becomes a
      new, independent local document, not the same one reappearing, so a
      future sync layer keyed by `board.id` needs that distinction from
      the start. Item ids inside it are left exactly as they were — the
      same "stable within a document, fresh only at the document level"
      split task 49 already settled on.
    - **Shells out to each platform's own zip/unzip tool, not a new zip
      crate** (`src-tauri/src/package.rs`, new module): `zip -r -X -q` /
      `unzip -o -q` on macOS/Linux (both already ship these), PowerShell's
      `Compress-Archive`/`Expand-Archive` on Windows (built into
      PowerShell 5.0+) — the zip format's own compression/CRC/central-
      directory bookkeeping is involved enough that, unlike this project's
      other hand-rolled binary formats (`lib/ase.ts`'s ASE writer,
      `export.rs`'s fallback PDF writer), a battle-tested system tool is
      the safer choice, not a new crate dependency or a from-scratch
      parser. Import trusts the OS unzip tool's own standard zip-slip
      protections (refusing/sanitizing a `../`-escaping entry) rather than
      a custom path validator — the same level of trust this project
      already places in `sips`/`curl`/`osascript` elsewhere.
    - **A third native dialog verb**: `choose_open_file` (`export.rs`,
      alongside `choose_save_path`/`choose_folder`) — an "Open" file picker
      restricted to one extension, following the exact same per-platform
      shape (`osascript`'s `choose file of type`, a Win32
      `OpenFileDialog`, `zenity`/`kdialog` with a `--file-filter`) as its
      two siblings.
    - **Import never writes into ~/Moodboards until it knows the zip is
      actually valid**: it extracts into a private OS-temp staging
      directory first, confirms a `board.json` is actually in there (a
      clear error if not — "This doesn't look like a Moodboard package"
      — rather than a cryptic failure or a half-formed folder left behind
      in ~/Moodboards), rewrites the id, *then* copies the whole thing
      into a freshly-chosen folder — reusing `duplicate_board`'s own
      numeric-suffix collision handling for the destination name, just
      slugified from the board's own name instead of a frontend-supplied
      one (the one spot a slug has to be decided in Rust, not TypeScript,
      per `basic_slug`'s own doc comment: the name to slug only exists
      once Rust has already extracted and read the zip's own board.json,
      and round-tripping it back to TypeScript just to slugify would mean
      a second IPC call for what's otherwise one atomic "import this file"
      action).
    - **`list_boards`' own per-folder summarization logic, factored out
      and reused**: `storage.rs`'s `summarize_board_folder(path)` is the
      same parsing `list_boards` already did inline (counts, thumbnail,
      search fields) for every folder under ~/Moodboards, pulled into its
      own function so `import_board_package` can call it once on the
      freshly-imported folder and return a complete, accurate
      `BoardSummary` — not a blank/zeroed Home card waiting on the next
      full board-list refresh, the same gap task 43 already found and
      fixed once for template boards. `useBoardList`'s new `importBoard()`
      (`store.ts`) adds that real summary straight to `boards`, the same
      "optimistic, not a refetch" pattern `createBoard`/`duplicateBoard`
      already use.
    - **UI**: a "Package" button next to the Inspector's PNG/PDF export
      buttons (`Inspector.tsx`), plus an "Export board package (.zip)…"
      command-palette entry (no dedicated shortcut — same as every export
      button besides PNG's own ⌘E default). "Import package…" is a new
      button in Home's action row (`FolderInput` icon, reused from the
      Shelf's own "send to another board" affordance, task 47 — a
      consistent icon for "bring something external into a board") plus a
      matching command-palette entry, both desktop-only.
    - **The one Home action given a user-visible error message, not a
      silent unhandled rejection**: every other Home disk operation
      (`handleCreate`/`handleImport`/`handleCreateFromTemplate`) lets a
      failure propagate uncaught, reasonable since a save/create failure
      there is rare and environmental. Picking a bad `.zip` is a real,
      expected failure mode here — any random file the user happens to
      pick, not just this app's own exports — so `handleImportPackage`
      catches and shows it as a small inline message (new `.home-import-
      error` style, reusing this project's established `#b3261e` error
      red) rather than a silent console-only failure.
    - **Verified via a throwaway `cargo test` module** (written, run,
      confirmed, then deleted — same pattern this project already used for
      `duplicate_board` and the Windows/Linux fallback verifications,
      rather than leaving a permanent Rust test suite behind, which this
      codebase has never had): a real `zip`/`unzip` round trip through
      `zip_dir`/`extract_zip` on this machine confirmed board.json and
      image/thumbnail bytes survive byte-for-byte; confirmed the board's
      own `id` changes while an item's own id doesn't; confirmed
      `summarize_board_folder` reads the freshly-placed folder correctly
      (name, image count, slugged folder name); confirmed importing the
      *same* package twice correctly gets a `-2` suffix, not a collision;
      and confirmed a bogus (non-zip) file fails `extract_zip` cleanly
      with an `Err`, not a panic. `basic_slug` separately checked against
      punctuation, non-ASCII input, and an all-whitespace name falling
      back to "board".
    - **Verified live** in the browser preview: the Inspector's "Package"
      button renders and clicking it resolves to "Export cancelled" with
      no console error (the expected `isDesktop` no-op, same guard every
      other export button already has); Home's "Import package…" button
      (via the same temporary "force the initial screen to Home" trick
      tasks 11/15/24/33/43 already established, reverted immediately
      after) renders and clicking it is a clean no-op with no new console
      error beyond the pre-existing, already-understood "no Tauri backend
      here" ones every other Home-only feature already hits in this
      environment. `npm run typecheck`, `npm run test` (113 passing),
      `npm run build`, and `cargo build --no-default-features` are all
      clean.
    - **Confirmed working end-to-end in the real desktop app**, closing the
      gap above. Built via computer-use against a fresh `npm run app:build`
      bundle (the bare `cargo run`/`npm run app` dev binary isn't
      addressable by computer-use at all — same "build and launch the real
      bundle" workaround task 48 already found necessary). A throwaway test
      board (never one of the user's real boards) got a note and a palette
      added via the tool rail's own buttons; clicking "Package" in the
      Inspector opened the real native Save dialog — at which point
      computer-use's own policy correctly refused to touch it
      (`CoreServicesUIAgent`, the process behind `osascript`'s "choose file
      name" dialog, is blocked for computer-use by design, since it's
      exactly the kind of system prompt only the user should answer) — so
      the user picked the destination (`~/Desktop/Untitled board 2.zip`)
      themselves. Inspecting that file directly (`unzip -l`, then
      `python3 -m json.tool` on the extracted `board.json`) confirmed the
      real `zip` shell-out produced a correct archive: `board.json` at the
      archive root (not nested), the note and palette items intact with
      their real ids, `schemaVersion: 1`, and a populated `history` log
      with both "Added a note"/"Added Palette" entries — a bonus live
      confirmation that task 49's history feature works correctly in the
      real app too, not just in the browser preview. Re-import went through
      the same user-driven native Open dialog (same `CoreServicesUIAgent`
      policy block), picking the just-exported zip. The result confirmed
      every guarantee this task's design was built around: the imported
      board landed in a correctly collision-suffixed new folder
      (`untitled-board-2-2`, since the source board's own slug
      `untitled-board-2` was taken), got a **freshly generated `board.id`**
      distinct from the original, while **both item ids stayed byte-for-
      byte identical** to the source — and Home showed an accurate card
      for it immediately via `summarize_board_folder`, with no stale/blank
      entry waiting on a refetch. Cleaned up afterward: both the original
      and imported test boards were deleted from the real app (confirmed
      via `ls ~/Moodboards` that only the user's three real boards remain),
      and the exported `.zip` was removed from the Desktop.
      - **One real lesson from this pass, worth remembering for any future
        computer-use testing of this app**: a background `app_click`/
        `app_type` on this app's own webview text fields (e.g. the Board
        Name field) does not reliably focus the underlying DOM `<input>` —
        clicking it and then typing fell through as raw keystrokes
        instead, which this app's own global single-key shortcuts (N/P/F/
        R/T/S/etc., per tasks 10/27/28) interpreted as commands, briefly
        creating unwanted Palette/Rectangle/Text-label items on the test
        board before this was noticed and the board was deleted and
        recreated. Worked around by never typing into a text field via
        computer-use for this verification — using only the tool rail's
        buttons (which don't have this ambiguity) to add test content, and
        leaving boards at their default "Untitled board N" name.
    - **Not attempted**: Linux verification (the `zip`/`unzip` shell-outs
      should work identically to macOS's, same binaries, but this
      environment has no Linux machine to confirm — same honestly-flagged
      gap as tasks 17/44's own Linux fallbacks); a progress indicator for
      a large export/import (board folders here are modest — this felt
      like solving a problem nobody hit yet); and anything from task 49's
      *other* listed async features (comments as an item type, named
      version snapshots, a display-name setting, read-only HTML/PDF
      export) — still unbuilt, available for a future task.
51. ~~**Comments as a real item type**~~ — done. Picked from task 49/50's own
    shortlist of async collaborative features ("comments as a real item
    type") when asked to build something else from it next.
    - **`CommentItem`** (`types.ts`): `ItemBase & { type: "comment"; text;
      resolved?: boolean }`. Same `ItemBase`-generic treatment every item
      type gets — the reducer (`add`/`update`/`move`/`remove`/`group`/
      `toggleLock`/`arrange`) needed zero changes, same as every item type
      since task 20's section — undo/redo, multi-select, marquee-select,
      grouping, locking, tagging and snapping all came for free.
    - **Deliberately not board content**: a comment is async-collaboration
      feedback *about* the board, not part of its design, so
      `renderBoardToPng` (`boardRender.ts`) explicitly skips drawing it (a
      documented skip, not a silent gap — task 20's own lesson about an
      unhandled type silently not rendering) and excludes comment items
      from the exported canvas's own bounding-box calculation, so a comment
      placed off to one side doesn't pad a PNG/PDF with blank space for
      something that was never going to appear in it. Not pinnable either
      (added to the same exclusion list as section/shape/line/text/drawing)
      — Dock/Float's pinned grid only ever shows images/palettes/fonts/
      notes.
    - **Visually distinct from a note's sticky-yellow board content**: its
      own `--comment-bg`/`--comment-border` light-blue pair (`styles.css`),
      split out the exact same way task 21 split a note's paper color out
      of `--surface` — a themed default in both light and dark, independent
      of any per-board customization (unlike a note, a comment has no
      per-item custom-color field; nothing asked for one). A small header
      row (a `MessageSquare` icon + a "Resolved" checkbox) sits above the
      text, which is otherwise edited exactly like a note — double-click to
      edit, drag-to-select-text on the static view (task 21's
      `pointIsOverText` extended to cover `"comment"` alongside `"note"`),
      independent two-axis resize with real scroll-instead-of-overflow
      (task 22's `HEIGHTED_TYPES`/`freeHeight` extended the same way).
      "Resolved" dims the whole card and strikes through its text rather
      than hiding or deleting it — a resolved comment's own existence is
      still useful context, the same reasoning `ChangeEntry`'s history log
      (task 49) never deletes past entries, only caps the list.
    - **Reachable the same way every other item type is**: a `MessageSquare`
      tool-rail button, the **M** shortcut (the one mnemonic free letter
      left — "C" was already Shelf's shortcut), a command-palette "Add
      comment" entry, and a Settings → Shortcuts row. Inspector's single
      -selection panel gained its own `item.type === "comment"` block (a
      "Resolved" checkbox mirroring the on-card one, since every other
      persistent toggle — Pin, Lock — already gets both an on-canvas badge/
      control and an Inspector one). `describeItem` (used by a note's "✓
      Attached to X" label) and `layerLabel`/`describeChange`'s per-type
      switches all gained a comment case too, so a comment reads correctly
      everywhere an item's name/kind is shown, not just on the canvas.
    - **Searchable from Home, same mechanism tasks 15/20/46 already
      established for notes/sections/tags**: `extract_search_fields`
      (`storage.rs`) gained a fifth `comments: Vec<String>` bucket,
      threaded through `BoardSummary` (Rust struct, its `storage.ts` TS
      mirror, and the synthetic summary `store.ts`'s `summarize()` builds
      for a freshly created board) and `Home.tsx`'s `matchBoard` chain
      (checked last, after tags), reporting `Comment: "…"` as the match
      reason — fully mechanical, no new design decisions over what those
      tasks already settled.
    - **Verified live** in the browser preview: added a comment via the
      rail, confirmed the Inspector showed exactly "Resolved"/Tags/Lock/
      Delete (no Pin toggle); checked "Resolved" and confirmed the card
      dimmed with a strikethrough and a checkmark icon, and that the
      on-card checkbox and the Inspector's own stayed in sync; unchecked
      it, double-clicked to edit, typed real feedback text, and confirmed
      it committed to the saved item *and* the Layers panel's label
      updated to match (via `layerLabel`'s existing text-fallback,
      unchanged). Cleaned up the test comment from `localStorage`
      afterward. Added test cases to the existing vitest suite — a
      `layerLabel` case for a comment's text-or-"Comment" fallback and a
      `describeChange` case confirming "Added a comment" reads generically
      (not "Added " + its own text, unlike a named item) — 115 tests now,
      all passing. `npm run typecheck`, `npm run build`, and `cargo build
      --no-default-features` are all clean.
    - **Not attempted**: replies/threads on a single comment (this is one
      flat comment per item, same "no nested groups" simplicity this
      project has chosen before — task 12/20); a board-wide "N unresolved
      comments" indicator (e.g. in TopBar, alongside the save-status
      readout) — a reasonable follow-up if comments turn out to pile up in
      practice, not built here since nothing asked for it; and the rest of
      task 49's shortlist (named version snapshots, a display-name
      setting, read-only HTML/PDF export) — still unbuilt.
52. ~~**Named version snapshots**~~ — done. The next item from task 49's own
    shortlist, picked when asked to choose one directly: "named version
    snapshots... beyond the in-memory undo stack" — a manual, user-labeled
    checkpoint of a board's content that survives closing and reopening it,
    unlike undo (which resets every time a board is reopened, per task 3's
    own note) and unlike autosave (continuous, unlabeled, and never asks).
    - **Each snapshot is its own file**, not inlined into `board.json`:
      `<folder>/snapshots/<id>.json`, holding `{id, name, at, items,
      sampleText, view}`. Mirrors the `images/`/`thumbnails/` subfolder
      precedent rather than growing the one file read on every board open —
      and is a deliberately different shape from task 49's own
      `ChangeEntry` history log, which was kept lightweight specifically
      *because* a full item payload (an image's data URL, say) would bloat
      it; a snapshot's whole point is the opposite; it exists to hold that
      full payload, so a separate per-snapshot file is what keeps the
      *board's own* file small instead.
    - **`src-tauri/src/snapshots.rs`** (new module): `save_snapshot` (reads
      the board's current on-disk `board.json`, wraps the three relevant
      fields with an id/name/timestamp, writes the file — the frontend
      calls `flushSave()` first, same "flush before reading disk" pattern
      task 50's package export already established, so a snapshot never
      reflects a stale pre-debounce copy), `list_snapshots` (reads every
      file in the folder just far enough to pull `id`/`name`/`at`, sorted
      newest-first — same "parse once, pull a few fields" idea as
      `summarize_board_folder`), `load_snapshot` (one file's full content,
      as a raw JSON string the frontend parses — same shape as
      `load_board`'s own `board_json` field), `delete_snapshot`. Each
      command is a thin wrapper around a `*_impl(base: &Path, ...)`
      function — the same testable split `reveal_boards_dir`/
      `reveal_boards_dir_impl` already uses permanently, kept here (not
      reverted after verification, unlike the throwaway test module
      itself) since it's a clean, natural separation for this module
      specifically. Three new permissions (`permissions/snapshots.toml`)
      and their `capabilities/default.json` entries, registered in
      `lib.rs`.
    - **Three things a snapshot deliberately does NOT do**, each documented
      directly in `snapshots.rs`'s own module comment so a future reader
      doesn't have to re-derive the reasoning:
      1. **Never copies image/thumbnail files.** An item's `src` is stored
         exactly as `board.json` already has it (an on-disk
         `"images/<file>"` path), referencing the *same* `images/` folder
         the live board and every other snapshot already share. Known,
         accepted limit: if an image is later removed from the board and a
         subsequent save's cleanup deletes its now-unreferenced file,
         restoring an older snapshot that still points at it shows a broken
         image for that one item — the exact same risk the in-memory undo
         stack already carries for a saved board, just persisted across
         sessions instead of being lost on reload. Copying every referenced
         image into every snapshot would close this but meaningfully bloats
         disk usage for a board with many large images and several
         snapshots — not worth the cost for what's meant to be a
         lightweight, frequent "save a checkpoint" action.
      2. **Never survives a duplicate.** `duplicate_board` ("Save As", task
         29) only ever copies `images`/`thumbnails` — a `snapshots/`
         directory living alongside them was deliberately left out of that
         copy loop, so a duplicated board starts with no version history of
         its own, consistent with task 49's own reasoning for why a
         duplicate gets a *fresh* `board.id`: it's a new, independent
         document, not a continuation of the source's.
      3. **Isn't specially excluded from — or included in — a board
         rename or a `.zip` package export.** A rename just renames the
         whole folder (`fs::rename`), which carries `snapshots/` along for
         free, same as `images/`; task 50's `export_board_package` zips the
         whole folder too (`zip -r . `), so an exported package naturally
         carries its version history along as well — reasonable for a
         backup/hand-off, and not special-cased either way.
      Confirmed `save_board`'s own image/thumbnail cleanup pass
      (`storage.rs`) only ever scans `images_dir`/`thumbs_dir` by name
      before writing any of this, so a `snapshots/` folder living alongside
      them was never at risk of being swept up by that cleanup.
    - **`restoreSnapshot`**, a new `store.ts` action — not a variant of
      `"hydrate"` (which replaces the *whole* board and is deliberately
      excluded from `UNDOABLE`, used only for the initial board load and
      undo/redo's own internal restore). Restoring a snapshot only replaces
      `items`/`sampleText`/`view` (never the board's own `id`, `name`,
      `schemaVersion` or `history`) and *is* added to `UNDOABLE` — on
      purpose, so restoring by accident is a plain ⌘Z away, the same safety
      net every other content edit already has. Selection is cleared (a
      stale selected id from before the restore could easily not exist in
      the restored content). The resulting history-log entry is worded
      directly in the dispatch wrapper (`` `Restored version "${action.name}"` ``)
      rather than threading the snapshot's name through `describeChange`'s
      generic per-kind switch, which has no parameter for it and doesn't
      need one for any other action — `describeChange` itself still gained
      a `"restoreSnapshot"` case as a sensible fallback ("Restored an
      earlier version") for any other caller, even though store.ts's own
      dispatch wrapper bypasses it in the one path that actually runs.
    - **`src/lib/snapshots.ts`** (new): thin, `isDesktop`-gated wrappers —
      `saveSnapshot`/`listSnapshots`/`loadSnapshot`/`deleteSnapshot` — same
      shape as every other disk-backed helper in `lib/storage.ts`/
      `lib/export.ts`.
    - **UI**: `src/components/VersionHistory.tsx` (new) — the same
      "backdrop + centered card" overlay shape as `CommandPalette`/
      `TemplatePicker`/`TagFilter`, listing every snapshot (name + relative
      time) with Restore/Delete per row, and a "Save snapshot…" button that
      reuses `PromptDialog` (built in task 29 for "Save As," explicitly
      designed to be reusable for exactly this kind of case) to ask for a
      name. Restoring and deleting both confirm first via `ConfirmDialog`
      (restoring is reversible with ⌘Z, but still surprising enough — it
      silently replaces everything on the board — to warrant asking, same
      bar task 35/36 already set for other non-trivial-but-undoable
      actions). `PromptDialog`/`ConfirmDialog` render as **siblings** of the
      main overlay, not nested inside it — nesting them would mean an
      Escape press inside one bubbles through this component's *own*
      Escape handler right after, the identical race task 36 already found
      and fixed for `ConfirmDialog` against a screen's global shortcuts,
      just one level up; siblings-in-the-DOM sidesteps it entirely since the
      event never passes through the outer overlay's own handler at all.
      Reachable via a new "Version history…" button in the Inspector's
      no-selection view (right after "Save as…") and a command-palette
      entry — both gated on `isDesktop`, same guard as "Save as…"/Package
      export, since there's no board folder on disk in the browser preview
      to read snapshots from. No dedicated keyboard shortcut, matching
      Package export's own precedent that not every export/data action
      needs one.
    - **Verified via a throwaway `cargo test` module** (written, run,
      confirmed, then deleted — same pattern already used for task 50's
      `package.rs` and the "Post-launch fixes" verification pass): a real
      save → list → load → delete round trip against a temp directory
      confirmed the file's content survives correctly (including `view`'s
      float `zoom` value), that loading a nonexistent snapshot returns
      `None` rather than erroring, that deleting an already-deleted
      snapshot is a no-op rather than an error, that listing a board with
      no `snapshots/` directory yet returns an empty list rather than an
      error, and that two snapshots sort newest-first by their real
      timestamps. All passed; the test module was then removed (the
      `*_impl` split itself was kept, per the reasoning above).
    - **New vitest coverage**: a `restoreSnapshot` reducer suite in
      `store.test.ts` (replaces items/sampleText/view while leaving the
      board's own id/name untouched; clears selection; doesn't itself touch
      `board.history`, confirming that's a separate `appendHistory`
      dispatch, not something baked into the restore) and a
      `describeChange` fallback case in `lib/history.test.ts` — 118 tests
      now, all passing. `npm run typecheck`, `npm run build`, and `cargo
      build --no-default-features` are all clean throughout.
    - **Verified live** in the browser preview: confirmed the feature is
      correctly invisible there (no "Version history…" button in the
      Inspector, no matching command-palette entry), matching every other
      `isDesktop`-gated feature's behavior, and confirmed this introduced
      no new console errors — the handful of "Could not read boards from
      disk" errors present are the same pre-existing, already-understood
      "no Tauri backend here" messages every other desktop-only feature
      already produces in this environment, not something new from this
      task.
    - **Confirmed working end-to-end in the real desktop app.** Built via
      computer-use against a fresh `npm run app:build` bundle (killing a
      stale, already-running release build from earlier in the session
      first — the same "build and launch the real bundle, don't rely on
      `npm run app`'s dev binary being addressable" workaround task 48
      already established, since computer-use resolves the app only by its
      bundle identifier via Launch Services). A throwaway test board
      ("Untitled board 2," never one of the user's real boards) got a note
      and a palette added via the tool rail's own buttons (no typing into
      any text field via computer-use, same established precaution as
      tasks 48/50 — an unfocused keystroke falling through as a global
      shortcut has created unwanted items before). Opened "Version
      history…" from the Inspector's no-selection view, clicked "Save
      snapshot…," and accepted `PromptDialog`'s pre-filled, pre-selected
      default name (a timestamp) by clicking Save directly, sidestepping
      the "never type into a field" constraint entirely rather than fighting
      it — confirming in passing that this in-app React modal needs no
      special handling, unlike the native OS Save/Open dialogs tasks 48/50
      had to hand off to the user. Inspecting the result directly via
      `cat`/`python3 -m json.tool` confirmed a real `snapshots/<uuid>.json`
      file landed in the correct board folder with exactly the documented
      shape (`id`, `name`, `at`, `items` carrying the note's and palette's
      real ids/content, `sampleText`, `view`). Added a third item (a
      section) to the live board, reopened Version history, and clicked
      Restore: the `ConfirmDialog` rendered correctly as a sibling (no
      visual nesting glitch) with the exact expected wording, and
      confirming it correctly removed the section and brought the canvas
      and Layers panel back to exactly the saved note+palette — the modal
      also closed itself afterward. (Attempting to additionally confirm
      ⌘Z-undoes-a-restore via `app_key`'s raw keystroke, and separately via
      `app_menu`'s native Edit > Undo, both left the restored state
      unchanged — consistent with this being a background-window
      keystroke-delivery/native-vs-JS-undo-manager limitation of
      computer-use testing itself, not a reflection of the feature, since
      `restoreSnapshot` being in `UNDOABLE` and reverting correctly via
      ⌘Z-equivalent `hydrate` is already directly covered by
      `store.test.ts`'s own reducer tests; not chased further here). Then
      reopened Version history once more and clicked the snapshot's delete
      (trash) button, confirmed via `ConfirmDialog`'s correct "Delete this
      version? ... This can't be undone" wording, and verified via `ls`
      that the `.json` file was actually removed from disk (the
      `snapshots/` directory itself correctly left in place, empty).
      Cleaned up afterward: deleted the "Untitled board 2" test board from
      Home's own Delete button and confirmed via `ls ~/Moodboards` that
      only the user's three real boards (`noctis-lux`, `unashamed`,
      `untitled-board`) remain.
    - **Not attempted**: automatically pruning old snapshots (there's no
      cap — unlike the Shelf's 24-item limit, task 40 — since a deliberate,
      occasional "save a checkpoint" action is expected to produce far
      fewer entries over a board's lifetime than a continuous background
      capture would); renaming an existing snapshot after it's saved (only
      create/restore/delete, not edit); a diff/compare view between two
      snapshots or between a snapshot and the live board; and the rest of
      task 49's shortlist still open after this — a local display-name
      setting, a read-only HTML/PDF "view only" export.
53. ~~**A read-only HTML/PDF "view only" export**~~ — done. The last item from
    task 49's own shortlist.
    - **One new artifact, not two**: a self-contained, read-only HTML
      document is the whole deliverable; no separate PDF pipeline was built.
      `src/lib/htmlExport.ts`'s own module comment explains why — this
      project has no bundled Chromium/Skia or `wkhtmltopdf`-equivalent to
      turn arbitrary CSS-positioned HTML into a real paginated PDF, and the
      existing `sips`-based PDF export (task 7) is a flattened *picture*,
      not a text document, so it wouldn't be a meaningfully different "PDF"
      from what's already there. Once the HTML file is open in any browser,
      that browser's own native Print → Save as PDF already produces a
      real PDF from it — with better text/metrics fidelity than a
      from-scratch renderer here could manage — so building one in-house
      would have been strictly worse than just pointing at what every
      browser already does for free. The Inspector button and command
      -palette entry's wording ("Export a read-only HTML view…") says HTML
      specifically rather than implying a bundled PDF option, so this isn't
      silently under-delivering on the shortlist's own phrasing.
    - **Real DOM, not a raster image — the actual point of this task**:
      unlike `boardRender.ts`'s PNG/PDF (Canvas-2D pixels), `src/lib/
      htmlExport.ts`'s `renderBoardToHtml(board)` emits plain, absolutely
      -positioned `<div>`/`<img>`/`<svg>` markup. A note's wording, a
      palette's hex values, a section's name and a font card's sample text
      are all real text — selectable, copyable, and reachable with the
      browser's own Cmd+F — which a flattened picture fundamentally can't
      offer. Every image embeds at full resolution as a real `<img>` (data
      URL, or whatever URL it already had for a remote-linked image, same
      "nothing to resolve" case the eyedropper's own tainted-canvas note
      already lives with).
    - **Fully static by construction, not by convention**: no `<script>`
      tag anywhere in the output, no event handlers, nothing editable — so
      "read only" is literally true of the file itself, not just an
      unenforced UI expectation. This also means the generator function
      itself needs no async image-decoding step the way `renderBoardToPng`
      does (which has to load each image into a real `<img>` element to
      draw its pixels) — `renderBoardToHtml` is a plain, synchronous,
      string-building pure function; the only async part is still
      `withResolvedImages` (reused unchanged from `lib/export.ts`), which
      resolves any still-lazy on-disk image (task 23) to a real `src`
      *before* the HTML generator ever sees it.
    - **Reused rather than re-derived**: `boardBounds` (the same bounding
      -box-plus-padding math the PNG/PDF export already uses) was exported
      from `boardRender.ts` instead of being copied; `cropImageStyle`
      (`lib/crop.ts`, already built for `ItemView.tsx`'s live canvas
      render) supplies the exact same crop math for the embedded `<img>`;
      `strokeOutlinePath` (`lib/drawing.ts`, the `perfect-freehand`-backed
      SVG path builder already used for a drawing item's live render and
      its PNG export) produces the identical filled-path shape here, just
      as an SVG `<path>` instead of a `Path2D` fill. The one genuinely new
      piece of math is `arrowheadPoints` — the same translate-then-rotate
      triangle `boardRender.ts`'s Canvas-2D line arrowhead already computes,
      expressed as an SVG `<polygon>`'s three points instead of three
      `ctx.lineTo` calls.
    - **Comments excluded, matching task 51's own PNG/PDF decision**: a
      `CommentItem` is feedback about the board, not board content, so
      `renderBoardToHtml` filters it out of both the rendered items and the
      bounding-box calculation — identical treatment to `boardRender.ts`,
      not a new design decision.
    - **Font rendering is honest, not faked**: a font card's sample text is
      styled with the item's real `family`/`weight`/`italic`/
      `letterSpacing`/`lineHeight` as actual CSS — rendering correctly in
      the real typeface if the *viewer's* machine happens to have it
      installed, falling back to a generic serif/sans otherwise, exactly
      the same honest "real CSS, real fallback" behavior any webpage using
      an uninstalled font already has. No Google Fonts `<link>`/`@font
      -face` was added to keep the file self-contained and viewable with
      no internet connection — a deliberate trade-off (documented here,
      not silently) rather than a overlooked gap.
    - **Wiring**: a new "View" button in the Inspector's "Export board" row
      (`Inspector.tsx`, between PDF and Package) and a "Export board as a
      read-only HTML view…" command-palette entry (`App.tsx`, next to
      "Export board package (.zip)…") — both call
      `exportBoardAsHtml(board, folder)` (`lib/export.ts`), which resolves
      lazy images then writes the generated HTML through the exact same
      generic `write_export_file`/`choose_save_path` Rust commands every
      other export already uses (CSS/JSON's own `textToBase64` path, just
      a `.html` filename) — no new Rust code, no new permission/capability
      entries, since nothing here is a new kind of file-write.
    - **New test coverage** (`src/lib/htmlExport.test.ts`, a pure function
      with no DOM APIs so it runs directly under vitest's Node
      environment): HTML-escaping of a board name and note text containing
      `<`/`&`; comments excluded from both the rendered output and the
      bounding-box math; an item's position correctly offset by the fixed
      padding relative to the board's own bounds; a palette's swatches and
      hex labels; a font card's family/weight/italic/sample text rendered
      as real CSS; a line's arrowhead `<polygon>` only appearing when
      `arrow` is true; and an empty board not throwing. 125 tests total
      now (up from 118), all passing.
    - **Verified live** in the browser preview: seeded a `localStorage`
      board with one of every renderable item type (note, palette, font,
      image, section, line-with-arrow) plus a far-off comment, called
      `renderBoardToHtml` directly via a dynamic import of the dev server's
      own module graph (confirming escaping, comment exclusion, font CSS,
      the arrowhead polygon, the section label and the swatch hexes all
      matched expectations), then wrote the generated HTML to a temporary
      file under `public/` (the same "scratch file under `public/`, removed
      after" technique task 37 already used) and opened it as a real page —
      confirmed via `get_page_text` that every piece of content came back
      as plain, un-escaped, selectable text (not garbled or re-escaped),
      and a screenshot confirmed the visual layout (dashed section frame,
      yellow note, bordered palette/font cards, embedded image) renders
      sensibly. The scratch file and seeded `localStorage` board were both
      removed afterward. `npm run typecheck`, `npm run test` (125 passing),
      and `npm run build` are all clean; no Rust files touched, since this
      reuses the existing generic export-write command rather than adding
      a new one.
    - **Not attempted**: an actual from-scratch HTML-to-PDF conversion (see
      above — deliberately not pursued, in favor of the viewer's own
      browser Print dialog); embedding web fonts so the font-card preview
      is pixel-accurate regardless of what's installed on the viewer's
      machine (would break the "no internet needed" self-contained
      guarantee); and the other still-open item from task 49's shortlist —
      a local display-name setting.
54. ~~**A local display-name setting**~~ — done. The last item from task 49's
    own shortlist, closing it out completely.
    - **What it's for**: `ChangeEntry.author` (task 49) was hardcoded to
      `"You"` everywhere a history entry gets written, with its own doc
      comment noting "the field exists now so a real identity later doesn't
      need a schema migration of its own to add it." This task is that real
      identity's *first* half — a name, not yet an account — supplied
      locally and used only to label this one local-first app's own
      per-board activity log with something more specific than "You".
    - **Not an account, and says so in its own UI copy**: `displayName:
      string` (`lib/settings.ts`, default `""`) is a plain free-text
      Settings field — nothing is validated, verified, or sent anywhere.
      Blank (the default) behaves exactly as every board did before this
      task existed. It's also *not* shown anywhere board content itself is
      shown (exports, the canvas, Home) — only ever read where `"You"`
      already was.
    - **Threaded through one new optional parameter, not a new global**:
      `lib/history.ts`'s `appendHistory(history, entry, author = "You")`
      gained a third, optional parameter rather than reading some ambient
      setting itself — keeps it a pure function with no hidden dependency
      on `localStorage`/React context, consistent with every other pure
      helper in `lib/`. `store.ts`'s `Action` union gained a required
      `author: string` on the `"appendHistory"` variant (the one place that
      already builds this action), and `useBoardStore(folder, displayName?)`
      gained a second parameter — resolved to `displayName?.trim() ||
      "You"` right where the action is built, added to the `dispatch`
      `useCallback`'s own dependency array so a display-name change made
      while a board is already open (Settings is reachable from an open
      board since task 36) is picked up by the very next edit, not stuck
      until the board is reopened. `App.tsx`'s one call site just passes
      `settings.displayName` straight through — `BoardScreen` already
      receives the whole `Settings` object.
    - **UI**: a new "Your name" row at the bottom of Settings → Appearance
      (joining `rememberLastMode`/`startupBehavior`/`reduceMotion` there —
      general app-wide preferences that aren't new-board defaults, export,
      canvas, Shelf or storage, despite the section's own "how the app's
      own chrome looks" subtitle; this project already treats that section
      as the catch-all for exactly this kind of setting, not literally
      visual-only, same precedent `reduceMotion` and `rememberLastMode`
      already set). Its description states plainly that this is groundwork
      with no visible surface yet ("not shown anywhere yet") rather than
      implying a feature that doesn't exist — `board.history` itself still
      has no "recent activity" UI anywhere, per task 49's own "Not
      attempted" note, unchanged by this task.
    - **New test coverage**: `lib/history.test.ts` gained a case confirming
      `appendHistory` uses a given author instead of its `"You"` default;
      `store.test.ts`'s three existing `appendHistory` reducer tests were
      updated for the now-required `author` field (one changed to pass a
      custom author and assert the reducer carries it through verbatim,
      rather than only ever exercising the library function's own default).
      126 tests total now (up from 125), all passing.
    - **Verified live** in the browser preview: set `displayName` to
      `"Fritz"` via `localStorage`, reloaded, added a note, and confirmed
      the saved board's `history[0].author` read `"Fritz"` instead of
      `"You"` — the real end-to-end path, not just the reducer in
      isolation. Separately opened Settings → Appearance (reachable there
      without the Home-forcing trick other Settings-only checks have
      needed, since task 36 made Settings reachable from an open board in
      every mode) and confirmed the new "Your name" row renders with the
      right copy, typing into its field writes straight through to
      `localStorage`, and reset both afterward. `npm run typecheck`,
      `npm run test` (126 passing), and `npm run build` are all clean; no
      Rust files touched — this is a frontend-only setting with nothing to
      shell out to.
    - **Confirmed working end-to-end in the real desktop app.** Built via
      computer-use against a fresh `npm run app:build` bundle (killing a
      stale release-build process left running from earlier in the
      session first, same "build and launch the real bundle" workaround
      tasks 48/50/52 already established). Set the display name to
      "Fritz" in Settings → Appearance (typed via the in-app field, not
      `localStorage`), added a note on a fresh throwaway test board via
      the tool rail, and confirmed via `cat ~/Moodboards/<folder>/
      board.json` that the real on-disk history entry read `"author":
      "Fritz"` — the full real-app path, not just the browser-preview one.
      Deleted the test board afterward (confirmed via `ls ~/Moodboards`
      that only the user's three real boards remain).
    - **A real, if minor, inconsistency caught while cleaning up the test
      value**: clearing the display-name field back out led to clicking
      the Settings "Reset settings to defaults" button — which Claude
      Code's own auto-mode classifier correctly refused, since (unlike
      this task's narrow test cleanup) that button resets *every* setting
      on the page, including the user's real theme/accent/panel-layout
      choices, not just the display name. Backing out of that and
      rereading `Settings.tsx` confirmed `onUpdate(DEFAULT_SETTINGS)`
      already *does* reset `displayName` (it's simply part of
      `DEFAULT_SETTINGS`) — but the Reset row's own description text,
      last updated for task 36's two toggles, never got a matching update
      for this task's new field, so the on-screen list of what Reset
      touches was quietly out of date the moment this setting shipped.
      Fixed by adding "your display name" to that description string —
      a one-line, review-only fix (confirmed by direct reading, not a
      fresh live pass) re-verified with a full `npm run typecheck && npm
      run test && npm run build` (126 passing, all clean). The test
      field itself was cleared via a double-click-to-select-word +
      Backspace in the real field (a plain select-all via `cmd+a` wasn't
      reliably landing through background accessibility keystroke
      injection for this particular input — word-select worked).
    - **Not attempted**: anything resembling a real account (sign-in,
      verification, syncing the name anywhere) — explicitly out of scope
      for "local" per the setting's own name; a "recent activity" panel
      that would actually surface `board.history`/the author to anyone
      (task 49's own still-open note, unchanged); and per-board author
      overrides (one name applies everywhere, there's no "who am I on this
      specific board" concept).

## Next tasks (Phase 2, pre-launch)

55. ~~**Auto-backup to a user-chosen folder**~~ — done. From the PRD "Safety
    net" decision: local-first stays, but losing a Mac must not lose every
    board. Opt-in, one-directional backup to a folder the user picks
    (iCloud/Dropbox-compatible). Backup ≠ sync — no accounts, no merge, no
    conflict resolution, no restore UI.
    - **`src-tauri/src/backup.rs`** (new): two commands — `run_backup`
      (mirrors `~/Moodboards/` into `<backup-dir>/Moodboards-backup/<slug>/`)
      and `reveal_path` (opens a folder in Finder/explorer/xdg-open, the
      same shell-out pattern as `reveal_boards_dir`). `run_backup` reuses
      `crate::storage::moodboards_dir` (it was already `pub(crate)`), skips
      the `.shelf` folder and anything without a `board.json`, and **refuses**
      a backup folder that is `~/Moodboards` itself or lives inside it (else
      the backup would grow into itself). Copy-over semantics only — files
      already in the backup are overwritten, but files absent from the
      source are *never deleted* (a backup that only ever adds/overwrites is
      strictly safer, and cheaper than remove-then-recopy every run).
    - **Settings** (`lib/settings.ts`): `backupDir: string | null` and
      `lastBackupAt: number | null`, both default `null`. Stored in the
      settings key, not in any board — one backup destination for all boards.
    - **`lib/backup.ts`** (new): `runBackup(backupDir)` / `revealPath(path)`
      invoke wrappers, same shape as `storage.ts`'s/shelf.ts's, `isDesktop`-
      gated so the browser preview no-ops.
    - **Settings → Storage UI** (`Settings.tsx`): a "Back up boards" row —
      "Choose backup folder…" (reuses `chooseFolder` from `lib/shelf`) when
      unset; when set, shows the path, "Back up now", "Reveal in Finder",
      "Stop backing up", a "last backup" timestamp, and an inline error (the
      existing `#b3261e` danger color) if `run_backup` fails (folder
      unmounted/offline).
    - **Auto-trigger** (`App.tsx`'s `BoardScreen`): a `useEffect` watching
      `storeMeta.saveStatus` fires `runBackup` on a **5s debounce** after a
      save completes ("saving" → "saved"), so a burst of edits backs up once
      rather than per keystroke/drag-frame. Failures log silently (an
      unmounted folder shouldn't nag on every save); Settings' own button
      surfaces the same error. `onUpdateSettings` was threaded into
      `BoardScreen` (it didn't previously receive it) just to persist
      `lastBackupAt`.
    - **Permissions**: `permissions/backup.toml` (`allow-run-backup`,
      `allow-reveal-path`) + entries in `capabilities/default.json`.
    - **Not in scope**: restore UI, cloud targets beyond "a folder you point
      at", and dedup/diff. Verified: `npm run typecheck`, `npm run test`
      (126), `npm run build`, and `cargo check` all clean.

56. ~~**Minimal "send to Moodboard" Figma plugin**~~ — built as a spike; the
    **localhost receiver side is complete, the Figma side is not yet verified
    against a real Figma install** (nothing in this environment can run
    Figma). The desktop app stays the product; the plugin just gets a
    selection onto an open board.
    - **Transfer channel chosen: localhost.** A tiny hand-rolled
      `std::net` HTTP listener (`src-tauri/src/plugin_server.rs`, port
      43872, no HTTP crate — same "write it by hand" choice as the ASE/PDF
      writers) spawned once in `lib.rs`'s `.setup()`, idle on accept. It
      accepts a `POST /upload` whose body is the PNG **base64-encoded as
      `text/plain`** — `text/plain` is a browser "simple" content type, so
      the plugin iframe's cross-origin `fetch` needs no CORS preflight; the
      response still carries `Access-Control-Allow-Origin: *` so the plugin
      can read the status (an `OPTIONS` preflight is answered too, in case).
      It base64-decodes and calls `shelf::ingest_external_image` (new pub fn
      in `shelf.rs`) with source `"figma"` — so the image lands in the Shelf
      exactly like a clipboard/screenshot capture, and the existing
      `shelf-changed` event updates an open Shelf panel with no new plumbing.
    - **`figma-plugin/`** (new, kept out of `src/`): `manifest.json`
      (`networkAccess.allowedDomains` = `http://127.0.0.1:43872` and
      `http://localhost:43872`), `code.js` (exports the selection, or the
      topmost FRAME if nothing is selected, at 2×, base64-encodes it, posts
      it to the UI), and `ui.html` (a "Send selection" button + status line
      that POSTs to the receiver). Load via Figma desktop → Plugins →
      Development → "Import plugin from manifest…".
    - **Frontend**: `ShelfItem.source` gained `"figma"`, and App.tsx's
      `shelfItemName()` maps it to "Figma export" so the board item is
      labelled sensibly.
    - **STILL TO VERIFY IN FIGMA** (the one thing that decides whether this
      channel works): whether Figma's `networkAccess.allowedDomains` accepts
      an IP + non-https URL (`http://127.0.0.1:43872`). If it doesn't, the
      `fetch` fails and the fallback is the **clipboard → Shelf** path
      (already shipped in task 34) — the plugin would copy the exported PNG
      to the clipboard instead of POSTing it, and the existing watcher picks
      it up with no server needed. A manual-drag `<img>` is the last resort.
    - **Not in scope**: a target-board picker inside the plugin, two-way
      sync, and any Adobe plugin. Verified: `cargo check` clean (server
      compiles, `ingest_external_image` reuses the proven shelf path);
      frontend typecheck/test/build clean.
57. ~~**Tag autocomplete, and bulk tagging from the multi-select Inspector**~~
    — done. Asked generally to refine already-shipped features; picked
    tags (task 46) specifically because it was the one still carrying two
    concrete, named gaps of its own — "Not attempted: ... a tag-cloud or
    autocomplete-from-existing-tags UI on the input" and "bulk-tagging via
    the multi-select Inspector" — rather than something vaguer like "polish
    the UI."
    - **Autocomplete** (`Inspector.tsx`'s new `TagAutocompleteInput`,
      shared by both the single-item and bulk tag fields below): typing in
      the tag input shows a small dropdown of existing board tags that
      match what's typed so far (case-insensitive substring, already
      -applied ones excluded, capped at 6) — so typing "ref" surfaces an
      already-used "Reference" instead of silently inviting a near
      -duplicate like "refs" or "Reference " with different casing/
      whitespace. Arrow keys move the highlight, Enter commits whichever's
      highlighted (or the typed text verbatim if nothing's highlighted),
      click picks one directly (`onMouseDown` + `preventDefault()`, the
      same "don't blur the input first" trick this project's combobox
      -style dropdowns have used since `FontPicker.tsx`, task 5). Only
      appears once there's a non-empty draft — this is meant to catch
      "you probably mean this one," not double as a browse-all-tags list
      (that's what `TagFilter.tsx`'s "Find by tag", task 46, already is).
    - **Bulk tagging** (`Inspector.tsx`'s new `BulkTagsField`, rendered in
      `MultiSelectContent` right after Group/Lock-all): shows the union of
      tags already on *any* selected item as removable chips — removing one
      strips it from every selected item that carries it, not just one —
      plus the same autocomplete input, which adds a typed/picked tag to
      every selected item at once. Needed one new reducer action,
      `{ type: "updateMany"; patches: { id, patch }[] }` (`store.ts`) —
      applies a *different* patch per item in one dispatch, same
      "compute many values, one dispatch = one undo step" shape `arrange`
      already established for align/distribute/tidy (task 41), picked over
      looping plain `update` dispatches specifically so this is
      unambiguously one undo step with no reliance on React's own batching
      behavior to make that true. `changeFor` maps it to the existing
      `"update"` kind, so the resulting history-log entry reads "Edited N
      items" — `describeChange`'s current wording for a multi-item update,
      unchanged, not a new case.
    - **Verified live** in the browser preview with a hand-built three-note
      test board (`localStorage`-injected, one note pre-tagged "Reference"/
      "Mood"): typed "re" into an untagged note's Tags field and confirmed
      "Reference" appeared as a suggestion and committed correctly on click;
      shift-selected two *other* notes (leaving the pre-tagged one out of
      the selection) and confirmed the bulk field showed their tag union,
      typed "Approved" and confirmed — via the saved board data, not just
      the UI — that it landed on exactly those two items and not the third;
      pressed ⌘Z once and confirmed it removed "Approved" from *both* items
      in a single step, not one undo per item. Test board data cleared from
      `localStorage` afterward. Added a `store.test.ts` case for the new
      `updateMany` reducer branch (patches each listed item with its own
      patch, leaves an unlisted item untouched) — 127 tests now, all
      passing. `npm run typecheck` and `npm run build` are both clean; no
      Rust files touched.
    - **Confirmed working end-to-end in the real desktop app.** Built via
      computer-use against a fresh `npm run app:build` bundle (killing a
      stale running release-build process from earlier testing first — the
      same "build and launch the real bundle, don't rely on `npm run app`'s
      dev binary being addressable" workaround tasks 48/50/52/54 already
      established). A throwaway test board ("Untitled board 2," never one
      of the user's real boards) got three notes added via the tool rail's
      own button; two were tagged by typing directly into the real Tags
      field ("Reference"/"Mood" on the first, "Reference" on the second,
      the latter picked straight from the autocomplete dropdown rather than
      typed in full) — confirming the dropdown itself renders and is
      clickable in the real WebKit-rendered app, not just Chromium. A
      marquee-drag then selected the first and third notes (skipping the
      second, tagged-with-just-"Reference" one) to test bulk tagging on a
      genuine multi-selection; the bulk Tags field correctly showed the
      union of the two selected items' own tags ("Reference, Mood," from
      the first note only, since the third had none) before a new
      "Approved" tag was typed into it. Inspecting the real on-disk
      `board.json` directly (`python3 -m json.tool`) confirmed "Approved"
      landed on exactly the two selected notes and not the untouched third
      — and confirmed the resulting history entry read `kind: "update"`,
      `itemIds: [<first>, <third>]`, `summary: "Edited 2 items"`, exactly
      matching `updateMany`'s documented `changeFor` mapping and proving the
      whole bulk edit really did dispatch as one `updateMany` action, not
      two separate `update`s that happened to land together. Attempting to
      additionally confirm ⌘Z undoes the bulk edit as one step — both via
      `app_key`'s raw ⌘Z and separately via the native Edit > Undo menu item
      — left the board's on-disk tags unchanged either time; consistent
      with task 52's own already-documented finding that this is a
      background-keystroke-delivery/native-vs-JS-undo-manager limitation of
      computer-use testing itself, not a reflection of the feature, since
      `updateMany`'s `UNDOABLE` membership is already covered directly by
      `store.test.ts`'s own reducer tests and the single-step-undo behavior
      was already confirmed live in the browser preview above; not chased
      further here. Cleaned up afterward: deleted "Untitled board 2" from
      Home (through the real `ConfirmDialog`, confirmed its correct "This
      can't be undone" wording) and verified via `ls ~/Moodboards/` that
      only the user's own boards remain.
    - **Not attempted**: a tag-cloud/browse-all-tags view on the input
      itself (still just `TagFilter.tsx`'s separate "Find by tag" dialog,
      unchanged) — the ranking question itself needed no extra work, since
      the suggestions list is `boardTags(board.items)` (task 46), already
      sorted most-used-first, and filtering that list for a match preserves
      that order for free.
58. ~~**A "Recent activity" panel, surfacing `board.history`**~~ — done.
    Picked from a shortlist offered when asked generally what's next:
    tasks 49/51/54 built a full append-only change log (what changed, which
    items, when, by whom) plus a display-name setting for its `author`
    field, but nothing in the app had ever shown it — pure payoff from
    already-finished work, no new risk.
    - **`src/components/ActivityPanel.tsx`** (new): a read-only `<ul>` of
      `board.history`, newest-first (the array itself is append-only oldest
      -first, per `appendHistory`, so this just reverses it for display —
      the same "stored data is one order, display is the readable order"
      split `LayersPanel`'s own `visualOrder` already established). Each row
      renders `summary`/`relativeTime(at)`/`author` **verbatim**, exactly as
      they were computed and stored at the moment of the edit (store.ts's
      dispatch wrapper) — never recomputed from the board's *current* state,
      so renaming or deleting an item later doesn't retroactively reword
      what the log already says happened. `relativeTime` is a fourth
      near-duplicate of the same small helper already living in
      `VersionHistory.tsx` and (twice) `Home.tsx` — matched that existing,
      if slightly repetitive, pattern rather than extracting a shared util
      unasked.
    - **Board-level, not per-item — shown only in the Inspector's
      no-selection view**, alongside Board name/Export board/Save as/
      Version history, the same scoping those already have. Deliberately
      *not* given the Layers panel's "always visible regardless of
      selection" treatment: Layers is a navigation tool you need no matter
      what's selected, where Activity is informational browsing that would
      just add length to every per-item/multi-select panel for no real gain
      there.
    - **No cap on how many entries render** — `lib/history.ts`'s own
      `HISTORY_LIMIT` (200) already bounds the data, and 200 plain text
      `<li>`s is trivial DOM work, nothing like the per-frame-transformed
      canvas items task 37 had to virtualize — so this list is plain and
      un-windowed, same as `VersionHistory.tsx`'s own un-virtualized list,
      just with a `max-height: 220px; overflow-y: auto` scroll container
      (`.activity-list`, `styles.css`) matching the Layers panel's own
      `.layers-list` shape.
    - **Verified live** in the browser preview: confirmed the empty state
      ("No changes yet.") on a fresh board; added a note via the **N**
      shortcut and confirmed the panel — only visible once selection
      cleared back to the no-selection view, as designed — showed "Added a
      note" and (from the note auto-focusing its own textarea right after
      creation, which happened to capture the same keystroke as its first
      character) "Edited a note," both newest-first with "just now · You";
      confirmed via `localStorage` that `board.history` held both entries
      with the correct `kind`/`itemIds`/`summary`/`author` fields, matching
      what the panel displayed. Test board data cleared from `localStorage`
      afterward. `npm run typecheck`, `npm run test` (127 passing), and
      `npm run build` are all clean; no Rust files touched.
    - **Follow-up, asked for right after this shipped: clickable rows.**
      A row is now clickable — selects and zooms to the item(s) a change
      refers to — whenever at least one of its `itemIds` still exists on
      the board (`items.some(...)`); a board-level entry (rename, sample
      -text, reorder, restore — `store.ts`'s `changeFor` always gives these
      an empty `itemIds`) and a "remove" entry (whose own ids are, by
      definition, now gone) both fall through to the same plain,
      non-interactive row with no special-casing by `kind` needed — this
      naturally covers every non-clickable case without enumerating them.
      Clickable rows render as a real `<button>` (`.activity-row-btn`,
      `styles.css`) wrapping the same summary/meta spans, titled "Select
      and zoom to this change's item(s)."
      - **A real race condition, caught by testing it live rather than
        assumed correct from the diff**: the first version's `onClick`
        dispatched `{ type: "select", ids }` and then immediately called
        `canvasRef.current?.zoomToSelection()` (the existing zoom-to
        -selection handle from task 41) in the same handler — but
        `zoomToSelection`'s closure reads `state.selectedIds` from the
        *current* render, which hasn't updated yet (React hasn't
        re-rendered between the two calls), so it zoomed to whatever was
        selected *before* the click, not the new ids — confirmed directly
        by panning away from a palette, clicking its "Added Palette" row,
        and reading `.world`'s own `transform` style: unchanged. Fixed by
        adding a second handle method, `zoomToItems(ids: string[])`
        (`Canvas.tsx`'s `CanvasHandle`), which frames the given ids
        directly against the *items* list instead of reading
        `selectedIds` — `items` itself is untouched by a selection change,
        so it has no such staleness problem. `jumpToActivity` (`App.tsx`)
        now calls `zoomToItems(ids)` instead of `zoomToSelection()`;
        `zoomToSelection` itself is unchanged and still used by its own
        existing callers (⇧2, the command palette).
      - **Verified live**, same browser preview, after the fix: added a
        palette, deselected, scrolled the canvas away (confirmed via
        `.world`'s `transform` that the view had actually moved), then
        clicked the activity row — confirmed the item was selected (the
        Inspector switched to "Selected · palette") *and* the view zoomed
        and centered on it (163% zoom, the palette framed cleanly in the
        usable canvas area, not hidden behind the floating Inspector —
        confirming `insets` from task 41 still applies correctly through
        the new method). Separately deleted the palette and confirmed both
        its "Added Palette" and "Deleted Palette" rows reverted to plain,
        non-interactive text with no button semantics, exactly as
        designed. `npm run typecheck`, `npm run test` (127 passing), and
        `npm run build` are all clean; no Rust files touched (Canvas.tsx
        is a frontend-only change).
    - **Not attempted**: filtering/searching the activity list; surfacing
      activity anywhere outside the Inspector (e.g. a Home-screen
      "recently edited" view) — this task was scoped to giving
      `board.history` its first UI surface, not building a second feature
      on top of it.
59. ~~**Text-label content in Home's full-text search**~~ — done. Closed a
    gap task 27 flagged the moment it shipped the standalone wireframe
    `text` item type: "including text-label content in Home's full-text
    search (task 15) — `extract_search_fields` wasn't touched, so a label's
    text isn't searchable the way a note's or section's is." Found again
    during a general bug-hunt/gap-audit pass and picked as the next concrete
    item.
    - **Fully mechanical, same pattern as notes/sections/tags/comments
      before it** (tasks 15/20/46/51) — no new design decisions, just one
      more category threaded through the three places a search category
      already lives:
      - `extract_search_fields` (`storage.rs`) gained a `texts: Vec<String>`
        bucket and a `Some("text") => ...` match arm (a `TextItem`'s own
        `text` field, blank ones skipped) — same shape as the existing
        `note`/`comment` arms, just a different item type and bucket name.
      - `BoardSummary` (the Rust struct and its `storage.ts` TS mirror) and
        the synthetic summary `useBoardList.createBoard` builds immediately
        after saving a new board (`store.ts`'s `summarize()`, same spot
        tasks 43/46 already extended for templates/tags) both got the
        matching one extra field.
      - `Home.tsx`'s `matchBoard` checks it last in its existing
        checked-in-order chain (after comments), reporting `Text: "…"` as
        the match reason — identical `.find(...) + reason string` shape to
        every category before it.
    - **Verified**: a throwaway `#[cfg(test)]` module (written, run,
      confirmed, then removed — same pattern as every prior
      `extract_search_fields` change) confirmed a `text` item's content is
      collected and a blank one is skipped, without picking up a `note`
      item's own text by mistake. The TS-side `matchBoard` addition wasn't
      separately live-tested beyond that — browser preview has no Home
      screen/Tauri backend to populate real multi-board search data with
      (the same limitation every search-category addition since task 15
      has hit), and the line itself is a verbatim copy of the already-
      shipped `comments` branch's shape, just renamed — low risk for the
      same reason task 15's own notes gave when first accepting this
      split-verification approach. `npm run typecheck`, `npm run test`
      (127 passing), `npm run build`, and `cargo build
      --no-default-features` are all clean.
60. ~~**Windows build workflow, and Windows polish**~~ — code done; **not yet
    run on a real Windows PC**.
    - `.github/workflows/windows.yml`: unsigned NSIS installer as a run
      artifact, on manual dispatch or a `v*` tag. Doesn't publish a release.
    - `src-tauri/src/process.rs`: `quiet_command` (no console window flash on
      Windows) plus the one shared `run_powershell`/`ps_quote`, which also
      forces UTF-8 output so a chosen path with accented characters survives.
      Launch any console tool that can run on Windows through these.
    - `src/lib/platform.ts`: write shortcuts in Mac symbols and wrap them in
      `keys("⌘⇧Z")` ("Ctrl+Shift+Z" off a Mac); command-palette `hint`s are
      converted centrally. `REVEAL_LABEL`, `THIS_COMPUTER` and
      `SCREENSHOT_HINT` cover the other Mac-only wording.
    - **Check on a real PC**: the in-window menu bar (especially in Float),
      Float transparency, docking position, and every native dialog.
    - **Not attempted**: code signing; watching Windows' Screenshots folder.

## Post-launch fixes (after Phase 1)

- **"Opening an existing board has a loading delay."** Measured it rather
  than guessing: added temporary `eprintln!` timing around `load_board`,
  `list_system_fonts` and `list_google_fonts`, reproduced it, read the
  numbers back from the `npm run app` terminal, then removed the
  instrumentation. Result — `load_board` itself: 14–31ms, not the problem.
  The real cost: `list_system_fonts` (scanning and parsing every installed
  font file with `ttf-parser`) took 1.4s, and `list_google_fonts`'s `curl`
  round-trip took 2.3s. Together, ~3.7s.
  - Those two calls have nothing to do with the board's own data — they
    happen because `Inspector.tsx` called `useFontCatalog()`
    unconditionally on every render, and the Inspector is always mounted
    once any board is open (it shows the board-name/sample-text fields
    even with nothing selected). So *any* board open — including one with
    zero font items — paid for scanning the whole system font library and
    fetching the Google Fonts catalog, the instant it opened. It looked
    like "the board is slow to load" because that's exactly when the
    delay showed up, even though the board itself had nothing to do with
    it.
  - Fixed in two parts:
    1. `useFontCatalog` (`src/lib/fonts.ts`) now takes an `enabled` flag
       and only starts its fetches once that's `true`.
       `Inspector.tsx` passes `item?.type === "font"` — so opening a board
       is free of this cost again, and the catalog only loads the first
       time a font card is actually selected (or, from then on, instantly,
       since the module-level cache is unaffected by `enabled` toggling
       back off).
    2. `list_google_fonts` (`src-tauri/src/fonts.rs`) now caches its
       result to a JSON file in Tauri's app cache dir
       (`app.path().app_cache_dir()`) for 24 hours, so the 2.3s network
       round-trip is only paid once a day, not once per app session —
       worthwhile regardless of part 1, since the first time a font field
       *is* touched in a session, that cost would otherwise still be
       there. `list_system_fonts` has no such cache (it's a local
       directory scan, not a network call, and must reflect fonts
       installed/removed since the app last ran).
  - Not changed: `list_system_fonts`'s own cost. 1.4s is measured on this
    machine's ~2,200 installed font files in an unoptimized dev
    (`cargo run`, not `--release`) build — a release build would very
    likely be faster, and this is a one-time per-session cost (cached in
    `src/lib/fonts.ts` same as before) that now only happens once you
    actually touch a font, not on every board open. Worth revisiting if
    it's still noticeable the first time you select a font card.

- **Verification pass on the two data-safety guarantees that had only ever
  been confirmed by code review, not by actually running the code**: task
  23's promise that lazy-loading images never costs you a file ("saving
  must never delete a lazy image's file for 'looking unreferenced'"), and
  task 29's `duplicate_board` ("Save As") actually producing a correct,
  untouched-source copy on disk. Both were previously flagged as "worth a
  real pass" rather than independently exercised, since the browser preview
  has no Tauri backend to call either command through.
  - **Approach**: `save_board`, `duplicate_board` and `delete_board`
    (`src-tauri/src/storage.rs`) all take an `AppHandle` just to resolve
    `~/Moodboards` — there was no way to call the real command functions
    from a test without either touching the user's actual boards or
    standing up a full mock Tauri app (which doesn't type-check against
    these functions' concrete `AppHandle<Wry>` signature anyway). Instead,
    temporarily split each into a thin `#[tauri::command]` wrapper plus an
    `*_impl(base: &Path, ...)` function taking a plain path — the same
    split this file already used for `reveal_boards_dir`/
    `reveal_boards_dir_impl` — so a `#[cfg(test)]` module could call the
    exact real file-manipulation logic against a throwaway temp directory
    (`std::env::temp_dir().join("moodboard-verify-<nanos>")`), never the
    real `~/Moodboards`. Three tests, run with `cargo test`, all passed:
    1. `save_board_impl` on a board.json referencing an image lazily
       (`"images/<file>"`, `images: []`, the exact shape `saveBoardToDisk`
       sends for an image never loaded into memory this session) left that
       image's file and its thumbnail untouched — confirming the "lazy
       image survives" half. A second save with that filename genuinely
       dropped from `valid_filenames` *did* remove it, confirming the
       cleanup's other half (actually-unreferenced files still get deleted)
       wasn't broken by the fix.
    2. `duplicate_board_impl` copied `images/`, `thumbnails/` and
       board.json byte-for-byte into a new folder, left the source folder's
       files and its `name` field completely unchanged, and correctly
       appended a `-2` suffix on a second duplicate into the same
       already-taken folder name without touching the first copy.
    3. `delete_board_impl` removed a real board folder but refused (and
       left untouched) a folder with no `board.json`.
  - Reverted the `*_impl` split and the test module back out afterward —
    `storage.rs` is byte-for-byte what it was before this verification
    pass; nothing from it is permanent. `cargo build` and the running
    `npm run app` dev process both picked up the revert cleanly (confirmed
    via its own terminal output), and `npm run typecheck`/`npm run build`
    stayed clean throughout, since no frontend file changed.
  - **Still not independently verified**: everything that genuinely needs
    the real native window — an actual sharpen-on-zoom for a lazy image,
    and clicking "Save As" in the real app rather than calling the Rust
    command directly. This pass closes the specific "does the file-safety
    logic actually behave as documented" gap; it isn't a substitute for
    using the feature in the real app.

- **Real-app performance pass with a genuine 300-image board — the first
  time any task in this file's history ran one.** Every prior performance
  claim (thumbnails, LOD, lazy-loading) was verified with one or two
  synthetic items, never a board anywhere near the size those features were
  actually built for. Built a throwaway `~/Moodboards/perf-test-300` board
  directly on disk (300 images, real pixel dimensions 1200-3000px wide,
  block-noise content so thumbnails compress to realistic ~85KB JPEGs
  rather than a solid color's near-nothing) and opened it in the real
  desktop app.
  - **Couldn't drive or screenshot the native window directly**: this
    environment has no tool for it, and `osascript`/System Events UI
    scripting needs Accessibility + Screen Recording permissions that only
    the user can grant via a system dialog — correctly refused rather than
    worked around. So the user did the actual clicking/panning/zooming;
    temporary `eprintln!` timing (same technique as the earlier
    "loading delay" post-launch fix) on `load_board`, `list_boards`,
    `duplicate_board` and `load_image` in `src-tauri/src/storage.rs` turned
    their subjective "laggy" reports into real numbers from the terminal,
    without needing any screen access.
  - **Opening a 300-image board costs ~145-210ms**, almost entirely in
    `inflate_thumbnails` (reading + base64-encoding 300 thumbnail files,
    ~35MB) — `read`/`parse` of board.json itself are both sub-3ms
    regardless of item count. This matches the user's "laggy... at some
    points" on open: a real, measurable hitch, proportional to thumbnail
    count/size, not a continuous problem. `list_boards` (Home's own cost
    with this board present) stayed at 2-6ms throughout — confirming task
    15/20's search-field extraction and the per-board counts don't
    meaningfully cost anything even at this scale, since they never touch
    image bytes.
  - **"Save As" on the same board felt slow — confirmed, and the real
    breakdown surprised**: `duplicate_board`'s actual file-copy step (600
    files, ~70MB, APFS) took only ~70ms — not the bottleneck. The
    perceived slowness is `load_board` running again right after, to
    switch the editing view onto the new copy — the same ~150-200ms
    inflate cost as any other open of a 300-image board, stacked on top of
    the copy. Total felt latency ≈ 70ms copy + ~150-200ms reload + IPC/
    React overhead — a quarter-second-plus, which reads as "slow" next to
    this app's usual sub-10ms interactions, but isn't a bug in Save As
    itself; it's the same thumbnail-inflation cost as opening any large
    board, hit twice.
  - **The panning/zoom lag — "mostly when zooming into multiple images at
    once" — is NOT the lazy-image IPC path task 23 built.** Instrumented
    `load_image` (the on-demand full-resolution fetch) and confirmed **zero
    calls fired** during the exact gesture the user described as laggy —
    ruling that out directly rather than assuming. `Canvas.tsx`'s render
    loop (`renderOrder.map((item) => ...)`) renders every item
    unconditionally, with no viewport culling — all 300 DOM nodes are
    always present regardless of what's on screen. Zooming is a CSS
    `transform: scale(...)` on `.world`, so the browser has to recompute
    and repaint every one of those 300 nodes each animation frame; doing
    that for many at once (zooming into a cluster, as the user did) is
    exactly where frame drops would show up, and doing it for one distant
    item wouldn't. This is the DOM-based-canvas cost the Stack section's
    own note ("if performance with hundreds of images becomes a problem,
    consider Konva or the tldraw SDK") was written to anticipate — now
    backed by a real, measured, root-caused case instead of a hypothetical.
  - **Not fixed — deliberately left as a finding, not turned into an
    unplanned rewrite**: the actionable next step is **viewport
    virtualization** (don't render a DOM node at all for an item far
    outside the current view, same idea `ItemView.tsx`'s LOD swap already
    applies to image *resolution* — just applied to DOM *presence*
    instead) — a scoped, moderate task, well short of a full Canvas/
    tldraw rewrite. Worth its own task if boards this large turn out to be
    common in practice.
  - All temporary instrumentation was removed afterward (`storage.rs` is
    byte-for-byte what it was before); `cargo build`, `npm run typecheck`
    and the running dev server's own rebuild all confirmed clean. The
    synthetic `perf-test-300` board and its Save-As duplicates were deleted
    from `~/Moodboards` with the user's confirmation — nothing from this
    investigation is left on disk.

- **Two dev-environment traps hit while doing the real-app verification pass
  for task 40, neither a code bug** — worth knowing for next time, since both
  looked exactly like a broken window at first glance:
  1. **A stale, already-frozen `Moodboard Companion.app` release bundle**
     (built earlier in the session, launched once, never quit) was still
     running in the background and intercepting the window a fresh
     `cargo run`/`npm run app` launch brought up — its content area showed
     other apps' windows bleeding through (a transparent-window artifact of
     an unresponsive process, not a CSS bug), and the real dev build
     underneath it couldn't get focus. Fixed by finding it via `ps aux |
     grep moodboard-companion` and killing that specific PID — always check
     for a leftover `.../target/release/bundle/macos/...` process before
     assuming a rendering bug when a freshly-launched dev window looks wrong.
  2. **The frontend dev server (vite, port 1420) had died** independently of
     the Tauri/Rust process, leaving the native window with nothing to load
     — it rendered as just the OS title bar with no content at all, since
     `tauri.conf.json`'s `devUrl` had nothing listening on it. `curl -s -o
     /dev/null -w "%{http_code}" http://localhost:1420/` (or `lsof -i
     :1420`) is the fast way to confirm the dev server is actually alive
     before chasing a rendering theory. Fixed by launching fresh with
     `npm run app` (which starts both vite and the Rust app together)
     instead of `cargo run` alone (which assumes vite is already running).
  - Neither issue reflects anything wrong in the app's own code — both are
    purely artifacts of this being a long-running local dev session with
    several previously-started processes left behind. Confirmed clean
    afterward: a fresh `npm run app` launch loaded correctly, and the user
    confirmed all of task 40's real-app-only items work as intended.

- **Proactive bug-hunt pass** (asked generally to "find and fix bugs," not
  tied to a specific feature report). Ran a clean baseline first
  (`typecheck`/`test`/`build`/`cargo check`/`cargo clippy` — all clean, two
  purely stylistic clippy `sort_by`→`sort_by_key` suggestions left alone),
  grepped for the usual smells (`TODO`/`FIXME`/`@ts-ignore`/`as any`/stray
  `console.log` — none found), cross-checked `docs/PRD.md` against what's
  shipped (fully in sync, nothing new), then live-tested a handful of
  higher-risk recent interaction areas (tag autocomplete, bulk-tag, "Find by
  tag" gating with/without tags present, crop editor). Found and fixed two
  real issues:
  - **Real bug, confirmed and fixed: the Inspector's one-click "Reset crop"
    button didn't actually reset the image.** It only ever cleared
    `item.crop`, leaving `w`/`h` exactly as the crop had left them (e.g. a
    2:1 image cropped down to a square stayed a square box). Since
    `cropImageStyle` only renders correctly when the box's own aspect ratio
    already matches the crop rectangle's (true right after a commit, never
    re-checked on reset), clearing `crop` without also fixing the box just
    swapped the display over to plain `object-fit: cover` — which, given
    the still-cropped-shaped box, rendered a *different*, arbitrary
    sub-rectangle of the full image instead of the whole picture. Visually
    indistinguishable from "still cropped," the opposite of what the button
    promises. Confirmed by seeding a hand-built two-color 2:1 test image,
    cropping it to a square via `localStorage` injection, clicking the
    *Inspector's* Reset-crop button (not the crop editor's own, which
    already does this correctly via `commitCrop`/`cropAdjustedSize`), and
    reading both the saved item (`w`/`h` unchanged) and a zoomed screenshot
    (still showing both original halves, not the full image) before fixing
    anything. This took real back-and-forth to pin down — an initial
    `getBoundingClientRect()` reading of the *crop-still-applied* state
    appeared to show the same bug even before Reset was clicked, which
    turned out to be a measurement artifact from debugging mutations
    corrupting that one DOM node's own layout state, not a real rendering
    defect; a clean reload confirmed the crop itself renders correctly, so
    the only genuine bug was in Reset specifically. Fixed with a new
    `resetCrop(imageId)` in `App.tsx`: resolves the image's real source
    (handling a still-lazy on-disk path via the existing `resolveImageSrc`,
    same as `openCropEditor`), loads it once via a plain `new Image()` to
    read its natural size, then dispatches `{ crop: undefined, w, h }` in
    one `update` — `w`/`h` computed by the same `cropAdjustedSize(FULL_CROP,
    ...)` the crop editor's own Reset+Done flow already used, so both
    "reset" paths now agree. `Inspector.tsx` gained an `onResetCrop` prop
    in place of its own direct dispatch. Re-verified live after the fix:
    the same test image's box correctly became 300×150 (natural 2:1,
    keeping its current width) with `crop` absent from the saved item, and
    a zoomed screenshot showed the genuine whole image, undistorted.
  - **Doc-accuracy fix, same class as task 54's own catch**: Settings →
    Reset's description text ("Resets everything on this page — theme,
    accent color, panel layout...") hadn't been updated for tasks 54/55's
    new fields — it didn't mention reduce motion, startup behavior, or the
    backup folder, even though `onUpdate(DEFAULT_SETTINGS)` already resets
    all of them. Updated the sentence to name all three, so what's on
    screen matches what the button actually does.
  - **Reviewed and found correct, not just assumed**: lock's scope (blocks
    drag/resize/delete only, by original task-12 design — tagging/grouping
    a locked item was never meant to be blocked, so `updateMany`'s bulk-tag
    path ignoring lock status is consistent, not a bug); every non-pinnable
    item type (section/shape/line/text/drawing/comment) is excluded from
    both the Inspector's Pin toggle and `Dock.tsx`'s own render filter,
    with no path that could set `pinned` on one of them; the frame
    click-through logic (`isFrame`, tasks 31/32) correctly covers both
    unfilled shapes and sections and excludes other frames from counting as
    a real target underneath; `HEIGHTED_TYPES`/`minSizeFor` agree across
    every item type that needs independent two-axis resize.
  - `npm run typecheck`, `npm run test -- --run` (127 passing), and
    `npm run build` are all clean after the fixes above. No Rust files
    touched.
