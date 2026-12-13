import { type ReactNode, useState } from "react";
import { readClubColours, writeClubColours } from "../../lib/clubColourSetting.js";
import { readGoalScores, writeGoalScores } from "../../lib/goalScoreSetting.js";
import {
  readLiveScores,
  readLiveTables,
  writeLiveScores,
  writeLiveTables,
} from "../../lib/liveSetting.js";
import { applyTheme, readTheme, THEMES, type Theme } from "../../lib/theme.js";
import { useLang } from "../LangProvider.js";
import { ZoomControl } from "../ZoomControl.js";

/** An on/off switch; the label is for screen readers (the row shows it as text). */
function Switch({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" />
    </button>
  );
}

/** The theme choices as little previews of a page; the chosen one is ringed and ticked. */
function ThemeSwatches({ theme, onChoose }: { theme: Theme; onChoose: (theme: Theme) => void }) {
  const { t } = useLang();
  const themeLabels: Record<Theme, string> = {
    light: t.themeLight,
    dark: t.themeDark,
    dim: t.themeDim,
    blue: t.themeBlue,
    sand: t.themeSand,
  };
  return (
    <div className="swatches" role="radiogroup" aria-label={t.theme}>
      {THEMES.map((id) => (
        // biome-ignore lint/a11y/useSemanticElements: a styled button, the preview is the whole control
        <button
          key={id}
          type="button"
          className="swatch"
          role="radio"
          aria-checked={theme === id}
          onClick={() => onChoose(id)}
        >
          <span className="swatch-pv" data-swatch={id}>
            <span className="swatch-card">
              <span className="swatch-head" />
              <span className="swatch-line" />
              <span className="swatch-line short" />
            </span>
            <span className="swatch-pill" />
          </span>
          <span className="swatch-name">
            {theme === id ? "✓ " : null}
            {themeLabels[id]}
          </span>
        </button>
      ))}
    </div>
  );
}

/** One setting: its label in bold with the hint under it, and its control on the right. */
function SettingRow({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`display-row ${className}`}>
      <span className="display-label">
        <b>{label}</b>
        {hint === undefined ? null : <small>{hint}</small>}
      </span>
      {children}
    </div>
  );
}

/** A card of the Display tab: a small uppercase heading band, then its rows. */
function DisplayGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="settings-section display-group" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

/** Appearance and live checks, in two cards; per computer, needs no data. */
export function DisplaySection() {
  const { t } = useLang();
  const [clubColours, setClubColours] = useState(readClubColours);
  const [goalScores, setGoalScores] = useState(readGoalScores);
  const [liveScores, setLiveScores] = useState(readLiveScores);
  const [liveTables, setLiveTables] = useState(readLiveTables);
  const [theme, setTheme] = useState<Theme>(readTheme);

  return (
    <>
      <DisplayGroup id="appearance-heading" title={t.groupAppearance}>
        <div className="display-row stack">
          <span className="display-label">
            <b>{t.theme}</b>
          </span>
          <ThemeSwatches
            theme={theme}
            onChoose={(id) => {
              setTheme(id);
              applyTheme(id);
            }}
          />
        </div>
        <SettingRow label={t.zoom} hint={t.zoomHint}>
          <ZoomControl />
        </SettingRow>
        <SettingRow label={t.clubColours} hint={t.clubColoursHint}>
          <Switch
            label={t.clubColours}
            checked={clubColours}
            onChange={(on) => {
              setClubColours(on);
              writeClubColours(on);
            }}
          />
        </SettingRow>
        <SettingRow label={t.goalScores} hint={t.goalScoresHint}>
          <Switch
            label={t.goalScores}
            checked={goalScores}
            onChange={(on) => {
              setGoalScores(on);
              writeGoalScores(on);
            }}
          />
        </SettingRow>
      </DisplayGroup>

      <DisplayGroup id="live-heading" title={t.groupLive}>
        <SettingRow label={t.liveScores} hint={t.liveScoresHint}>
          <Switch
            label={t.liveScores}
            checked={liveScores}
            onChange={(on) => {
              setLiveScores(on);
              writeLiveScores(on);
            }}
          />
        </SettingRow>
        {/* Live tables need the live scores; with those off the switch is locked and faded, the choice kept. */}
        <SettingRow
          label={t.liveTables}
          hint={liveScores ? t.liveTablesHint : `${t.liveTablesHint} · ${t.needsLiveScores}`}
          className={liveScores ? "child" : "child off"}
        >
          <Switch
            label={t.liveTables}
            checked={liveTables}
            disabled={!liveScores}
            onChange={(on) => {
              setLiveTables(on);
              writeLiveTables(on);
            }}
          />
        </SettingRow>
      </DisplayGroup>
    </>
  );
}
