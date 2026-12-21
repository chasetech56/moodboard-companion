import { useEffect, useState } from "react";
import { isDesktop } from "./window";

/** Mirrors `FontFamilyMeta` in `src-tauri/src/fonts.rs` — a family's real
 *  weights and whether it has an italic face, not just its name. A
 *  one-weight display font (Pacifico) has `weights: [400]`; a variable
 *  font (Inter) has the full `[100, 200, ..., 900]`. */
export type FontFamilyMeta = { family: string; weights: number[]; hasItalic: boolean };

const loaded = new Set<string>();

/**
 * Loads one Google Fonts family/weight/style so a font card renders in the
 * real typeface. Unknown families (including locally installed ones) fail
 * quietly and the card falls back to resolving the name as a system font.
 * Requests exactly the weight (and italic, via the `ital,wght` axis tuple)
 * asked for — not a wide fixed range — so a font card picking one weight
 * doesn't pull down seven it'll never use.
 */
export function loadGoogleFont(family: string, weight = 400, italic = false): void {
  const name = family.trim();
  if (!name) return;
  const key = `${name}\u0000${weight}\u0000${italic ? "i" : "n"}`;
  if (loaded.has(key)) return;
  loaded.add(key);
  const axis = italic ? `ital,wght@1,${weight}` : `wght@${weight}`;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, "+")}:${axis}&display=swap`;
  document.head.appendChild(link);
}

/** Finds one family's metadata by name (case-insensitive — a typed-in
 *  family won't always match the list's exact casing), installed first. */
export function findFontMeta(installed: FontFamilyMeta[], google: FontFamilyMeta[], family: string): FontFamilyMeta | undefined {
  const needle = family.trim().toLowerCase();
  return installed.find((f) => f.family.toLowerCase() === needle) ?? google.find((f) => f.family.toLowerCase() === needle);
}

/** Rounds an arbitrary weight to the closest one the font actually has —
 *  used to snap the weight slider instead of letting it land on a weight
 *  that silently falls back to a different one (or synthetic bold). */
export function closestWeight(weights: number[], target: number): number {
  if (weights.length === 0) return target;
  return weights.reduce((best, w) => (Math.abs(w - target) < Math.abs(best - target) ? w : best));
}

// Fetched at most once per app session (both lists are large and the
// installed list needs reading font files; the Google one needs a network
// round-trip), then cached for every font field in the inspector to share.
let installedFontsCache: Promise<FontFamilyMeta[]> | null = null;
let googleFontsCache: Promise<FontFamilyMeta[]> | null = null;

async function invokeFontList(command: string): Promise<FontFamilyMeta[]> {
  if (!isDesktop) return [];
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<FontFamilyMeta[]>(command);
  } catch (err) {
    console.warn(`Could not load fonts via ${command}`, err);
    return [];
  }
}

function fetchInstalledFonts(): Promise<FontFamilyMeta[]> {
  installedFontsCache ??= invokeFontList("list_system_fonts");
  return installedFontsCache;
}

function fetchGoogleFonts(): Promise<FontFamilyMeta[]> {
  googleFontsCache ??= invokeFontList("list_google_fonts");
  return googleFontsCache;
}

/**
 * The font inspector's search list: fonts installed on this Mac first, then
 * the Google Fonts catalog (most popular first), each loaded once and
 * shared across every font field. Browser preview (`npm run dev`) has
 * neither — both lists stay empty there, same as other disk-backed features.
 *
 * `enabled` gates when the actual fetch starts — pass `true` only once a
 * font is actually involved (a font card selected, or the family field
 * focused). Scanning every installed font file and fetching the Google
 * Fonts catalog together cost a few real seconds the first time each runs
 * per session; the Inspector used to call this unconditionally on every
 * mount, which happens the instant *any* board opens, so opening a board
 * that had nothing to do with fonts still paid that cost and looked like
 * the board itself was slow to load. Once `enabled` has been true, the
 * fetch (and its module-level cache) stays — later Inspector mounts in the
 * same session reuse it instantly, enabled or not.
 *
 * A transient failure (e.g. no network yet right at app launch) used to
 * cache an empty list forever for the rest of the session, with no way to
 * try again short of restarting the app — `retryGoogle` drops the cached
 * promise and re-fetches, exposed in the inspector as a "Retry" link next
 * to the "unavailable" message.
 */
export function useFontCatalog(enabled: boolean): {
  installed: FontFamilyMeta[];
  google: FontFamilyMeta[];
  googleLoaded: boolean;
  retryGoogle: () => void;
} {
  const [installed, setInstalled] = useState<FontFamilyMeta[]>([]);
  const [google, setGoogle] = useState<FontFamilyMeta[]>([]);
  const [googleLoaded, setGoogleLoaded] = useState(false);
  const [googleAttempt, setGoogleAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchInstalledFonts().then((names) => {
      if (!cancelled) setInstalled(names);
    });
    void fetchGoogleFonts().then((names) => {
      if (cancelled) return;
      setGoogle(names);
      setGoogleLoaded(true);
    });
    return () => {
      cancelled = true;
    };
    // googleAttempt isn't read in the effect body — it's only there to force a re-run on retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, googleAttempt]);

  const retryGoogle = () => {
    googleFontsCache = null;
    setGoogleLoaded(false);
    setGoogleAttempt((n) => n + 1);
  };

  return { installed, google, googleLoaded, retryGoogle };
}
