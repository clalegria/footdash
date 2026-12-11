import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Flag, hasFlag } from "../components/Flag.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import { ResetButton, TeamsSection } from "../components/settings/TeamsSection.js";
import { ZoomControl } from "../components/ZoomControl.js";
import { readClubColours, writeClubColours } from "../lib/clubColourSetting.js";
import { competitionName } from "../lib/competitionName.js";
import {
  CALENDAR_DAYS_MAX,
  CALENDAR_DAYS_MIN,
  readCalendarDays,
  readTopColumns,
  saveCalendarDays,
  saveTopColumns,
  TOP_COLUMNS_MAX,
  TOP_COLUMNS_MIN,
} from "../lib/layout.js";
import {
  readLiveScores,
  readLiveTables,
  writeLiveScores,
  writeLiveTables,
} from "../lib/liveSetting.js";
import {
  clearRoundTiers,
  effectiveRoundTiers,
  groupOfferedCompetitions,
  offeredCompetitions,
  offeredRounds,
  type RoundTiers,
  readRoundTiers,
  roundTierOf,
  saveRoundTiers,
  setOnlyRoundTier,
  setRoundThreshold,
} from "../lib/roundTiers.js";
import { SETTINGS_TABS, settingsSearch } from "../lib/settingsTabs.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { applyTheme, readTheme, THEMES, type Theme } from "../lib/theme.js";
import type { Competition, Round, RoundId, RoundTier, Snapshot } from "../model.js";

/** `/settings?tab=teams`: tabs for display (zoom, columns, days, theme), which teams and which cup rounds are main and secondary. */
export const Route = createFileRoute("/settings")({
  validateSearch: settingsSearch,
  component: Settings,
});

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

function Settings() {
  const { t } = useLang();
  const { tab } = Route.useSearch();
  const current = tab ?? "display";
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    loadSnapshot().then(
      (snapshot) => {
        if (!cancelled) setState({ status: "ready", snapshot });
      },
      () => {
        if (!cancelled) setState({ status: "failed" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="app settings-page">
      <Header />
      <main className="settings">
        <div className="settings-top">
          <h1>{t.settings}</h1>
        </div>
        <nav className="about-tabs" aria-label={t.settingsTabsLabel}>
          {SETTINGS_TABS.map((one) => (
            <Link
              key={one}
              to="/settings"
              search={{ tab: one }}
              className="about-tab"
              aria-current={one === current ? "page" : undefined}
            >
              {t.settingsTabs[one]}
            </Link>
          ))}
        </nav>
        {current === "display" ? <DisplaySection /> : null}
        {current !== "display" && state.status === "loading" ? <p>{t.loading}</p> : null}
        {current !== "display" && state.status === "failed" ? (
          <>
            <p>{t.loadFailed}</p>
            <p className="hint">{t.loadFailedHint}</p>
          </>
        ) : null}
        {current === "teams" && state.status === "ready" ? (
          <TeamsSection snapshot={state.snapshot} />
        ) : null}
        {current === "rounds" && state.status === "ready" ? (
          <RoundsSection snapshot={state.snapshot} />
        ) : null}
      </main>
      <Footer />
    </div>
  );
}

/** A row of buttons for choosing a whole number from min to max; the current one is pressed. */
function NumberChoice({
  label,
  min,
  max,
  value,
  onChoose,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChoose: (value: number) => void;
}) {
  const options = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <fieldset className="interest" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className="interest-btn"
          aria-pressed={value === option}
          onClick={() => onChoose(option)}
        >
          {option}
        </button>
      ))}
    </fieldset>
  );
}

