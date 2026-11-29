import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Flag, hasFlag } from "../components/Flag.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import { ZoomControl } from "../components/ZoomControl.js";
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
import { loadSnapshot } from "../lib/snapshot.js";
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
import type { Snapshot, Team } from "../model.js";

/** Settings: a list of sections: display (zoom, columns, days) and which teams are main and secondary. */
export const Route = createFileRoute("/settings")({ component: Settings });

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

function Settings() {
  const { t } = useLang();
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
        <DisplaySection />
        {state.status === "loading" ? <p>{t.loading}</p> : null}
        {state.status === "failed" ? (
          <>
            <p>{t.loadFailed}</p>
            <p className="hint">{t.loadFailedHint}</p>
          </>
        ) : null}
        {state.status === "ready" ? <TeamsSection snapshot={state.snapshot} /> : null}
      </main>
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
    </section>
  );
}

function TeamsSection({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useLang();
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

  const groups = groupTeams(snapshot.teams, snapshot.competitions, snapshot.standings)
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
            {group.competition === undefined ? (
              t.otherTeams
            ) : (
              <>
                {hasFlag(group.competition.flag) ? (
                  <Flag code={group.competition.flag} title={group.competition.name} />
                ) : null}
                {group.competition.name}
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
  const options: Array<{ value: Tier; label: string; text: string }> = [
    { value: "main", label: t.tierMain, text: t.tierMain },
    { value: "secondary", label: t.tierSecondary, text: t.tierSecondary },
    { value: "none", label: t.tierNone, text: "—" },
  ];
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
      <fieldset className="interest" aria-label={t.tierGroup(team.name)}>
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
    </li>
  );
}
