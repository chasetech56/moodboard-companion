import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CaseSensitive,
  Columns2,
  FolderLock,
  Image as ImageIcon,
  PanelRight,
  PictureInPicture2,
  Palette as PaletteIcon,
  Sparkles,
  SquareDashed,
  StickyNote,
} from "lucide-react";
import type { Settings, Theme } from "../lib/settings";
import { keys, THIS_COMPUTER } from "../lib/platform";

const THEME_OPTIONS: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

type Props = {
  settings: Settings;
  onUpdate: (patch: Partial<Settings>) => void;
  onFinish: () => void;
};

const ITEM_KINDS: { icon: typeof ImageIcon; label: string }[] = [
  { icon: ImageIcon, label: "Images" },
  { icon: StickyNote, label: "Notes" },
  { icon: PaletteIcon, label: "Palettes" },
  { icon: CaseSensitive, label: "Fonts" },
  { icon: SquareDashed, label: "Sections" },
];

const MODES: { icon: typeof Columns2; name: string; blurb: string }[] = [
  { icon: Columns2, name: "Split", blurb: "Half your screen, your design app takes the other half." },
  { icon: PanelRight, name: "Dock", blurb: "A slim 360px strip of just your pinned references." },
  { icon: PictureInPicture2, name: "Float", blurb: "A small always-on-top window, with its own opacity slider." },
];

/**
 * First-launch tour — shown once (gated on `settings.hasOnboarded`, see
 * App.tsx), replayable later from Settings → About ("Replay welcome tour").
 * Four short steps: what the app is, what you put on a board, how the
 * window modes work, and the handful of settings genuinely worth knowing
 * about on day one — the last step's toggles are the *real* settings
 * (`onUpdate` patches them live), not a decorative preview, so turning one
 * on here means it's actually on once you land on Home.
 */
export function Onboarding({ settings, onUpdate, onFinish }: Props) {
  const [step, setStep] = useState(0);
  const last = step === STEP_COUNT - 1;

  return (
    <div className="onboarding">
      <div className="onboarding-card">
        {step === 0 && <WelcomeStep />}
        {step === 1 && <WhatStep />}
        {step === 2 && <HowStep />}
        {step === 3 && <SettingsStep settings={settings} onUpdate={onUpdate} />}

        <div className="onboarding-footer">
          <div className="onboarding-dots" aria-hidden="true">
            {Array.from({ length: STEP_COUNT }, (_, i) => (
              <span key={i} className={`onboarding-dot${i === step ? " on" : ""}`} />
            ))}
          </div>
          <div className="onboarding-actions">
            {!last && (
              <button className="link" onClick={onFinish}>
                Skip
              </button>
            )}
            {step > 0 && (
              <button className="btn" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft size={14} />
                Back
              </button>
            )}
            <button className="btn primary" onClick={() => (last ? onFinish() : setStep((s) => s + 1))}>
              {last ? "Get started" : "Next"}
              {!last && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const STEP_COUNT = 4;

function WelcomeStep() {
  return (
    <div className="onboarding-step onboarding-welcome">
      <Sparkles size={32} className="onboarding-hero-icon" aria-hidden="true" />
      <h1>Welcome to Moodboard Companion</h1>
      <p className="onboarding-lede">
        A mood board that works <em>beside</em> your design app, not instead of it — collect references, colors and
        type on an infinite canvas, then keep it open on a second screen or docked next to Figma, Photoshop or
        Affinity while you work.
      </p>
    </div>
  );
}

function WhatStep() {
  return (
    <div className="onboarding-step">
      <h1>Everything goes on one canvas</h1>
      <p className="onboarding-lede">Drag in images, paste a link, or add any of these — resize, group and lock them like layers.</p>
      <div className="onboarding-grid">
        {ITEM_KINDS.map(({ icon: Icon, label }) => (
          <div key={label} className="onboarding-grid-item">
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <p className="onboarding-note">
        Palettes can be extracted straight from a photo; fonts render your own sample text in the real typeface —
        every color and font name copies in one click.
      </p>
    </div>
  );
}

function HowStep() {
  return (
    <div className="onboarding-step">
      <h1>Four ways to keep it on screen</h1>
      <p className="onboarding-lede">Board is the full workspace. Switch anytime with {keys("⌘1–4")} — or {keys("⌃⌥M")} to show/hide Float from any app.</p>
      <div className="onboarding-modes">
        {MODES.map(({ icon: Icon, name, blurb }) => (
          <div key={name} className="onboarding-mode-row">
            <Icon size={18} aria-hidden="true" />
            <div>
              <strong>{name}</strong>
              <p>{blurb}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsStep({ settings, onUpdate }: { settings: Settings; onUpdate: (patch: Partial<Settings>) => void }) {
  return (
    <div className="onboarding-step">
      <h1>A couple of things worth knowing</h1>
      <p className="onboarding-lede">Everything below is a real setting — change it here, or anytime later in Settings.</p>

      <div className="onboarding-setting">
        <div className="onboarding-setting-head">
          <strong>Theme</strong>
          <p>Light, dark, or follow your Mac automatically.</p>
        </div>
        <div className="segmented" role="group" aria-label="Theme">
          {THEME_OPTIONS.map((t) => (
            <button key={t.id} className={t.id === settings.theme ? "on" : ""} onClick={() => onUpdate({ theme: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <label className="onboarding-toggle-row">
        <div>
          <strong>Watch for new images</strong>
          <p>Copy or screenshot an image anywhere and it shows up in the Shelf, ready to drop on a board. Off by default — this is the one setting that reads your clipboard.</p>
        </div>
        <input type="checkbox" checked={settings.shelfWatchEnabled} onChange={(e) => onUpdate({ shelfWatchEnabled: e.target.checked })} />
      </label>

      <label className="onboarding-toggle-row">
        <div>
          <strong>Remember last window mode</strong>
          <p>Reopen a board in whichever mode you last left it (Split, Dock, Float) instead of always starting in Board.</p>
        </div>
        <input type="checkbox" checked={settings.rememberLastMode} onChange={(e) => onUpdate({ rememberLastMode: e.target.checked })} />
      </label>

      <p className="onboarding-note">
        <FolderLock size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 6 }} />
        Everything is saved to <code>~/Moodboards</code> on {THIS_COMPUTER} — no account, no sign-in, nothing uploaded anywhere.
      </p>
    </div>
  );
}
