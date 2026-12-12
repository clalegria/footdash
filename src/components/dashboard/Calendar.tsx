import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { washProps } from "../../lib/clubColour.js";
import { competitionName } from "../../lib/competitionName.js";
import { isHosted } from "../../lib/cups.js";
import {
  bucketMatches,
  canShiftWindow,
  channelsText,
  type DayBucket,
  type DayRange,
  goalLines,
  hasGoalDetail,
  hasTvDetail,
  highlightOf,
  type InterestFilter,
  isMatchDetailOpen,
  liveMinuteLabel,
  matchInterest,
  passesInterestFilter,
  shortChannels,
  showsTvSlot,
  sortByInterest,
  tvTitle,
  withClockStatus,
} from "../../lib/dashboard.js";
import { readGoalScores } from "../../lib/goalScoreSetting.js";
import { daysAround } from "../../lib/layout.js";
import { dayWindow, slotAt, startIndexFor } from "../../lib/phonePager.js";
import type { RoundMatches } from "../../lib/roundTiers.js";
import { formatDayKey, formatKickoffTime, madeiraDayKey } from "../../lib/time.js";
import { useMouseDrag } from "../../lib/useMouseDrag.js";
import type { Competition, Match, Team, TvCountry, TvInfo } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

export type Lookups = {
  competitions: Map<string, Competition>;
  teams: Map<string, Team>;
  main: Set<string>;
  secondary: Set<string>;
  /** Ids of the matches in rounds that count as main or secondary whoever plays. */
  rounds: RoundMatches;
  /** The club picked as the team filter, or null. */
  selectedTeamId: string | null;
};