/** Zoom, table columns and calendar days; per computer, needs no data. */
function DisplaySection() {
  const { t } = useLang();
  const [topColumns, setTopColumns] = useState(readTopColumns);
  const [calendarDays, setCalendarDays] = useState(readCalendarDays);
  const [clubColours, setClubColours] = useState(readClubColours);
  const [liveScores, setLiveScores] = useState(readLiveScores);
  const [liveTables, setLiveTables] = useState(readLiveTables);
  const [theme, setTheme] = useState<Theme>(readTheme);
  const themeLabels: Record<Theme, string> = {
    light: t.themeLight,
    dark: t.themeDark,
    dim: t.themeDim,
    blue: t.themeBlue,
    sand: t.themeSand,
  };

  return (
    <section className="settings-section" aria-labelledby="display-heading">
      <div className="section-head">
        <h2 id="display-heading">{t.displaySection}</h2>
      </div>
      <div className="setting-row">
        <span>{t.zoom}</span>
        <ZoomControl />
      </div>
      <div className="setting-row">
        <span>{t.topColumns}</span>
        <NumberChoice
          label={t.topColumns}
          min={TOP_COLUMNS_MIN}
          max={TOP_COLUMNS_MAX}
          value={topColumns}
          onChoose={(value) => {
            setTopColumns(value);
            saveTopColumns(value);
          }}
        />
      </div>
      <p className="hint">{t.topColumnsHint}</p>
      <div className="setting-row">
        <span>{t.calendarDays}</span>
        <NumberChoice
          label={t.calendarDays}
          min={CALENDAR_DAYS_MIN}
          max={CALENDAR_DAYS_MAX}
          value={calendarDays}
          onChoose={(value) => {
            setCalendarDays(value);
            saveCalendarDays(value);
          }}
        />
      </div>
      <div className="setting-row">
        <span>{t.clubColours}</span>
        <fieldset className="interest" aria-label={t.clubColours}>
          <button
            type="button"
            className="interest-btn"
            aria-pressed={clubColours}
            onClick={() => {
              setClubColours(true);
              writeClubColours(true);
            }}
          >
            {t.on}
          </button>
          <button
            type="button"
            className="interest-btn"
            aria-pressed={!clubColours}
            onClick={() => {
              setClubColours(false);
              writeClubColours(false);
            }}
          >
            {t.off}
          </button>
        </fieldset>
      </div>
      <p className="hint">{t.clubColoursHint}</p>
      <div className="setting-row">
        <span>{t.liveScores}</span>
        <fieldset className="interest" aria-label={t.liveScores}>
          <button
            type="button"
            className="interest-btn"
            aria-pressed={liveScores}
            onClick={() => {
              setLiveScores(true);
              writeLiveScores(true);
            }}
          >
            {t.on}
          </button>
          <button
            type="button"
            className="interest-btn"
            aria-pressed={!liveScores}
            onClick={() => {
              setLiveScores(false);
              writeLiveScores(false);
            }}
          >
            {t.off}
          </button>
        </fieldset>
      </div>
      <p className="hint">{t.liveScoresHint}</p>
      <div className="setting-row">
        <span>{t.liveTables}</span>
        {/* Live tables need the live scores; with those off the buttons are locked, the choice kept. */}
        <fieldset className="interest" aria-label={t.liveTables} disabled={!liveScores}>
          <button
            type="button"
            className="interest-btn"
            aria-pressed={liveTables}
            onClick={() => {
              setLiveTables(true);
              writeLiveTables(true);
            }}
          >
            {t.on}
          </button>
          <button
            type="button"
            className="interest-btn"
            aria-pressed={!liveTables}
            onClick={() => {
              setLiveTables(false);
              writeLiveTables(false);
            }}
          >
            {t.off}
          </button>
        </fieldset>
      </div>
      <p className="hint">{t.liveTablesHint}</p>
      <div className="setting-row">
        <span>{t.theme}</span>
        <fieldset className="interest" aria-label={t.theme}>
          {THEMES.map((id) => (
            <button
              key={id}
              type="button"
              className="interest-btn"
              aria-pressed={theme === id}
              onClick={() => {
                setTheme(id);
                applyTheme(id);
              }}
            >
              {themeLabels[id]}
            </button>
          ))}
        </fieldset>
      </div>
    </section>
  );
}

