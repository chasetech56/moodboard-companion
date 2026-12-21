import { useEffect, useRef, useState } from "react";
import { HexColorPicker } from "react-colorful";

/**
 * A hex color field: a swatch button that opens a small saturation/hue
 * popover (react-colorful) plus a type-in hex field, replacing the native
 * `<input type="color">` everywhere this app edits a color. The native
 * picker opens the OS's own color panel — fine, but modal and, in the
 * desktop app's WebKit webview specifically, only fires `onChange` once on
 * close rather than live while dragging. This stays inline and updates
 * live, same as every other Inspector control already does.
 */
export function ColorField({ value, onChange, "aria-label": ariaLabel }: { value: string; onChange: (hex: string) => void; "aria-label"?: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="color-field" ref={ref}>
      <button
        type="button"
        className="color-swatch-btn"
        style={{ background: value }}
        aria-label={ariaLabel ?? "Choose color"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <div className="color-popover">
          <HexColorPicker color={value} onChange={onChange} />
          <input
            className="color-hex-input"
            value={draft}
            aria-label={ariaLabel ? `${ariaLabel} (hex)` : "Hex value"}
            onChange={(e) => {
              setDraft(e.target.value);
              if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value);
            }}
          />
        </div>
      )}
    </div>
  );
}
