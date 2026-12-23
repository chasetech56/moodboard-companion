import { ArrowLeft } from "lucide-react";
import { APP_VERSION } from "../lib/version";
import { keys } from "../lib/platform";

type Credit = { name: string; license: string; note: string };

// Every open-source dependency this app actually ships with, frontend and
// Rust side — kept here rather than generated from package.json/Cargo.toml
// so each one gets a plain-English note on *why* it's here, not just its
// name and version.
const CREDITS: Credit[] = [
  { name: "Tauri", license: "MIT / Apache-2.0", note: "The desktop shell — window, native dialogs, and the Rust backend." },
  { name: "React", license: "MIT", note: "UI." },
  { name: "TypeScript", license: "Apache-2.0", note: "Types for the whole frontend." },
  { name: "Vite", license: "MIT", note: "Dev server and frontend build." },
  { name: "lucide-react", license: "ISC", note: "Every icon in the app — tool rail, Inspector, Home, Dock." },
  { name: "perfect-freehand", license: "MIT", note: "The pen tool's tapered, pressure-shaped stroke outline." },
  { name: "react-colorful", license: "MIT", note: "The color picker popovers (shape/line/pen colors, palette swatches, accent color)." },
  { name: "fuse.js", license: "Apache-2.0", note: keys("Fuzzy matching in the command palette (⌘K).") },
  { name: "ttf-parser", license: "MIT / Apache-2.0", note: "Reads installed font files' real names, weights and italics (Rust)." },
  { name: "png", license: "MIT / Apache-2.0", note: "PNG decoding for the Windows/Linux PDF-export fallback (Rust)." },
];

export function AboutScreen({ onBack, onReplayOnboarding }: { onBack: () => void; onReplayOnboarding?: () => void }) {
  return (
    <div className="home">
      <header className="home-topbar" data-tauri-drag-region>
        <button className="breadcrumb-link" onClick={onBack} title="Back">
          <ArrowLeft size={14} />
          Back
        </button>
        <span className="home-app-name" data-tauri-drag-region>About</span>
        <div className="spacer" data-tauri-drag-region />
      </header>

      <div className="home-main settings-main">
        <div className="about-hero">
          <h1>Moodboard Companion</h1>
          <p className="muted">Version {APP_VERSION}</p>
          <p>A desktop mood board that docks beside your design tool — collect references, notes, palettes and font candidates on one infinite canvas.</p>
          <p className="muted">Local-first: your boards live on your own machine. No accounts, no sync.</p>
          {onReplayOnboarding && (
            <button className="btn" onClick={onReplayOnboarding}>
              Replay welcome tour
            </button>
          )}
        </div>

        <section aria-label="Open source credits">
          <h2 className="home-section-label">Built with</h2>
          <div className="settings-card">
            <ul className="credits-list">
              {CREDITS.map((c) => (
                <li key={c.name}>
                  <div className="credits-row">
                    <span className="credits-name">{c.name}</span>
                    <span className="tag">{c.license}</span>
                  </div>
                  <p className="muted">{c.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
