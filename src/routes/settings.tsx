import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Flag, hasFlag } from "../components/Flag.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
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
  setRoundTier,
} from "../lib/roundTiers.js";
import { SETTINGS_TABS, settingsSearch } from "../lib/settingsTabs.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { settingsTeams } from "../lib/teamNames.js";
import {
  clearTeamTiers,
  effectiveTiers,
  groupTeams,
  matchesSearch,
  readTeamTiers,
  saveTeamTiers,
  setTier,
  type TeamTiers,
  type Tier,
  tierOf,
} from "../lib/teamTiers.js";
import { applyTheme, readTheme, THEMES, type Theme } from "../lib/theme.js";
import type { Competition, RoundId, RoundTier, Snapshot, Team } from "../model.js";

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

function TeamsSection({ snapshot }: { snapshot: Snapshot }) {
  const { lang, t } = useLang();
  const [tiers, setTiers] = useState<TeamTiers>(() => effectiveTiers(readTeamTiers(), snapshot));
  const [search, setSearch] = useState("");

  function choose(teamId: string, tier: Tier) {
    const next = setTier(tiers, teamId, tier);
    setTiers(next);
    saveTeamTiers(next);
  }

  function reset() {
    clearTeamTiers();
    setTiers(effectiveTiers(null, snapshot));
  }

  // National teams are named for the language (Espanha, Espanha Sub-21), so search and sorting use that name.
  const teams = settingsTeams(snapshot.teams, lang);
  const groups = groupTeams(teams, snapshot.competitions, snapshot.standings)
    .map((group) => ({
      ...group,
      teams: group.teams.filter((team) => matchesSearch(team, search)),
    }))
    .filter((group) => group.teams.length > 0);

  return (
    <section className="settings-section" aria-labelledby="teams-heading">
      <div className="section-head">
        <h2 id="teams-heading">{t.teamsSection}</h2>
        <span className="counts">
          {t.mainCount(tiers.main.length)} · {t.secondaryCount(tiers.secondary.length)}
        </span>
        <button type="button" className="interest-btn reset-btn" onClick={reset}>
          {t.resetDefaults}
        </button>
      </div>
      <input
        type="search"
        className="team-search"
        placeholder={t.searchTeam}
        aria-label={t.searchTeam}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {groups.length === 0 ? <p className="hint">{t.noTeamsFound}</p> : null}
      {groups.map((group) => (
        <div className="team-group" key={group.key}>
          <h3>
            {group.national === true ? (
              t.nationalTeams
            ) : group.competition === undefined ? (
              t.otherTeams
            ) : (
              <>
                {hasFlag(group.competition.flag) ? (
                  <Flag
                    code={group.competition.flag}
                    title={competitionName(group.competition, lang)}
                  />
                ) : null}
                {competitionName(group.competition, lang)}
              </>
            )}
          </h3>
          <ul>
            {group.teams.map((team) => (
              <TeamRow
                key={team.id}
                team={team}
                tier={tierOf(tiers, team.id)}
                onChoose={(tier) => choose(team.id, tier)}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** The main / secondary / none buttons, for a team or a round; `label` names what it picks for. */
function TierPicker({
  label,
  tier,
  onChoose,
}: {
  label: string;
  tier: Tier;
  onChoose: (tier: Tier) => void;
}) {
  const { t } = useLang();
  const options: Array<{ value: Tier; label: string; text: string }> = [
    { value: "main", label: t.tierMain, text: t.tierMain },
    { value: "secondary", label: t.tierSecondary, text: t.tierSecondary },
    { value: "none", label: t.tierNone, text: "—" },
  ];
  return (
    <fieldset className="interest" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === "none" ? "interest-btn tier-none" : "interest-btn"}
          aria-label={option.label}
          title={option.label}
          aria-pressed={tier === option.value}
          onClick={() => onChoose(option.value)}
        >
          {option.text}
        </button>
      ))}
    </fieldset>
  );
}

function TeamRow({
  team,
  tier,
  onChoose,
}: {
  team: Team;
  tier: Tier;
  onChoose: (tier: Tier) => void;
}) {
  const { t } = useLang();
  return (
    <li className="team-row">
      <span className="team-name">
        {team.crestUrl === undefined ? (
          <span className="crest-gap" />
        ) : (
          <img className="crest" src={team.crestUrl} alt="" width="18" height="18" />
        )}
        {team.name}
      </span>
      <TierPicker label={t.tierGroup(team.name)} tier={tier} onChoose={onChoose} />
    </li>
  );
}

/** none, then secondary, then main, then none again. */
function nextRoundTier(tier: RoundTier | "none"): RoundTier | "none" {
  if (tier === "none") return "secondary";
  if (tier === "secondary") return "main";
  return "none";
}

/** One competition's line: its name, then a chip per round that cycles none, secondary, main. */
function CompetitionRounds({
  competition,
  snapshot,
  tiers,
  onChoose,
}: {
  competition: Competition;
  snapshot: Snapshot;
  tiers: RoundTiers;
  onChoose: (competitionId: string, roundId: RoundId, tier: RoundTier | "none") => void;
}) {
  const { lang, t } = useLang();
  const tierText: Record<RoundTier | "none", string> = {
    main: t.tierMain,
    secondary: t.tierSecondary,
    none: t.tierNone,
  };
  return (
    <li className="round-line">
      <span className="round-comp">{competitionName(competition, lang)}</span>
      <span className="round-chips">
        {offeredRounds(competition, snapshot.phases).map((round) => {
          const tier = roundTierOf(tiers, competition.id, round.id);
          const name = t.phaseName[round.name] ?? round.name;
          return (
            <button
              key={round.id}
              type="button"
              className={`round-chip ${tier}`}
              aria-label={t.roundChip(competitionName(competition, lang), name, tierText[tier])}
              aria-pressed={tier !== "none"}
              onClick={() => onChoose(competition.id, round.id, nextRoundTier(tier))}
            >
              {name}
            </button>
          );
        })}
      </span>
    </li>
  );
}

/** Per cup: which knockout rounds count as main or secondary matches whoever plays. */
function RoundsSection({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useLang();
  const [tiers, setTiers] = useState<RoundTiers>(() =>
    effectiveRoundTiers(readRoundTiers(), snapshot.competitions),
  );

  function choose(competitionId: string, roundId: RoundId, tier: RoundTier | "none") {
    const next = setRoundTier(tiers, competitionId, roundId, tier);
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
        <button type="button" className="interest-btn reset-btn" onClick={reset}>
          {t.resetDefaults}
        </button>
      </div>
      <p className="hint">{t.roundsHint}</p>
      <p className="hint round-legend">
        {t.roundsLegend} <span className="round-chip none">{t.tierNone}</span>
        <span className="round-chip secondary">{t.tierSecondary}</span>
        <span className="round-chip main">{t.tierMain}</span>
      </p>
      {groups.map((group) => {
        const flag = group.flag;
        const country = flag === undefined ? undefined : t.countryName[flag];
        return (
          <div className="team-group" key={group.key}>
            <h3>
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
            </h3>
            <ul>
              {group.competitions.map((competition) => (
                <CompetitionRounds
                  key={competition.id}
                  competition={competition}
                  snapshot={snapshot}
                  tiers={tiers}
                  onChoose={choose}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
