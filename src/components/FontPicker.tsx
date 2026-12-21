import { useEffect, useRef, useState } from "react";
import { loadGoogleFont, type FontFamilyMeta } from "../lib/fonts";

// Mixed "All" view stays short so the two groups both fit without feeling
// like a wall of text; switching to the Installed or Google tab explicitly
// is the "let me actually browse this list" gesture, so it gets a much
// higher cap (installed fonts cost nothing extra to show — no network
// request per name, unlike a Google Fonts preview).
const MAX_INSTALLED_SHOWN_MIXED = 8;
const MAX_GOOGLE_SHOWN_MIXED = 20;
const MAX_INSTALLED_SHOWN_FOCUSED = 300;
const MAX_GOOGLE_SHOWN_FOCUSED = 60;

type Source = "all" | "installed" | "google";
type Option = { family: string; source: "installed" | "google" };

type Props = {
  value: string;
  onChange: (family: string) => void;
  installed: FontFamilyMeta[];
  google: FontFamilyMeta[];
};

/**
 * The font family field: free text (any name still works, same as before),
 * with a dropdown of matching fonts — each rendered in its own typeface, so
 * you can actually see what you're picking, grouped by Installed vs Google
 * Fonts (with an All/Installed/Google toggle to narrow to just one source).
 * Replaces a native `<datalist>`, which can't render option text in the
 * option's own font and looks rough in WebKit; this reimplements the ARIA
 * combobox pattern by hand so keyboard/screen-reader use isn't lost.
 */
export function FontPicker({ value, onChange, installed, google }: Props) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [source, setSource] = useState<Source>("all");
  // What the dropdown filters by — deliberately NOT just `value`. A new font
  // card starts with a real family name already filled in (e.g. "Fraunces"),
  // and filtering by that the instant the dropdown opens showed only that
  // one match (and nothing from whichever source already had it installed
  // locally, since that source's pool excludes anything in the other list)
  // — which looked like "Google Fonts doesn't load". This only reflects
  // what's been typed *since* the dropdown opened, reset to empty on focus,
  // so opening it always shows a real spread of options first.
  const [filterQuery, setFilterQuery] = useState("");
  const listRef = useRef<HTMLUListElement>(null);

  const installedNames = installed.map((f) => f.family);
  const googleNames = google.map((f) => f.family);

  const query = filterQuery.trim().toLowerCase();
  const installedPool = source === "google" ? [] : installedNames;
  const googlePool = source === "installed" ? [] : googleNames.filter((f) => !installedNames.includes(f));
  const matchInstalled = query ? installedPool.filter((f) => f.toLowerCase().includes(query)) : installedPool;
  const matchGoogle = query ? googlePool.filter((f) => f.toLowerCase().includes(query)) : googlePool;
  const shownInstalled = matchInstalled.slice(0, source === "installed" ? MAX_INSTALLED_SHOWN_FOCUSED : MAX_INSTALLED_SHOWN_MIXED);
  const shownGoogle = matchGoogle.slice(0, source === "google" ? MAX_GOOGLE_SHOWN_FOCUSED : MAX_GOOGLE_SHOWN_MIXED);
  const options: Option[] = [
    ...shownInstalled.map((family): Option => ({ family, source: "installed" })),
    ...shownGoogle.map((family): Option => ({ family, source: "google" })),
  ];
  const safeHighlighted = Math.min(highlighted, Math.max(0, options.length - 1));

  // Load real previews only for the fonts currently shown, not the whole
  // catalog — loadGoogleFont is already a no-op for a name it's seen before.
  const shownGoogleKey = shownGoogle.join("|");
  useEffect(() => {
    if (!open) return;
    for (const family of shownGoogle) loadGoogleFont(family);
    // shownGoogle itself isn't a stable reference across renders; shownGoogleKey is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shownGoogleKey]);

  // Keep the highlighted option scrolled into view during arrow-key navigation.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector('[aria-selected="true"]');
    el?.scrollIntoView({ block: "nearest" });
  }, [open, safeHighlighted]);

  const commit = (family: string) => {
    onChange(family);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((h) => Math.min(options.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      const opt = options[safeHighlighted];
      if (opt) {
        e.preventDefault();
        commit(opt.family);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const activeId = options[safeHighlighted] ? `font-option-${options[safeHighlighted].source}-${options[safeHighlighted].family}` : undefined;

  return (
    <div className="font-picker">
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls="font-picker-listbox"
        aria-autocomplete="list"
        aria-activedescendant={open ? activeId : undefined}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setFilterQuery(e.target.value);
          setOpen(true);
          setHighlighted(0);
        }}
        onFocus={() => {
          setOpen(true);
          setFilterQuery("");
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div className="font-picker-list">
          <div className="segmented small font-picker-source" role="tablist" aria-label="Font source">
            {(["all", "installed", "google"] as const).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={source === s}
                className={source === s ? "on" : ""}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setSource(s);
                  setHighlighted(0);
                }}
              >
                {s === "all" ? "All" : s === "installed" ? "Installed" : "Google"}
              </button>
            ))}
          </div>
          {options.length > 0 ? (
            <ul role="listbox" id="font-picker-listbox" ref={listRef}>
              {shownInstalled.length > 0 && <li className="font-picker-group" role="presentation">Installed</li>}
              {shownInstalled.map((family, i) => (
                <FontOption key={`installed-${family}`} family={family} source="installed" index={i} highlighted={i === safeHighlighted} onPick={commit} onHover={setHighlighted} />
              ))}
              {shownGoogle.length > 0 && <li className="font-picker-group" role="presentation">Google Fonts</li>}
              {shownGoogle.map((family, i) => {
                const index = shownInstalled.length + i;
                return (
                  <FontOption key={`google-${family}`} family={family} source="google" index={index} highlighted={index === safeHighlighted} onPick={commit} onHover={setHighlighted} />
                );
              })}
            </ul>
          ) : (
            <p className="font-picker-empty">No matching fonts — your own text still applies</p>
          )}
        </div>
      )}
    </div>
  );
}

function FontOption({ family, source, index, highlighted, onPick, onHover }: {
  family: string; source: "installed" | "google"; index: number; highlighted: boolean;
  onPick: (family: string) => void; onHover: (index: number) => void;
}) {
  return (
    <li
      id={`font-option-${source}-${family}`}
      role="option"
      aria-selected={highlighted}
      className={`font-picker-option${highlighted ? " highlighted" : ""}`}
      style={{ fontFamily: `"${family}", system-ui` }}
      // mousedown (not click) + preventDefault keeps focus in the input, so
      // the field's own onBlur doesn't close this before the pick registers.
      onMouseDown={(e) => {
        e.preventDefault();
        onPick(family);
      }}
      onMouseEnter={() => onHover(index)}
    >
      {family}
    </li>
  );
}
