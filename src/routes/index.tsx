import { createFileRoute } from "@tanstack/react-router";
import { type CSSProperties, Fragment, useEffect, useRef, useState } from "react";
import { buildLookups, Calendar, PhoneCalendar } from "../components/dashboard/Calendar.js";
import type { ExpandExtra } from "../components/dashboard/ExpandDialog.js";
import { FeedsMessage, feedCards, useFeeds } from "../components/dashboard/FeedsView.js";
import { Leaders } from "../components/dashboard/Leaders.js";
import { LeaguePager } from "../components/dashboard/LeaguePager.js";
import { LeagueTable } from "../components/dashboard/LeagueTable.js";
import { NationalLine } from "../components/dashboard/NationalLine.js";
import { InterestRail, ViewRail } from "../components/dashboard/Rail.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import { pickedProps } from "../lib/clubColour.js";
import { readClubColours } from "../lib/clubColourSetting.js";
import { competitionName } from "../lib/competitionName.js";
import { type HostedCup, hostedCups } from "../lib/cups.js";
import {
  freshnessWarning,
  type InterestFilter,
  matchDayRange,
  teamMatches,
} from "../lib/dashboard.js";
import { isEuropeanFlag } from "../lib/flags.js";
import { readGoalsOpen, saveGoalsOpen } from "../lib/goalsToggle.js";
import { readInterestFilter, saveInterestFilter } from "../lib/interestFilter.js";
import { readCalendarDays, readTopColumns } from "../lib/layout.js";
import { readLiveScores, readLiveTables } from "../lib/liveSetting.js";
import { phasesOf } from "../lib/phases.js";
import {
  effectiveRoundTiers,
  type RoundTiers,
  readRoundTiers,
  roundMatches,
} from "../lib/roundTiers.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { readCompact, saveCompact } from "../lib/tableMode.js";
import {
  calendarMatches,
  type DashView,
  LINES_PER_COLUMN,
  LINES_PER_COLUMN_COMPACT,
  lineColumnCount,
  MAX_MAIN,
  MIN_MAIN,
  mainCount,
  miniColumnCount,
  orderCompetitions,
  orderForMoveToMain,
  readOrder,
  readOverrides,
  readView,
  saveOrder,
  saveOverrides,
  saveView,
  splitForView,
  stackMinis,
  swapInOrder,
} from "../lib/tablesView.js";
import { localiseTeams } from "../lib/teamNames.js";
import { effectiveTiers, readTeamTiers } from "../lib/teamTiers.js";
import { formatUpdated } from "../lib/time.js";
import { useIsPhone } from "../lib/useIsPhone.js";
import {
  applyLiveCheck,
  type LiveCheck,
  liveTargets,
  readRecentLiveCheck,
  runLiveCheck,
} from "../live/index.js";
import { liveStandings } from "../live/table.js";
import type { Competition, Snapshot, TablesView, Team } from "../model.js";

/** Home: the desktop dashboard (tables on top, the day calendar below). */
export const Route = createFileRoute("/")({ component: Dashboard });

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

type LiveState = { status: "idle" } | { status: "loading" } | { status: "done"; check: LiveCheck };

/** A league card's classes: continental competitions get their own header colour. */
function cardClass(flag: string | undefined): string {
  if (isEuropeanFlag(flag)) return "lg eu";
  if (flag === "conmebol") return "lg sa";
  return "lg";
}