/** One select of a competition line: "off", then the offered rounds; the choice is a round id or null. */
function ThresholdSelect({
  label,
  competition,
  rounds,
  value,
  onChoose,
}: {
  label: string;
  competition: Competition;
  rounds: Round[];
  value: RoundId | undefined;
  onChoose: (roundId: RoundId | null) => void;
}) {
  const { lang, t } = useLang();
  // A threshold the competition does not offer reads as off.
  const shown = rounds.some((round) => round.id === value) ? value : undefined;
  return (
    <label className="round-pick">
      <span>{label}</span>
      <select
        className="round-select"
        aria-label={`${competitionName(competition, lang)}: ${label}`}
        value={shown ?? ""}
        onChange={(event) => onChoose(event.target.value === "" ? null : event.target.value)}
      >
        <option value="">{t.roundOff}</option>
        {rounds.map((round) => (
          <option key={round.id} value={round.id}>
            {t.phaseName[round.name] ?? round.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** One competition's line: its name, then two selects (secondary from, main from); one control when it has a single round. */
function CompetitionRounds({
  competition,
  snapshot,
  tiers,
  onThreshold,
  onOnly,
}: {
  competition: Competition;
  snapshot: Snapshot;
  tiers: RoundTiers;
  onThreshold: (
    competitionId: string,
    which: "secondaryFrom" | "mainFrom",
    roundId: RoundId | null,
  ) => void;
  onOnly: (competitionId: string, roundId: RoundId, tier: RoundTier | "none") => void;
}) {
  const { lang, t } = useLang();
  const rounds = offeredRounds(competition, snapshot.phases);
  const only = rounds.length === 1 ? rounds[0] : undefined;
  const thresholds = tiers[competition.id];
  const tierText: Record<RoundTier | "none", string> = {
    main: t.tierMain,
    secondary: t.tierSecondary,
    none: t.tierNone,
  };
  return (
    <li className="round-line">
      <span className="round-comp">{competitionName(competition, lang)}</span>
      {only !== undefined ? (
        <fieldset className="interest" aria-label={competitionName(competition, lang)}>
          {(["none", "secondary", "main"] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              className="interest-btn"
              aria-pressed={roundTierOf(tiers, competition, snapshot.phases, only.id) === tier}
              onClick={() => onOnly(competition.id, only.id, tier)}
            >
              {tierText[tier]}
            </button>
          ))}
        </fieldset>
      ) : (
        <span className="round-picks">
          <ThresholdSelect
            label={t.roundSecondaryFrom}
            competition={competition}
            rounds={rounds}
            value={thresholds?.secondaryFrom}
            onChoose={(roundId) => onThreshold(competition.id, "secondaryFrom", roundId)}
          />
          <ThresholdSelect
            label={t.roundMainFrom}
            competition={competition}
            rounds={rounds}
            value={thresholds?.mainFrom}
            onChoose={(roundId) => onThreshold(competition.id, "mainFrom", roundId)}
          />
        </span>
      )}
    </li>
  );
}

/** Per cup: which knockout rounds count as main or secondary matches whoever plays. */
function RoundsSection({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useLang();
  const [tiers, setTiers] = useState<RoundTiers>(() =>
    effectiveRoundTiers(
      readRoundTiers(snapshot.competitions, snapshot.phases),
      snapshot.competitions,
    ),
  );

  function changeThreshold(
    competitionId: string,
    which: "secondaryFrom" | "mainFrom",
    roundId: RoundId | null,
  ) {
    const next = setRoundThreshold(tiers, competitionId, which, roundId);
    setTiers(next);
    saveRoundTiers(next);
  }

  function changeOnly(competitionId: string, roundId: RoundId, tier: RoundTier | "none") {
    const next = setOnlyRoundTier(tiers, competitionId, roundId, tier);
    setTiers(next);
    saveRoundTiers(next);
  }

  function reset() {
    clearRoundTiers();
    setTiers(effectiveRoundTiers(null, snapshot.competitions));
  }

  const competitions = offeredCompetitions(snapshot.competitions, snapshot.phases);
  if (competitions.length === 0) {
    return null;
  }
  const groups = groupOfferedCompetitions(competitions, snapshot.competitions);

  return (
    <section className="settings-section" aria-labelledby="rounds-heading">
      <div className="section-head">
        <h2 id="rounds-heading">{t.roundsSection}</h2>
        <span className="head-reset">
          <ResetButton onReset={reset} />
        </span>
      </div>
      <p className="hint">{t.roundsHint}</p>
      {groups.map((group) => {
        const flag = group.flag;
        const country = flag === undefined ? undefined : t.countryName[flag];
        return (
          <details className="team-group" key={group.key}>
            <summary>
              {group.kind === "uefa" ? t.groupUefa : null}
              {group.kind === "conmebol" ? t.groupConmebol : null}
              {group.kind === "other" ? t.groupOther : null}
              {group.kind === "national" ? t.groupNational : null}
              {group.kind === "host" ? (
                <>
                  {flag !== undefined && hasFlag(flag) ? (
                    <Flag code={flag} title={country ?? flag} />
                  ) : null}
                  {country ?? flag}
                </>
              ) : null}
            </summary>
            <ul>
              {group.competitions.map((competition) => (
                <CompetitionRounds
                  key={competition.id}
                  competition={competition}
                  snapshot={snapshot}
                  tiers={tiers}
                  onThreshold={changeThreshold}
                  onOnly={changeOnly}
                />
              ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