/** The goals under a finished match: minute, scorer, assist and, if chosen in the settings, the score after it; away goals are indented. */
function GoalDetail({
  match,
  notime,
  teams,
}: {
  match: Match;
  notime: boolean;
  teams: { home: string; away: string };
}) {
  const { lang, t } = useLang();
  const [showScores] = useState(readGoalScores);
  return (
    <div className={notime ? "goals notime" : "goals"}>
      {goalLines(match, lang, teams).map((line) => (
        <div
          key={`${line.kind}-${line.minute}-${line.side}-${line.scorer}`}
          className={line.side === "away" ? "g away" : "g"}
          title={line.tip}
        >
          <span className="gm">{line.minute}</span>
          {line.kind === "red" ? (
            <span className="rc" role="img" aria-label={t.redCard} title={t.redCard} />
          ) : null}
          <span className="gs">{line.scorer}</span>
          {line.assist === undefined ? null : <span className="ga">{` · ${line.assist}`}</span>}
          {showScores && line.score !== undefined ? (
            <span className="gsc">{`(${line.score})`}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** The channels of a match still to be played, one row per country; likely ones are italic. */
function TvPanel({ match, notime }: { match: Match; notime: boolean }) {
  const { t } = useLang();
  const rows: { code: "pt" | TvCountry; info: TvInfo }[] = [];
  if (match.tvPt !== undefined) {
    rows.push({ code: "pt", info: match.tvPt });
  }
  for (const abroad of match.tvAbroad ?? []) {
    rows.push({ code: abroad.country, info: abroad });
  }
  return (
    <ul className={notime ? "tv notime" : "tv"} aria-label={t.tvPanel}>
      {rows.map((row) => (
        <li
          key={row.code}
          className={row.info.confidence === "likely" ? "tv-row likely" : "tv-row"}
        >
          <Flag code={row.code} title={t.tvCountry[row.code]} />
          <span>{channelsText(row.info)}</span>
        </li>
      ))}
    </ul>
  );
}

/** A club's short name; only the picked club (the team filter) sits on a pill of its colour. */
function ClubName({
  name,
  team,
  picked,
}: {
  name: string;
  team: Team | undefined;
  picked: boolean;
}) {
  const wash = picked ? washProps(team?.colour) : undefined;
  return wash === undefined ? name : <span {...wash}>{name}</span>;
}

export function MatchLine({
  match,
  lookups,
  pastDay,
  open,
  onFlip,
  now,
}: {
  match: Match;
  lookups: Lookups;
  /** The ticking clock, so a live minute moves; left out, the minute is read when drawn. */
  now?: Date | undefined;
  /** On a day before today the kick-off time is noise, so it is left out. */
  pastDay: boolean;
  /** Whether the goal detail is showing. */
  open: boolean;
  onFlip: () => void;
}) {
  const { lang, t } = useLang();
  const competition = lookups.competitions.get(match.competitionId);
  const homeTeam = lookups.teams.get(match.home.id);
  const awayTeam = lookups.teams.get(match.away.id);
  const homeShort = homeTeam?.shortName ?? match.home.name;
  const awayShort = awayTeam?.shortName ?? match.away.name;
  const homeName = homeTeam?.name ?? match.home.name;
  const awayName = awayTeam?.name ?? match.away.name;

  const isOff = match.status === "POSTPONED" || match.status === "CANCELLED";
  // The minute of a live match that has live data; "agora" when only the clock says it is live.
  const minute =
    match.status === "LIVE" && match.liveClock !== undefined
      ? liveMinuteLabel(match.liveClock, now ?? new Date(), t)
      : undefined;
  let left: ReactNode;
  if (match.status === "POSTPONED" || match.status === "CANCELLED") {
    left = t.statusShort[match.status];
  } else if (minute !== undefined) {
    left = (
      <>
        <span className="live-dot" aria-hidden="true" />
        {minute}
      </>
    );
  } else if (match.status === "LIVE") {
    left = t.statusLong.LIVE;
  } else {
    // A finished match keeps its kickoff time here; the score sits between the names.
    left = formatKickoffTime(match.kickoffUtc);
  }
  const score =
    match.score !== undefined && (match.status === "FINISHED" || match.status === "LIVE")
      ? `${match.score.home}–${match.score.away}`
      : undefined;
  // After the score of a finished match: the shoot-out, else "a.p." / "aet". The tooltip has both.
  const pens = match.status === "FINISHED" ? match.score?.pens : undefined;
  const extraTime = match.status === "FINISHED" && match.score?.extraTime === true;
  const pensText = pens === undefined ? "" : `${pens.home}–${pens.away} ${t.pensShort}`;
  const scoreSuffix = pensText !== "" ? `(${pensText})` : extraTime ? t.aetShort : "";
  const scoreNote = [extraTime ? t.aetShort : "", pensText].filter((p) => p !== "").join(", ");

  // A postponed or cancelled match keeps its status in that column even on a past day.
  const showLeft = !pastDay || isOff;

  const classes = ["m"];
  if (!showLeft) classes.push("notime");
  if (match.status === "FINISHED") classes.push("done");
  // "agora" / "now" sits in the kick-off column, coloured; on a past day that column is hidden.
  if (match.status === "LIVE" && showLeft) classes.push("live");
  // A live minute ("90+4'") needs the tighter type; plain "agora" keeps the normal size.
  if (minute !== undefined && showLeft) classes.push("minute");
  if (isOff) classes.push("off");
  if (competition?.tier === "B") classes.push("b");
  classes.push(`i${matchInterest(match, lookups.main, lookups.secondary, lookups.rounds)}`);

  const title = [
    score === undefined
      ? `${homeName} – ${awayName}`
      : `${homeName} ${score} ${awayName}${scoreNote === "" ? "" : ` (${scoreNote})`}`,
    competition === undefined ? undefined : competitionName(competition, lang),
    match.round === undefined ? undefined : (t.phaseName[match.round] ?? match.round),
    match.status === "SCHEDULED" || match.status === "FINISHED"
      ? undefined
      : minute === undefined
        ? t.statusLong[match.status]
        : t.liveAt(minute),
  ]
    .filter((part) => part !== undefined && part !== "")
    .join(" · ");

  const highlight = highlightOf(match);
  const tvExpandable = hasTvDetail(match);
  const expandable = hasGoalDetail(match) || tvExpandable;
  if (expandable) classes.push("click");

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onFlip();
    }
  }

  const line = (
    <div
      className={classes.join(" ")}
      title={title}
      {...(expandable
        ? { role: "button", tabIndex: 0, "aria-expanded": open, onClick: onFlip, onKeyDown }
        : {})}
    >
      {showLeft ? <span className="t">{left}</span> : null}
      <span className="c">
        {competition !== undefined && hasFlag(competition.flag) ? (
          <>
            <Flag code={competition.flag} title={competitionName(competition, lang)} />
            {isHosted(competition) ? (
              <CupBadge />
            ) : competition.flagMark !== undefined ? (
              <span className="flag-mark">{competition.flagMark}</span>
            ) : null}
          </>
        ) : (
          (competition?.code ?? "")
        )}
      </span>
      {score === undefined ? (
        <span className="n">
          <ClubName
            name={homeShort}
            team={homeTeam}
            picked={lookups.selectedTeamId === match.home.id}
          />
          {" – "}
          <ClubName
            name={awayShort}
            team={awayTeam}
            picked={lookups.selectedTeamId === match.away.id}
          />
        </span>
      ) : (
        <span className="n">
          <ClubName
            name={homeShort}
            team={homeTeam}
            picked={lookups.selectedTeamId === match.home.id}
          />{" "}
          <b className="score">{score}</b>{" "}
          {scoreSuffix === "" ? null : (
            <>
              <span className="score-x">{scoreSuffix}</span>{" "}
            </>
          )}
          <ClubName
            name={awayShort}
            team={awayTeam}
            picked={lookups.selectedTeamId === match.away.id}
          />
        </span>
      )}
      {showsTvSlot(match) ? (
        <span
          className={match.tvPt?.confidence === "likely" ? "r likely" : "r"}
          title={tvTitle(match, lang)}
        >
          {match.tvPt === undefined ? "—" : shortChannels(match.tvPt)}
        </span>
      ) : highlight !== undefined ? (
        <span className="r">
          <a
            href={highlight.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${t.watchHighlights}: ${highlight.title} · ${highlight.channel}`}
            aria-label={`${t.watchHighlights}: ${homeName} – ${awayName}`}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <title>{t.watchHighlights}</title>
              <path d="M7 4.5v15l13-7.5z" />
            </svg>
          </a>
        </span>
      ) : (
        <span className="r" />
      )}
    </div>
  );
  if (!expandable || !open) {
    return line;
  }
  return (
    <>
      {line}
      {tvExpandable ? (
        <TvPanel match={match} notime={!showLeft} />
      ) : (
        <GoalDetail match={match} notime={!showLeft} teams={{ home: homeShort, away: awayShort }} />
      )}
    </>
  );
}

function NowMarker({ nowTime }: { nowTime: string }) {
  const { t } = useLang();
  return <div className="now">{`${t.now} ${nowTime}`}</div>;
}

/** A small arrow in a day header that moves the window one day. */
function ShiftButton({
  direction,
  disabled,
  onClick,
}: {
  direction: "earlier" | "later";
  disabled: boolean;
  onClick: () => void;
}) {
  const { t } = useLang();
  const label = direction === "earlier" ? t.dayEarlier : t.dayLater;
  return (
    <button
      type="button"
      className="day-shift"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={direction === "earlier" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );
}

/** A calendar page with today's dot, in a day header: puts today back in the middle of the window. */
function CenterButton({ onClick }: { onClick: () => void }) {
  const { t } = useLang();
  return (
    <button
      type="button"
      className="day-shift"
      aria-label={t.centerToday}
      title={t.centerToday}
      onClick={onClick}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="5.5" width="16" height="15" rx="2" />
        <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        <circle cx="12" cy="15" r="1.8" fill="currentColor" />
      </svg>
    </button>
  );
}

export function DayColumn({
  bucket,
  nowTime,
  now,
  lookups,
  goalsOpen,
  flippedGoals,
  onFlipGoals,
  before,
  center,
  after,
}: {
  bucket: DayBucket;
  nowTime: string;
  /** The ticking clock, passed to the lines for a live match's minute. */
  now?: Date | undefined;
  lookups: Lookups;
  goalsOpen: boolean;
  flippedGoals: ReadonlySet<string>;
  onFlipGoals: (matchId: string) => void;
  /** An arrow shown left of the date (first column). */
  before?: ReactNode;
  /** The centre-on-today button, shown left of the count. */
  center?: ReactNode;
  /** An arrow shown right of the count (last column). */
  after?: ReactNode;
}) {
  const { lang, t } = useLang();
  const lines = [];
  bucket.matches.forEach((match, i) => {
    if (bucket.nowIndex === i) {
      lines.push(<NowMarker key="now" nowTime={nowTime} />);
    }
    lines.push(
      <MatchLine
        key={match.id}
        match={match}
        lookups={lookups}
        now={now}
        pastDay={bucket.isPast}
        open={isMatchDetailOpen(match, goalsOpen, flippedGoals)}
        onFlip={() => onFlipGoals(match.id)}
      />,
    );
  });
  if (bucket.nowIndex !== null && bucket.nowIndex >= bucket.matches.length) {
    lines.push(<NowMarker key="now" nowTime={nowTime} />);
  }

  return (
    <section className={bucket.isToday ? "day today" : "day"}>
      <div className="day-head">
        {before}
        <span className="day-name">
          {formatDayKey(bucket.key, now ?? new Date(), lang)}
          {bucket.isToday ? <span className="rel">{` · ${t.today}`}</span> : null}
        </span>
        {center}
        <span className="cnt" title={t.matchCount(bucket.matches.length)}>
          {bucket.matches.length}
        </span>
        {after}
      </div>
      <div className="day-body">
        {bucket.matches.length === 0 && !bucket.isToday ? (
          <div className="day-empty">{t.noMatches}</div>
        ) : (
          lines
        )}
      </div>
    </section>
  );
}

type Props = {
  matches: Match[];
  competitions: Competition[];
  teams: Team[];
  /** Matches of the rounds chosen in settings as main or secondary, whoever plays. */
  rounds: RoundMatches;
  favourites: string[];
  follow: string[];
  now: Date;
  /** The club picked as the team filter; its name keeps a pill of its colour. */
  selectedTeamId: string | null;
  /** Competition id to show matches of; null shows all. */
  competitionFilter: string | null;
  /** Which matches pass: all, main teams only, or main + secondary. */
  interestFilter: InterestFilter;
  /** First and last day the snapshot has matches for (before any filter); bounds the arrows. */
  dayRange: DayRange | null;
  /** Global state of the goal detail, and the matches flipped from it. */
  goalsOpen: boolean;
  flippedGoals: ReadonlySet<string>;
  onFlipGoals: (matchId: string) => void;
  /** How many day columns to show (a setting); today sits in the middle, or one left of it for an even count. */
  days: number;
};

/** A small trophy over the flag of a domestic cup, so its lines differ from the league's. */
function CupBadge() {
  return (
    <span className="cup-badge">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6 3h12v6a6 6 0 0 1-12 0ZM10 15.5h4V18h3v3H7v-3h3Z" />
      </svg>
    </span>
  );
}

/** What a calendar needs to build its days; the desktop one adds how many columns. */
type CalendarSource = Omit<Props, "days">;

/** What a match line needs to know about the competitions, teams and tiers. */
export function buildLookups(source: {
  competitions: Competition[];
  teams: Team[];
  favourites: string[];
  follow: string[];
  rounds: RoundMatches;
  selectedTeamId: string | null;
}): Lookups {
  return {
    competitions: new Map(source.competitions.map((c) => [c.id, c])),
    teams: new Map(source.teams.map((team) => [team.id, team])),
    main: new Set(source.favourites),
    secondary: new Set(source.follow),
    rounds: source.rounds,
    selectedTeamId: source.selectedTeamId,
  };
}

/** The lookups and the day buckets for a window (`before` days ago to `after` ahead), past days by interest. */
function prepareDays(source: CalendarSource, before: number, after: number, shift: number) {
  const lookups = buildLookups(source);
  const buckets = bucketMatches(
    source.matches
      .filter(
        (m) =>
          (source.competitionFilter === null || m.competitionId === source.competitionFilter) &&
          passesInterestFilter(
            m,
            source.interestFilter,
            lookups.main,
            lookups.secondary,
            lookups.rounds,
          ),
      )
      .map((m) => withClockStatus(m, source.now)),
    source.now,
    before,
    after,
    shift,
  );
  // Days before today read as results, so the most interesting come first; today and
  // later stay in kick-off order around the "now" marker.
  const dayColumns = buckets.map((bucket) =>
    bucket.isPast
      ? {
          ...bucket,
          matches: sortByInterest(bucket.matches, lookups.main, lookups.secondary, lookups.rounds),
        }
      : bucket,
  );
  const nowTime = formatKickoffTime(source.now.toISOString());
  return { lookups, buckets, dayColumns, nowTime };
}

/** The day columns, today in the middle at first, one line per match; arrows move the window. */
export function Calendar({ days, ...source }: Props) {
  const { t } = useLang();
  const { before, after } = daysAround(days);
  const { dayRange, goalsOpen, flippedGoals, onFlipGoals } = source;
  // Days the window is moved from today in the middle; not remembered.
  const [shift, setShift] = useState(0);
  const { lookups, buckets, dayColumns, nowTime } = prepareDays(source, before, after, shift);
  const lastIndex = dayColumns.length - 1;
  // Once the window is moved, the centre button sits on today; if today has left the
  // window, on the edge column nearest to it.
  const todayShown = dayColumns.some((bucket) => bucket.isToday);
  function showsCenter(bucket: DayBucket, i: number): boolean {
    if (shift === 0) return false;
    if (todayShown) return bucket.isToday;
    return shift > 0 ? i === 0 : i === lastIndex;
  }

  return (
    <section className="cal" aria-label={t.calendar(before, after)}>
      <div className="days" style={{ "--days": days } as CSSProperties}>
        {dayColumns.map((bucket, i) => (
          <DayColumn
            key={bucket.key}
            bucket={bucket}
            nowTime={nowTime}
            now={source.now}
            lookups={lookups}
            goalsOpen={goalsOpen}
            flippedGoals={flippedGoals}
            onFlipGoals={onFlipGoals}
            before={
              i === 0 ? (
                <ShiftButton
                  direction="earlier"
                  disabled={!canShiftWindow(buckets, dayRange, "earlier")}
                  onClick={() => setShift(shift - 1)}
                />
              ) : undefined
            }
            center={
              showsCenter(bucket, i) ? <CenterButton onClick={() => setShift(0)} /> : undefined
            }
            after={
              i === lastIndex ? (
                <ShiftButton
                  direction="later"
                  disabled={!canShiftWindow(buckets, dayRange, "later")}
                  onClick={() => setShift(shift + 1)}
                />
              ) : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}

/** The phone's day pager: one page per day, swiped sideways, opening on today. No wrap, no arrows. */
function PhoneDayPager({ source }: { source: CalendarSource }) {
  const { before, after } = dayWindow(source.dayRange, madeiraDayKey(source.now));
  const { lookups, dayColumns, nowTime } = prepareDays(source, before, after, 0);
  const stripRef = useRef<HTMLDivElement>(null);
  useMouseDrag(stripRef);
  // The page the strip is nearest to, kept up to date on scroll (the centre button needs it).
  const [page, setPage] = useState(before);

  // Opens on today (the page `before` days in), at once, not remembered.
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (strip === null) return;
    strip.scrollTo({ left: before * strip.clientWidth, behavior: "instant" });
    setPage(before);
  }, [before]);

  function onScroll() {
    const strip = stripRef.current;
    if (strip === null) return;
    setPage(slotAt(strip.scrollLeft, strip.clientWidth));
  }

  function backToToday() {
    const strip = stripRef.current;
    if (strip === null) return;
    strip.scrollTo({ left: before * strip.clientWidth, behavior: "smooth" });
  }

  return (
    <div className="pager" ref={stripRef} onScroll={onScroll}>
      {dayColumns.map((bucket, i) => (
        <div className="pager-page day-page" key={bucket.key}>
          <DayColumn
            bucket={bucket}
            nowTime={nowTime}
            now={source.now}
            lookups={lookups}
            goalsOpen={source.goalsOpen}
            flippedGoals={source.flippedGoals}
            onFlipGoals={source.onFlipGoals}
            center={i === page && i !== before ? <CenterButton onClick={backToToday} /> : undefined}
          />
        </div>
      ))}
    </div>
  );
}

/** The phone's bottom half while a filter is on: only the days with matches, today at the top. */
function PhoneDayList({ source }: { source: CalendarSource }) {
  const todayKey = madeiraDayKey(source.now);
  const { before, after } = dayWindow(source.dayRange, todayKey);
  const { lookups, dayColumns, nowTime } = prepareDays(source, before, after, 0);
  const shown = dayColumns.filter((bucket) => bucket.matches.length > 0);
  const start = startIndexFor(
    shown.map((bucket) => bucket.key),
    todayKey,
  );
  const listRef = useRef<HTMLDivElement>(null);

  // Scrolls so today (or the first day after it) is at the top.
  useLayoutEffect(() => {
    const list = listRef.current;
    const target = list?.children[start];
    if (list === null || !(target instanceof HTMLElement)) return;
    list.scrollTop = target.offsetTop;
  }, [start]);

  return (
    <div className="day-list" ref={listRef}>
      {shown.map((bucket) => (
        <DayColumn
          key={bucket.key}
          bucket={bucket}
          nowTime={nowTime}
          now={source.now}
          lookups={lookups}
          goalsOpen={source.goalsOpen}
          flippedGoals={source.flippedGoals}
          onFlipGoals={source.onFlipGoals}
        />
      ))}
    </div>
  );
}

/** The calendar on a phone: a day pager, or with a filter on, one list of the matching days. */
export function PhoneCalendar({ filtered, ...source }: CalendarSource & { filtered: boolean }) {
  const { t } = useLang();
  const { before, after } = dayWindow(source.dayRange, madeiraDayKey(source.now));
  return (
    <section className="cal" aria-label={t.calendar(before, after)}>
      {filtered ? <PhoneDayList source={source} /> : <PhoneDayPager source={source} />}
    </section>
  );
}
