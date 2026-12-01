import { type CSSProperties, type KeyboardEvent, type ReactNode, useState } from "react";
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
  matchInterest,
  passesInterestFilter,
  shortChannels,
  showsTvSlot,
  sortByInterest,
  tvTitle,
  withClockStatus,
} from "../../lib/dashboard.js";
import { daysAround } from "../../lib/layout.js";
import type { RoundMatches } from "../../lib/roundTiers.js";
import { formatDayKey, formatKickoffTime } from "../../lib/time.js";
import type { Competition, Match, Team, TvCountry, TvInfo } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

type Lookups = {
  competitions: Map<string, Competition>;
  teams: Map<string, Team>;
  main: Set<string>;
  secondary: Set<string>;
  /** Ids of the matches in rounds that count as main or secondary whoever plays. */
  rounds: RoundMatches;
};

/** The goals under a finished match: minute, scorer and assist; away goals are indented. */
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

function MatchLine({
  match,
  lookups,
  pastDay,
  open,
  onFlip,
}: {
  match: Match;
  lookups: Lookups;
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

  const isOff = match.status === "POSTPONED" || match.status === "CANCELLED";
  let left: string;
  if (match.status === "POSTPONED" || match.status === "CANCELLED") {
    left = t.statusShort[match.status];
  } else if (match.status === "LIVE") {
    // Live scores are out of scope: a snapshot's score would be hours old.
    left = t.statusLong.LIVE;
  } else {
    // A finished match keeps its kickoff time here; the score sits between the names.
    left = formatKickoffTime(match.kickoffUtc);
  }
  const score =
    match.score !== undefined && match.status === "FINISHED"
      ? `${match.score.home}–${match.score.away}`
      : undefined;

  // A postponed or cancelled match keeps its status in that column even on a past day.
  const showLeft = !pastDay || isOff;

  const classes = ["m"];
  if (!showLeft) classes.push("notime");
  if (match.status === "FINISHED") classes.push("done");
  // "agora" / "now" sits in the kick-off column, coloured; on a past day that column is hidden.
  if (match.status === "LIVE" && showLeft) classes.push("live");
  if (isOff) classes.push("off");
  if (competition?.tier === "B") classes.push("b");
  classes.push(`i${matchInterest(match, lookups.main, lookups.secondary, lookups.rounds)}`);

  const title = [
    score === undefined
      ? `${match.home.name} – ${match.away.name}`
      : `${match.home.name} ${score} ${match.away.name}`,
    competition?.name,
    match.round === undefined ? undefined : (t.phaseName[match.round] ?? match.round),
    match.status === "SCHEDULED" || match.status === "FINISHED"
      ? undefined
      : t.statusLong[match.status],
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
            <Flag code={competition.flag} title={competition.name} />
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
        <span className="n">{`${homeShort} – ${awayShort}`}</span>
      ) : (
        <span className="n">
          {homeShort} <b className="score">{score}</b> {awayShort}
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
            aria-label={`${t.watchHighlights}: ${match.home.name} – ${match.away.name}`}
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

/** A target in a day header that puts today back in the middle of the window. */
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
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </svg>
    </button>
  );
}

function DayColumn({
  bucket,
  nowTime,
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
          {formatDayKey(bucket.key, lang)}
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

/** The day columns, today in the middle at first, one line per match; arrows move the window. */
export function Calendar({
  matches,
  competitions,
  teams,
  rounds,
  favourites,
  follow,
  now,
  competitionFilter,
  interestFilter,
  dayRange,
  goalsOpen,
  flippedGoals,
  onFlipGoals,
  days,
}: Props) {
  const { t } = useLang();
  const { before, after } = daysAround(days);
  // Days the window is moved from today in the middle; not remembered.
  const [shift, setShift] = useState(0);
  const lookups: Lookups = {
    competitions: new Map(competitions.map((c) => [c.id, c])),
    teams: new Map(teams.map((team) => [team.id, team])),
    main: new Set(favourites),
    secondary: new Set(follow),
    rounds,
  };
  const buckets = bucketMatches(
    matches
      .filter(
        (m) =>
          (competitionFilter === null || m.competitionId === competitionFilter) &&
          passesInterestFilter(m, interestFilter, lookups.main, lookups.secondary, lookups.rounds),
      )
      .map((m) => withClockStatus(m, now)),
    now,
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
  const nowTime = formatKickoffTime(now.toISOString());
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