function Dashboard() {
  const { lang, t } = useLang();
  const isPhone = useIsPhone();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // The live check: idle (nothing in play, or not started), running, or done.
  const [live, setLive] = useState<LiveState>({ status: "idle" });
  // The calendar and the freshness warning are measured from this moment; it ticks each
  // minute so an open tab moves the "now" marker and flips kicked-off matches to live.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  // Which tables the top half shows, and which club competitions the owner moved. Remembered.
  const [view, setView] = useState<DashView>(readView);
  // The feeds are fetched the first time their view is shown.
  const feedsState = useFeeds(view === "feeds");
  const [overrides, setOverrides] = useState(readOverrides);
  // The owner's left-to-right order of competitions (ids). Remembered.
  const [order, setOrder] = useState<string[]>(readOrder);
  // Competition id the calendar is filtered to; not remembered.
  const [filterId, setFilterId] = useState<string | null>(null);
  // Team id the calendar is filtered to (one at a time); exclusive with filterId; not remembered.
  const [teamId, setTeamId] = useState<string | null>(null);
  // Matches mode: short tables, no Leaders, more room for the calendar. Remembered.
  // Main/secondary teams chosen on /settings, if any; read once, on mount.
  const [storedTiers] = useState(readTeamTiers);
  // The stored round thresholds need the snapshot (to convert an older choice), so they are read once, on first use below.
  const storedRoundTiers = useRef<RoundTiers | null | undefined>(undefined);
  const [compact, setCompact] = useState<boolean>(readCompact);
  // Table columns and calendar days chosen on /settings; read once, on mount (settings is
  // another route, so the dashboard remounts when the owner comes back).
  const [topColumns] = useState(readTopColumns);
  const [calendarDays] = useState(readCalendarDays);
  // Club colours on or off, chosen on /settings; read once, on mount.
  const [clubColours] = useState(readClubColours);
  // Live scores and live tables on or off, chosen on /settings; read once, on mount.
  const [liveScores] = useState(readLiveScores);
  const [liveTables] = useState(readLiveTables);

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

  function chooseView(next: DashView) {
    setView(next);
    saveView(next);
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

  // Once the snapshot is on screen, look for matches in play now: use a check made in the
  // last few minutes, else run one. Once per page load; there is no timer.
  useEffect(() => {
    if (state.status !== "ready" || !liveScores) return;
    const snapshot = state.snapshot;
    const when = new Date();
    if (liveTargets(snapshot, when).length === 0) return;
    const recent = readRecentLiveCheck(snapshot, when);
    if (recent !== null) {
      setLive({ status: "done", check: recent });
      return;
    }
    let cancelled = false;
    setLive({ status: "loading" });
    runLiveCheck(snapshot, when).then((check) => {
      if (!cancelled) setLive({ status: "done", check });
    });
    return () => {
      cancelled = true;
    };
  }, [state, liveScores]);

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

  // The snapshot, with the live check laid over it once that has arrived, and the live
  // results added to the tables if that is on (they are worked out from the raw snapshot).
  const snapshot: Snapshot =
    live.status === "done"
      ? {
          ...applyLiveCheck(state.snapshot, live.check),
          standings: liveTables
            ? liveStandings(state.snapshot, live.check)
            : state.snapshot.standings,
        }
      : state.snapshot;
  const tiers = effectiveTiers(storedTiers, snapshot);
  const chosenTeamIds = [...tiers.main, ...tiers.secondary];
  // Rounds the owner counts as main or secondary; their matches skip the secondary-view rule.
  if (storedRoundTiers.current === undefined) {
    storedRoundTiers.current = readRoundTiers(snapshot.competitions, snapshot.phases);
  }
  const rounds = roundMatches(
    snapshot.competitions,
    snapshot.phases,
    snapshot.matches,
    effectiveRoundTiers(storedRoundTiers.current, snapshot.competitions),
  );
  const roundMatchIds = new Set([...rounds.main, ...rounds.secondary]);
  // A chosen team shows all its matches, ignoring the secondary-view rule.
  const shownMatches =
    teamId === null
      ? calendarMatches(
          snapshot.matches,
          snapshot.competitions,
          overrides,
          chosenTeamIds,
          filterId,
          roundMatchIds,
        )
      : teamMatches(snapshot.matches, teamId);
  // A chosen competition or team shows all its matches, whatever the interest filter says.
  const interestOverridden = teamId !== null || filterId !== null;
  // With colours off every team loses its colour, so each helper falls back to the plain look.
  // National teams take their Portuguese name here (localiseTeams), the one place names are set.
  const namedTeams = localiseTeams(snapshot.teams, lang);
  const shownTeams: Team[] = clubColours
    ? namedTeams
    : namedTeams.map(({ colour: _colour, ...team }) => team);
  const teams = new Map(shownTeams.map((team) => [team.id, team]));
  // The expand popup's matches tab builds the calendar's lines with no club picked.
  const popupLookups = buildLookups({
    competitions: snapshot.competitions,
    teams: shownTeams,
    favourites: tiers.main,
    follow: tiers.secondary,
    rounds,
    selectedTeamId: null,
  });
  // Config order, with the saved order of the owner applied on top.
  const orderedCompetitions = orderCompetitions(snapshot.competitions, order);
  // The national view ignores the saved order: its groups follow the snapshot's (config) order.
  // The feeds view shows no competition columns; its split is never drawn.
  const tablesView: TablesView = view === "feeds" ? "main" : view;
  const split = splitForView(
    tablesView === "national" ? snapshot.competitions : orderedCompetitions,
    overrides,
    tablesView,
    topColumns,
  );
  const inMain = mainCount(snapshot.competitions, overrides);
  const fullColumns = split.full;
  const miniColumns = stackMinis(
    split.minis,
    miniColumnCount(fullColumns.length, split.minis.length, topColumns),
  );
  // On a phone the minis stack two to a page, whatever the columns setting says; in
  // matches mode one, since two would not fit even their leader rows.
  const phoneMiniPages = stackMinis(
    split.minis,
    compact ? split.minis.length : Math.ceil(split.minis.length / 2),
  );
  // The national view's inactive competitions: lines, dealt into as few columns as fit them,
  // the senior ones and the age-group ones each in their own columns.
  const perColumn = compact ? LINES_PER_COLUMN_COMPACT : LINES_PER_COLUMN;
  const lineColumns = stackMinis(split.lines, lineColumnCount(split.lines.length, perColumn));
  const ageGroupColumns = split.ageGroupFull;
  const ageGroupLineColumns = stackMinis(
    split.ageGroupLines,
    lineColumnCount(split.ageGroupLines.length, perColumn),
  );
  const allLineColumns = lineColumns.length + ageGroupLineColumns.length;
  const columnCount =
    fullColumns.length +
    miniColumns.length +
    lineColumns.length +
    ageGroupColumns.length +
    ageGroupLineColumns.length;
  // Main competitions that did not fit in the main view and show first in secondary.
  const overflowIds = new Set(view === "secondary" ? split.overflow.map((c) => c.id) : []);
  // The calendar's arrows stop at the snapshot's own first and last day, before any filter.
  const dayRange = matchDayRange(snapshot.matches);
  // CSS variables rather than gridTemplateColumns itself, so the narrow-screen media
  // queries in index.css can still override the column count. --cols is the columns drawn;
  // --fit is how many of them share the width, the rest run off to the right (scroll).
  const leaguesStyle = {
    "--cols": Math.max(1, columnCount),
    // Lines never stretch over the whole width: they keep an ordinary column's width.
    "--fit": Math.max(1, allLineColumns > 0 ? topColumns : Math.min(topColumns, columnCount)),
  } as CSSProperties;
  const leaguesClass = ["leagues"];
  if (compact) leaguesClass.push("compact");
  if (columnCount > topColumns) leaguesClass.push("scroll");
  if (fullColumns.length + ageGroupColumns.length > 0 && miniColumns.length + allLineColumns > 0) {
    leaguesClass.push("has-full");
  }
  // The other view a competition can be moved to; national ones cannot be moved.
  const moveTarget = view === "main" ? "secondary" : view === "secondary" ? "main" : undefined;

  function moveCompetition(id: string, to: "main" | "secondary") {
    // Main holds between MIN_MAIN and MAX_MAIN competitions.
    if (to === "main" && inMain >= MAX_MAIN) return;
    if (to === "secondary" && inMain <= MIN_MAIN) return;
    // Main already fills its columns: the moved one becomes the last column shown, and the
    // one that was last drops into overflow.
    if (to === "main" && inMain >= topColumns) {
      const nextOrder = orderForMoveToMain(orderedCompetitions, overrides, id, topColumns);
      setOrder(nextOrder);
      saveOrder(nextOrder);
    }
    const next = { ...overrides, [id]: to };
    setOverrides(next);
    saveOverrides(next);
    // Its filter button leaves this view, so a filter on it would be stuck on.
    if (filterId === id) setFilterId(null);
  }

  // Swaps a competition with its neighbour in the same displayed group.
  function swapWith(neighbour: Competition, competition: Competition) {
    const next = swapInOrder(orderedCompetitions, competition.id, neighbour.id);
    setOrder(next);
    saveOrder(next);
  }

  // The left and right handlers for the competition at index of group; none at an end.
  // Overflow always shows first, so its cards only swap among themselves, and the rest likewise.
  function reorderWithin(shown: Competition[], competition: Competition) {
    // The national view's order is fixed by config: no arrows.
    if (view === "national") return {};
    const overflowed = overflowIds.has(competition.id);
    const group = shown.filter((c) => overflowIds.has(c.id) === overflowed);
    return reorderHandlers(group, group.indexOf(competition));
  }

  function reorderHandlers(group: Competition[], index: number) {
    const competition = group[index];
    const left = group[index - 1];
    const right = group[index + 1];
    return {
      onMoveLeft:
        competition === undefined || left === undefined
          ? undefined
          : () => swapWith(left, competition),
      onMoveRight:
        competition === undefined || right === undefined
          ? undefined
          : () => swapWith(right, competition),
    };
  }

  // The move button is off when main is full (moving up) or would be empty (moving down).
  const moveDisabled = view === "secondary" ? inMain >= MAX_MAIN : inMain <= MIN_MAIN;

  function standingsOf(competition: Competition) {
    return snapshot.standings.filter((s) => s.competitionId === competition.id);
  }

  // The domestic cups a full league card can switch to, with their phases and standings.
  function cupsOf(host: Competition): HostedCup[] {
    return hostedCups(snapshot.competitions, host.id).map((cup) => ({
      competition: cup,
      phases: phasesOf(snapshot.phases, cup.id),
      rows: standingsOf(cup),
    }));
  }

  // What a league's expand popup shows besides its table.
  function expandOf(competition: Competition): ExpandExtra {
    return {
      leaders: snapshot.leaders.find((l) => l.competitionId === competition.id),
      matches: snapshot.matches.filter((m) => m.competitionId === competition.id),
      lookups: popupLookups,
      now,
      goalsOpen,
    };
  }

  function toggleFilterOf(competitionId: string) {
    setFilterId(filterId === competitionId ? null : competitionId);
    setTeamId(null);
  }

  function toggleTeam(id: string) {
    setTeamId(teamId === id ? null : id);
    setFilterId(null);
  }

  // One full competition: its table and, outside matches mode, its leaders.
  function fullCard(competition: Competition) {
    return (
      <section
        className={cardClass(competition.flag)}
        key={competition.id}
        aria-label={competitionName(competition, lang)}
        // The league's team count: its cup view fills the table's height (index.css).
        style={
          standingsOf(competition).length === 0
            ? undefined
            : ({ "--league-rows": standingsOf(competition).length } as CSSProperties)
        }
      >
        <LeagueTable
          competition={competition}
          rows={standingsOf(competition)}
          phases={phasesOf(snapshot.phases, competition.id)}
          cups={cupsOf(competition)}
          expand={expandOf(competition)}
          teams={teams}
          filterId={filterId}
          compact={compact}
          onToggleFilter={toggleFilterOf}
          selectedTeamId={teamId}
          onSelectTeam={toggleTeam}
          moveTo={moveTarget}
          moveDisabled={moveDisabled || overflowIds.has(competition.id)}
          moveReason={overflowIds.has(competition.id) ? t.mainColumns(topColumns) : undefined}
          {...reorderWithin(fullColumns, competition)}
          onMove={() =>
            moveTarget === undefined ? undefined : moveCompetition(competition.id, moveTarget)
          }
          footer={
            compact ? null : (
              <Leaders
                leaders={snapshot.leaders.find((l) => l.competitionId === competition.id)}
                teams={teams}
              />
            )
          }
        />
      </section>
    );
  }

  // A stack of mini competitions: a desktop column, or two to a phone page.
  function miniStack(stack: Competition[]) {
    return (
      <div className="lg-stack" key={stack.map((c) => c.id).join("+")}>
        {stack.map((competition) => (
          <section
            className={cardClass(competition.flag)}
            key={competition.id}
            aria-label={competitionName(competition, lang)}
          >
            <LeagueTable
              competition={competition}
              rows={standingsOf(competition)}
              phases={phasesOf(snapshot.phases, competition.id)}
              cups={cupsOf(competition)}
              expand={expandOf(competition)}
              teams={teams}
              filterId={filterId}
              compact={true}
              onToggleFilter={toggleFilterOf}
              selectedTeamId={teamId}
              onSelectTeam={toggleTeam}
              moveTo={moveTarget}
              moveDisabled={moveDisabled || overflowIds.has(competition.id)}
              moveReason={overflowIds.has(competition.id) ? t.mainColumns(topColumns) : undefined}
              {...reorderWithin(split.minis, competition)}
              onMove={() =>
                moveTarget === undefined ? undefined : moveCompetition(competition.id, moveTarget)
              }
              // Like a full card's scorers: hidden while the card shows a cup.
              footer={
                compact ? null : (
                  <Leaders
                    leaders={snapshot.leaders.find((l) => l.competitionId === competition.id)}
                    teams={teams}
                    limit={1}
                  />
                )
              }
            />
          </section>
        ))}
      </div>
    );
  }

  // A stack of lines: a desktop column, or all of them on one phone page.
  function lineStack(stack: Competition[]) {
    return (
      <div className="lg-stack nat-stack" key={stack.map((c) => c.id).join("+")}>
        {stack.map((competition) => (
          <NationalLine
            key={competition.id}
            competition={competition}
            rows={standingsOf(competition)}
            phases={phasesOf(snapshot.phases, competition.id)}
            teams={teams}
            expand={expandOf(competition)}
          />
        ))}
      </div>
    );
  }

  // The phone's top half: a page per full competition, then the stacked minis, then the lines;
  // in the national view the age-group full cards and lines follow the senior ones.
  const competitionPages = [
    ...fullColumns.map((competition) => ({ key: competition.id, node: fullCard(competition) })),
    ...phoneMiniPages.map((stack) => ({
      key: stack.map((c) => c.id).join("+"),
      node: miniStack(stack),
    })),
    ...(split.lines.length === 0 ? [] : [{ key: "lines", node: lineStack(split.lines) }]),
    ...ageGroupColumns.map((competition) => ({
      key: competition.id,
      node: fullCard(competition),
    })),
    ...(split.ageGroupLines.length === 0
      ? []
      : [{ key: "age-group-lines", node: lineStack(split.ageGroupLines) }]),
  ];

  const phonePages =
    view === "feeds"
      ? feedsState.status === "ready"
        ? feedCards(feedsState.feeds, now)
        : []
      : competitionPages;

  const calendarProps = {
    matches: shownMatches,
    competitions: snapshot.competitions,
    teams: shownTeams,
    rounds,
    favourites: tiers.main,
    follow: tiers.secondary,
    now,
    selectedTeamId: teamId,
    competitionFilter: teamId === null ? filterId : null,
    interestFilter: interestOverridden ? ("all" as const) : interestFilter,
    dayRange,
    goalsOpen,
    flippedGoals,
    onFlipGoals: flipGoals,
  };

  const chosenTeam = teamId === null ? undefined : teams.get(teamId);
  const chosenPicked = pickedProps(chosenTeam?.colour);
  // The team and competition filters are exclusive, so at most one chip shows.
  const chosenCompetition =
    teamId !== null || filterId === null
      ? undefined
      : snapshot.competitions.find((c) => c.id === filterId);

  const warning = freshnessWarning(
    snapshot.sources,
    snapshot.generatedUtc,
    snapshot.checkedUtc,
    now,
  );
  const warningText =
    warning === null
      ? undefined
      : warning.reason === "stale"
        ? t.staleWarning(formatUpdated(warning.dataUtc, lang))
        : t.lateWarning(formatUpdated(warning.dataUtc, lang));

  return (
    <div
      className={
        isPhone ? (compact ? "app dash phone phone-compact" : "app dash phone") : "app dash"
      }
    >
      <Header warning={warningText} />
      <ViewRail value={view} onChange={chooseView} />
      {isPhone ? (
        <main className="phone-leagues">
          {view === "feeds" ? (
            <FeedsMessage state={feedsState} />
          ) : phonePages.length === 0 ? (
            <p className="empty-view">{t.nationalSoon}</p>
          ) : null}
          <LeaguePager pages={phonePages} resetKey={view} />
        </main>
      ) : view === "feeds" ? (
        <main className={compact ? "leagues feeds compact" : "leagues feeds"}>
          <FeedsMessage state={feedsState} />
          {feedsState.status === "ready"
            ? feedCards(feedsState.feeds, now).map((page) => (
                <Fragment key={page.key}>{page.node}</Fragment>
              ))
            : null}
        </main>
      ) : (
        <main className={leaguesClass.join(" ")} style={leaguesStyle}>
          {view === "national" && columnCount === 0 ? (
            <p className="empty-view">{t.nationalSoon}</p>
          ) : null}
          {fullColumns.map(fullCard)}
          {miniColumns.map(miniStack)}
          {lineColumns.map(lineStack)}
          {ageGroupColumns.map(fullCard)}
          {ageGroupLineColumns.map(lineStack)}
        </main>
      )}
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
          className={
            chosenPicked === undefined ? "team-chip" : `team-chip ${chosenPicked.className}`
          }
          style={chosenPicked?.style}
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
          {competitionName(chosenCompetition, lang)}
          <span aria-hidden="true">{" ✕"}</span>
        </button>
      )}
      {/* The interest filter's chip; a team or competition chip overrides it, so only one shows. */}
      {interestOverridden || interestFilter === "all" ? null : (
        <button
          type="button"
          className="team-chip"
          aria-label={t.clearInterestFilter}
          title={t.clearInterestFilter}
          onClick={() => chooseInterest("all")}
        >
          {interestFilter === "main" ? t.interestChipMain : t.interestChipMainSecondary}
          <span aria-hidden="true">{" ✕"}</span>
        </button>
      )}
      <InterestRail
        value={interestFilter}
        overridden={interestOverridden}
        onChange={chooseInterest}
        goalsOpen={goalsOpen}
        onToggleGoals={toggleGoals}
      />
      <div className="lower">
        {isPhone ? (
          <PhoneCalendar {...calendarProps} filtered={interestOverridden} />
        ) : (
          <Calendar {...calendarProps} days={calendarDays} />
        )}
      </div>
      <Footer
        utc={snapshot.checkedUtc ?? snapshot.generatedUtc}
        warning={warningText}
        live={
          live.status === "idle"
            ? undefined
            : live.status === "loading"
              ? { status: "loading" }
              : live.check.failed
                ? { status: "failed" }
                : { status: "done", checkedUtc: live.check.checkedUtc }
        }
      />
    </div>
  );
}
