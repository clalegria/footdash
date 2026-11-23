import { useState } from "react";
import {
  bucketMatches,
  type DayBucket,
  type InterestFilter,
  matchInterest,
  passesInterestFilter,
  sortByInterest,
} from "../../lib/dashboard.js";
import { readInterestFilter, saveInterestFilter } from "../../lib/interestFilter.js";
import { formatDayKey, formatKickoffTime } from "../../lib/time.js";
import type { Competition, Match, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

type Lookups = {
  competitions: Map<string, Competition>;
  teams: Map<string, Team>;
  main: Set<string>;
  secondary: Set<string>;
};

function MatchLine({
  match,
  lookups,
  pastDay,
}: {
  match: Match;
  lookups: Lookups;
  /** On a day before today the kick-off time is noise, so it is left out. */
  pastDay: boolean;
}) {
  const { t } = useLang();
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
  if (match.status === "LIVE") classes.push("live");
  if (isOff) classes.push("off");
  if (competition?.tier === "B") classes.push("b");
  classes.push(`i${matchInterest(match, lookups.main, lookups.secondary)}`);

  const title = [
    `${match.home.name} – ${match.away.name}`,
    competition?.name,
    match.round,
    match.status === "SCHEDULED" || match.status === "FINISHED"
      ? undefined
      : t.statusLong[match.status],
  ]
    .filter((part) => part !== undefined && part !== "")
    .join(" · ");

  return (
    <div className={classes.join(" ")} title={title}>
      {showLeft ? <span className="t">{left}</span> : null}
      <span className="c">
        {competition !== undefined && hasFlag(competition.flag) ? (
          <Flag code={competition.flag} title={competition.name} />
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
      {/* Phase 3/4: PT channel or highlight link goes here. */}
      <span className="r" />
    </div>
  );
}

function NowMarker({ nowTime }: { nowTime: string }) {
  const { t } = useLang();
  return <div className="now">{`${t.now} ${nowTime}`}</div>;
}

function DayColumn({
  bucket,
  nowTime,
  lookups,
}: {
  bucket: DayBucket;
  nowTime: string;
  lookups: Lookups;
}) {
  const { lang, t } = useLang();
  const lines = [];
  bucket.matches.forEach((match, i) => {
    if (bucket.nowIndex === i) {
      lines.push(<NowMarker key="now" nowTime={nowTime} />);
    }
    lines.push(
      <MatchLine key={match.id} match={match} lookups={lookups} pastDay={bucket.isPast} />,
    );
  });
  if (bucket.nowIndex !== null && bucket.nowIndex >= bucket.matches.length) {
    lines.push(<NowMarker key="now" nowTime={nowTime} />);
  }

  return (
    <section className={bucket.isToday ? "day today" : "day"}>
      <div className="day-head">
        <span>
          {formatDayKey(bucket.key, lang)}
          {bucket.isToday ? <span className="rel">{` · ${t.today}`}</span> : null}
        </span>
        <span className="cnt" title={t.matchCount(bucket.matches.length)}>
          {bucket.matches.length}
        </span>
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
  favourites: string[];
  follow: string[];
  now: Date;
  /** Competition id to show matches of; null shows all. */
  competitionFilter: string | null;
};

/** Seven day columns, today in the middle, one line per match. */
export function Calendar({
  matches,
  competitions,
  teams,
  favourites,
  follow,
  now,
  competitionFilter,
}: Props) {
  const { t } = useLang();
  const lookups: Lookups = {
    competitions: new Map(competitions.map((c) => [c.id, c])),
    teams: new Map(teams.map((team) => [team.id, team])),
    main: new Set(favourites),
    secondary: new Set(follow),
  };
  const [interestFilter, setInterestFilter] = useState<InterestFilter>(readInterestFilter);
  const options: Array<{ value: InterestFilter; label: string }> = [
    { value: "all", label: t.interestAll },
    { value: "main", label: t.interestMain },
    { value: "mainSecondary", label: t.interestMainSecondary },
  ];
  function chooseInterest(value: InterestFilter) {
    setInterestFilter(value);
    saveInterestFilter(value);
  }
  const buckets = bucketMatches(
    matches.filter(
      (m) =>
        (competitionFilter === null || m.competitionId === competitionFilter) &&
        passesInterestFilter(m, interestFilter, lookups.main, lookups.secondary),
    ),
    now,
  );
  // Days before today read as results, so the most interesting come first; today and
  // later stay in kick-off order around the "now" marker.
  const todayIndex = buckets.findIndex((bucket) => bucket.isToday);
  const days = buckets.map((bucket, i) =>
    i < todayIndex
      ? { ...bucket, matches: sortByInterest(bucket.matches, lookups.main, lookups.secondary) }
      : bucket,
  );
  const nowTime = formatKickoffTime(now.toISOString());

  return (
    <section className="cal" aria-label={t.calendar}>
      <fieldset className="interest" aria-label={t.interestGroup}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="interest-btn"
            aria-pressed={interestFilter === option.value}
            onClick={() => chooseInterest(option.value)}
          >
            {option.label}
          </button>
        ))}
      </fieldset>
      <div className="days">
        {days.map((bucket) => (
          <DayColumn key={bucket.key} bucket={bucket} nowTime={nowTime} lookups={lookups} />
        ))}
      </div>
    </section>
  );
}
