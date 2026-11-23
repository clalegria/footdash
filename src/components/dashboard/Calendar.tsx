import { bucketMatches, type DayBucket } from "../../lib/dashboard.js";
import { formatDayKey, formatKickoffTime } from "../../lib/time.js";
import type { Competition, Match, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

type Lookups = {
  competitions: Map<string, Competition>;
  teams: Map<string, Team>;
  favourites: Set<string>;
  follow: Set<string>;
};

function MatchLine({ match, lookups }: { match: Match; lookups: Lookups }) {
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
  } else if (match.score !== undefined && match.status === "FINISHED") {
    left = `${match.score.home}–${match.score.away}`;
  } else {
    left = formatKickoffTime(match.kickoffUtc);
  }

  const isFav = lookups.favourites.has(match.home.id) || lookups.favourites.has(match.away.id);
  const isFollow = lookups.follow.has(match.home.id) || lookups.follow.has(match.away.id);
  const classes = ["m"];
  if (match.status === "FINISHED") classes.push("done");
  if (match.status === "LIVE") classes.push("live");
  if (isOff) classes.push("off");
  if (competition?.tier === "B") classes.push("b");
  if (isFav) classes.push("fav");
  else if (isFollow) classes.push("fol");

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
      <span className="t">{left}</span>
      <span className="c">
        {competition !== undefined && hasFlag(competition.flag) ? (
          <Flag code={competition.flag} title={competition.name} />
        ) : (
          (competition?.code ?? "")
        )}
      </span>
      <span className="n">{`${homeShort} – ${awayShort}`}</span>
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
    lines.push(<MatchLine key={match.id} match={match} lookups={lookups} />);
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
    favourites: new Set(favourites),
    follow: new Set(follow),
  };
  const buckets = bucketMatches(
    competitionFilter === null
      ? matches
      : matches.filter((m) => m.competitionId === competitionFilter),
    now,
  );
  const nowTime = formatKickoffTime(now.toISOString());

  return (
    <section className="cal" aria-label={t.calendar}>
      <div className="days">
        {buckets.map((bucket) => (
          <DayColumn key={bucket.key} bucket={bucket} nowTime={nowTime} lookups={lookups} />
        ))}
      </div>
    </section>
  );
}
