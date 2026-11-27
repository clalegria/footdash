import { createFileRoute } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useState } from "react";
import { Calendar } from "../components/dashboard/Calendar.js";
import { Footer } from "../components/dashboard/Footer.js";
import { Leaders } from "../components/dashboard/Leaders.js";
import { LeagueTable } from "../components/dashboard/LeagueTable.js";
import { InterestRail, ViewRail } from "../components/dashboard/Rail.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import { type InterestFilter, matchDayRange, teamMatches } from "../lib/dashboard.js";
import { readGoalsOpen, saveGoalsOpen } from "../lib/goalsToggle.js";
import { readInterestFilter, saveInterestFilter } from "../lib/interestFilter.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { readCompact, saveCompact } from "../lib/tableMode.js";
import {
  calendarMatches,
  miniColumnCount,
  readOverrides,
  readView,
  saveOverrides,
  saveView,
  splitForView,
  stackMinis,
} from "../lib/tablesView.js";
import { effectiveTiers, readTeamTiers } from "../lib/teamTiers.js";
import type { Competition, Snapshot, TablesView } from "../model.js";

/** Home: the desktop dashboard (tables on top, a 7-day calendar below). */
export const Route = createFileRoute("/")({ component: Dashboard });

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

function Dashboard() {
  const { t } = useLang();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // Fixed at load: the calendar and the freshness ages are measured from this moment.
  const [now] = useState(() => new Date());
  // Which tables the top half shows, and which club competitions the owner moved. Remembered.
  const [view, setView] = useState<TablesView>(readView);
  const [overrides, setOverrides] = useState(readOverrides);
  // Competition id the calendar is filtered to; not remembered.
  const [filterId, setFilterId] = useState<string | null>(null);
  // Team id the calendar is filtered to (one at a time); exclusive with filterId; not remembered.
  const [teamId, setTeamId] = useState<string | null>(null);
  // Matches mode: short tables, no Leaders, more room for the calendar. Remembered.
  // Main/secondary teams chosen on /settings, if any; read once, on mount.
  const [storedTiers] = useState(readTeamTiers);
  const [compact, setCompact] = useState<boolean>(readCompact);

  // Which matches the calendar shows by team interest. Remembered.
  const [interestFilter, setInterestFilter] = useState<InterestFilter>(readInterestFilter);

  function chooseInterest(value: InterestFilter) {
    setInterestFilter(value);
    saveInterestFilter(value);
  }

  // Goal detail of finished matches: all open or all closed (remembered), and the matches
  // flipped from that on their own (not remembered; the rail button clears them).
  const [goalsOpen, setGoalsOpen] = useState<boolean>(readGoalsOpen);
  const [flippedGoals, setFlippedGoals] = useState<ReadonlySet<string>>(new Set());

  function toggleGoals() {
    const next = !goalsOpen;
    setGoalsOpen(next);
    saveGoalsOpen(next);
    setFlippedGoals(new Set());
  }

  function flipGoals(matchId: string) {
    const next = new Set(flippedGoals);
    if (next.has(matchId)) {
      next.delete(matchId);
    } else {
      next.add(matchId);
    }
    setFlippedGoals(next);
  }

  function toggleCompact() {
    const next = !compact;
    setCompact(next);
    saveCompact(next);
  }

  function chooseView(next: TablesView) {
    setView(next);
    saveView(next);
  }

  function moveCompetition(id: string, to: "main" | "secondary") {
    const next = { ...overrides, [id]: to };
    setOverrides(next);
    saveOverrides(next);
    // Its filter button leaves this view, so a filter on it would be stuck on.
    if (filterId === id) setFilterId(null);
  }

  // Escape clears the team filter.
  useEffect(() => {
    if (teamId === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setTeamId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [teamId]);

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

  if (state.status !== "ready") {
    return (
      <div className="app app-message">
        <Header />
        <main className="message">
          {state.status === "loading" ? (
            <p>{t.loading}</p>
          ) : (
            <>
              <p>{t.loadFailed}</p>
              <p className="hint">{t.loadFailedHint}</p>
            </>
          )}
        </main>
      </div>
    );
  }

  const snapshot = state.snapshot;
  const tiers = effectiveTiers(storedTiers, snapshot);
  const chosenTeamIds = [...tiers.main, ...tiers.secondary];
  // A chosen team shows all its matches, ignoring the secondary-view rule.
  const shownMatches =
    teamId === null
      ? calendarMatches(snapshot.matches, snapshot.competitions, overrides, chosenTeamIds, filterId)
      : teamMatches(snapshot.matches, teamId);
  const teams = new Map(snapshot.teams.map((team) => [team.id, team]));
  const split = splitForView(snapshot.competitions, overrides, view);
  const fullColumns = split.full;
  const miniColumns = stackMinis(
    split.minis,
    miniColumnCount(fullColumns.length, split.minis.length),
  );
  const columnCount = fullColumns.length + miniColumns.length;
  // The calendar's arrows stop at the snapshot's own first and last day, before any filter.
  const dayRange = matchDayRange(snapshot.matches);
  // A CSS variable rather than gridTemplateColumns itself, so the narrow-screen media
  // queries in index.css can still override the column count.
  const leaguesStyle = { "--cols": Math.max(1, columnCount) } as CSSProperties;
  // The other view a competition can be moved to; national ones cannot be moved.
  const moveTarget = view === "main" ? "secondary" : view === "secondary" ? "main" : undefined;

  function standingsOf(competition: Competition) {
    return snapshot.standings.filter((s) => s.competitionId === competition.id);
  }

  function toggleFilterOf(competition: Competition) {
    setFilterId(filterId === competition.id ? null : competition.id);
    setTeamId(null);
  }

  function toggleTeam(id: string) {
    setTeamId(teamId === id ? null : id);
    setFilterId(null);
  }

  const chosenTeam = teamId === null ? undefined : teams.get(teamId);
  // The team and competition filters are exclusive, so at most one chip shows.
  const chosenCompetition =
    teamId !== null || filterId === null
      ? undefined
      : snapshot.competitions.find((c) => c.id === filterId);

  return (
    <div className="app dash">
      <Header generatedUtc={snapshot.generatedUtc} />
      <ViewRail value={view} onChange={chooseView} />
      <main className={compact ? "leagues compact" : "leagues"} style={leaguesStyle}>
        {view === "national" && columnCount === 0 ? (
          <p className="empty-view">{t.nationalSoon}</p>
        ) : null}
        {fullColumns.map((competition) => (
          <section
            className={competition.flag === "eu" ? "lg eu" : "lg"}
            key={competition.id}
            aria-label={competition.name}
          >
            <LeagueTable
              competition={competition}
              rows={standingsOf(competition)}
              teams={teams}
              filtered={filterId === competition.id}
              compact={compact}
              onToggleFilter={() => toggleFilterOf(competition)}
              selectedTeamId={teamId}
              onSelectTeam={toggleTeam}
              moveTo={moveTarget}
              onMove={() =>
                moveTarget === undefined ? undefined : moveCompetition(competition.id, moveTarget)
              }
            />
            {compact ? null : (
              <Leaders
                leaders={snapshot.leaders.find((l) => l.competitionId === competition.id)}
                teams={teams}
              />
            )}
          </section>
        ))}
        {miniColumns.map((stack) => (
          <div className="lg-stack" key={stack.map((c) => c.id).join("+")}>
            {stack.map((competition) => (
              <section className="lg" key={competition.id} aria-label={competition.name}>
                <LeagueTable
                  competition={competition}
                  rows={standingsOf(competition)}
                  teams={teams}
                  filtered={filterId === competition.id}
                  compact={true}
                  onToggleFilter={() => toggleFilterOf(competition)}
                  selectedTeamId={teamId}
                  onSelectTeam={toggleTeam}
                  moveTo={moveTarget}
                  onMove={() =>
                    moveTarget === undefined
                      ? undefined
                      : moveCompetition(competition.id, moveTarget)
                  }
                />
                {compact ? null : (
                  <Leaders
                    leaders={snapshot.leaders.find((l) => l.competitionId === competition.id)}
                    teams={teams}
                    limit={1}
                  />
                )}
              </section>
            ))}
          </div>
        ))}
      </main>
      <button type="button" className="split" onClick={toggleCompact}>
        <span className="split-label">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={compact ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6"} />
          </svg>
          {compact ? t.fullTables : t.moreRoomForMatches}
        </span>
      </button>
      {teamId === null ? null : (
        <button
          type="button"
          className="team-chip"
          aria-label={t.clearTeamFilter}
          title={t.clearTeamFilter}
          onClick={() => setTeamId(null)}
        >
          {chosenTeam?.shortName ?? teamId}
          <span aria-hidden="true">{" ✕"}</span>
        </button>
      )}
      {chosenCompetition === undefined ? null : (
        <button
          type="button"
          className="team-chip"
          aria-label={t.clearFilter}
          title={t.clearFilter}
          onClick={() => setFilterId(null)}
        >
          {chosenCompetition.name}
          <span aria-hidden="true">{" ✕"}</span>
        </button>
      )}
      <InterestRail
        value={interestFilter}
        onChange={chooseInterest}
        goalsOpen={goalsOpen}
        onToggleGoals={toggleGoals}
      />
      <div className="lower">
        <Calendar
          matches={shownMatches}
          competitions={snapshot.competitions}
          teams={snapshot.teams}
          favourites={tiers.main}
          follow={tiers.secondary}
          now={now}
          competitionFilter={teamId === null ? filterId : null}
          interestFilter={teamId === null ? interestFilter : "all"}
          dayRange={dayRange}
          goalsOpen={goalsOpen}
          flippedGoals={flippedGoals}
          onFlipGoals={flipGoals}
        />
      </div>
      <Footer sources={snapshot.sources} generatedUtc={snapshot.generatedUtc} now={now} />
    </div>
  );
}
