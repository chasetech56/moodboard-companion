import { useState, type Dispatch } from "react";
import { CaseSensitive, Image as ImageIcon, Palette } from "lucide-react";
import type { Action } from "../store";
import type { Board } from "../types";
import { readableOn } from "../lib/color";
import { FontCard } from "./ItemView";

type Tab = "images" | "colors" | "fonts";

const TAB_ICON: Record<Tab, typeof ImageIcon> = { images: ImageIcon, colors: Palette, fonts: CaseSensitive };

/**
 * Dock and Float modes: a single scrolling column of the items pinned on the
 * board. Float shows one tab at a time to fit a small window.
 */
export function Dock({ board, dispatch, compact, onCopyColor, opacity, setOpacity }: {
  board: Board; dispatch: Dispatch<Action>; compact: boolean; onCopyColor: (hex: string) => void;
  opacity: number; setOpacity: (v: number) => void;
}) {
  const [tab, setTab] = useState<Tab>("images");
  const pinned = board.items.filter((i) => i.pinned);
  const images = pinned.filter((i) => i.type === "image");
  const palettes = pinned.filter((i) => i.type === "palette");
  const fonts = pinned.filter((i) => i.type === "font");
  const notes = pinned.filter((i) => i.type === "note");
  const show = (t: Tab) => !compact || tab === t;

  const opacitySlider = compact && (
    <label className="field opacity-field">
      <span className="label">Opacity</span>
      <input
        type="range"
        min={40}
        max={100}
        value={Math.round(opacity * 100)}
        onChange={(e) => setOpacity(Number(e.target.value) / 100)}
      />
      <span className="opacity-value">{Math.round(opacity * 100)}%</span>
    </label>
  );

  if (pinned.length === 0) {
    return (
      <div className={`dock empty${compact ? " compact" : ""}`}>
        <p>Nothing pinned yet. Select items on the board and tick “Pin to dock”.</p>
        {opacitySlider}
      </div>
    );
  }

  return (
    <div className={`dock${compact ? " compact" : ""}`}>
      {compact ? (
        <div className="segmented" role="tablist">
          {(["images", "colors", "fonts"] as const).map((t) => {
            const Icon = TAB_ICON[t];
            return (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                <Icon size={13} />
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            );
          })}
        </div>
      ) : (
        <label className="field">
          <span className="label">Sample text for fonts</span>
          <input value={board.sampleText} onChange={(e) => dispatch({ type: "setSampleText", text: e.target.value })} />
        </label>
      )}

      {show("images") && images.length > 0 && (
        <section>
          {!compact && <div className="label">Pinned images</div>}
          <div className="dock-grid">
            {images.map((i) => <img key={i.id} src={i.thumbSrc ?? i.src} alt={i.name} />)}
          </div>
        </section>
      )}

      {show("colors") && palettes.map((p) => (
        <section key={p.id}>
          <div className="label">{p.name} · click to copy</div>
          <div className="dock-swatches">
            {p.swatches.map((s, i) => (
              <button key={i} style={{ background: s.hex, color: readableOn(s.hex) }} onClick={() => onCopyColor(s.hex)} aria-label={`Copy ${s.hex}`}>
                {s.hex.replace("#", "")}
              </button>
            ))}
          </div>
        </section>
      ))}

      {show("fonts") && fonts.length > 0 && (
        <section className="stack">
          {!compact && <div className="label">Fonts</div>}
          {fonts.map((f) => (
            <FontCard
              key={f.id}
              family={f.family}
              role={f.role}
              weight={f.weight}
              italic={f.italic}
              letterSpacing={f.letterSpacing}
              lineHeight={f.lineHeight}
              sampleText={board.sampleText}
              size={compact ? 18 : 22}
            />
          ))}
        </section>
      )}

      {!compact && notes.length > 0 && (
        <section className="stack">
          <div className="label">Notes</div>
          {notes.map((n) => <div key={n.id} className="note static">{n.text}</div>)}
        </section>
      )}

      {opacitySlider}
    </div>
  );
}
