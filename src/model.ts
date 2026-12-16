/**
 * The canonical, provider-agnostic data model.
 *
 * Ingestion (scripts/ingest) turns each provider's JSON into these shapes and
 * writes them to public/data/*.json; the web app reads only these shapes.
 * Provider quirks never leak past scripts/ingest/providers/.
 *
 * Plain types only (no code), so both the browser app and the Node scripts can
 * import this file. Timestamps are UTC ISO strings ("2026-11-21T20:00:00Z").
 */

export type Tier = "A" | "B" | "C" | "N";

/** The dashboard's tables views: main clubs, secondary clubs, national teams. */
export type TablesView = "main" | "secondary" | "national";

export type Competition = {
  id: string;
  /** From config (English or the competition's own language). */
  name: string;
  /** The Portuguese name, from config `name_pt`; absent = `name` in PT too. */
  namePt?: string;
  tier: Tier;
  type: "league" | "cup" | "tournament";
  /** As the provider names it, e.g. "2026-27" or "2026". Never hardcoded. */
  season: string;
  active: boolean;
  /**
   * Tier N only: its current edition still has a scheduled match, however far ahead (the
   * Nations League between its league phase and its March quarter-finals). The national
   * view shows it as a full column, like an active one.
   */
  inProgress?: boolean;
  /** Short label for calendar lines, e.g. "LP"; from config. */
  code: string;
  /** Country code ("pt", "gb-eng"), "eu" / "eu-ucl" / "eu-uel" / "eu-uecl", "conmebol" or another confederation / "world"; absent = show `code` instead. */
  flag?: string;
  /** One or two characters drawn on the flag's corner (e.g. "2" for a second tier sharing the country's flag); from config, absent = none. */
  flagMark?: string;
  /** An age-group national competition (U21, Olympics...); from config, absent = senior. */
  ageGroup?: boolean;
  /** A club competition held only now and then (Club World Cup): while active it comes first in its view, otherwise a one-line row at the far right of the secondary view; from config, absent = no. */
  occasional?: boolean;
  /** A competition that only qualifies for another (WC or Euro qualifiers): the national view never names a winner; from config, absent = no. */
  qualifier?: boolean;
  /** A hairline is drawn under each of these table positions; from config (# verify). */
  cutLines: number[];
  /** Which tables view shows it by default: main clubs, secondary clubs or national teams; from config. The owner can move a club competition between main and secondary. */
  defaultView: TablesView;
  /** From which round the matches count as secondary and as main whoever plays; from config, the owner can change them in settings. Absent = none. */
  roundThresholds?: RoundThresholds;
  /** The calendar treats it like a secondary-view competition: its matches show only when a chosen team plays, its round is main or secondary, or the calendar is filtered to it. From config `calendar: secondary`; absent = follows its view. */
  calendarSecondary?: boolean;
  /** From config `card: false` (friendlies): no column or line in the national view and nothing in settings; its matches show only in the calendar. */
  noCard?: boolean;
  /** Every knockout round of this edition in playing order, played or not (settings offers each); absent for a league. */
  rounds?: Round[];
  /** A cup shown inside this league's card (config `cups:`), not as a column of its own; absent for everything else. */
  hostId?: string;
  /** Where the browser's live check (src/live/) asks ESPN; absent for a competition ESPN lacks. */
  espn?: EspnLive;
  /** How teams level on points are ordered; from config (# verify). Absent = goal difference. */
  tiebreak?: "head-to-head" | "wins";
};

/** ESPN leagues of a competition, for the live check; from config `providers`. */
export type EspnLive = {
  /** The league slug, then the qualifying one if any, e.g. ["uefa.champions", "uefa.champions_qual"]. */
  slugs: string[];
  /** Whether ESPN gives assists for it (config `espn_assists`). */
  assists: boolean;
};

/**
 * Where a live match stood at the browser's last live check (src/live/); never written by
 * the ingest. The UI moves `minute` on from `checkedUtc` while the page stays open.
 */
export type LiveClock = {
  /** 1 and 2 are the halves, 3 and 4 extra time, 5 the shoot-out. */
  period: number;
  /** Minutes played at the check: 67 for "67'", 45 for "45'+2'". */
  minute: number;
  /** Stoppage minutes past the half's end at the check: 2 for "45'+2'", else 0. */
  addedMinutes: number;
  /** Set while play is stopped: half-time, the break before or within extra time, or the shoot-out. */
  pause?: "half-time" | "extra-time-break" | "shoot-out";
  checkedUtc: string;
};

/**
 * A round id: "playoff", "round-of-16", "quarter-final", "semi-final" and "final" for the
 * rounds every cup shares, else the provider's own slug ("first-round", "4th-round",
 * "round-of-32", "first-stage"). Stable across seasons, so settings can remember it.
 */
export type RoundId = string;

/** One knockout round of a competition. */
export type Round = {
  id: RoundId;
  /** As the provider names it, e.g. "4th Round"; the UI translates the names it knows. */
  name: string;
};

/** How much a round matters whoever plays: like a main or a secondary team. */
export type RoundTier = "main" | "secondary";

/** A competition's rounds count as secondary from `secondaryFrom` on and as main from `mainFrom` on (playing order); main wins where they overlap, a missing one is off. */
export type RoundThresholds = { secondaryFrom?: RoundId; mainFrom?: RoundId };

export type TeamLinks = {
  zerozero?: string;
  transfermarkt?: string;
};

export type Team = {
  /** Canonical slug, e.g. "fc-porto" (.claude/rules/ingest.md). */
  id: string;
  name: string;
  shortName: string;
  /** The Portuguese name, from teams.yaml `names_pt`; absent = `name` in PT too. */
  namePt?: string;
  /** Three-ish letters, e.g. "FCP", as the provider gives it. */
  abbreviation: string;
  /**
   * A flag code as in competitions.yaml (`pt`, `gb-eng`, `ua`...), from teams.yaml
   * `countries` or else the team's domestic league; absent when unknown.
   */
  country?: string;
  /**
   * The club's colour as `#rrggbb` (lowercase): ESPN's team `color` (never `alternateColor`),
   * or teams.yaml `colours` when set there; absent when unknown (TheSportsDB-only sides).
   */
  colour?: string;
  /**
   * True for a national team (one seen in a Tier N competition). Its `country` then comes
   * from config/national-teams.yaml, and the PT name is that country's name (`Polónia`).
   */
  national?: boolean;
  links: TeamLinks;
};

export type TeamRef = {
  id: string;
  name: string;
};

export type MatchStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "POSTPONED" | "CANCELLED";

export type TvInfo = {
  channels: string[];
  /**
   * "confirmed" when given for this match (tv-overrides.yaml, or the provider's own
   * listing); "likely" from a rights map in config/broadcasters-*.yaml.
   */
  confidence: "confirmed" | "likely";
};

/** The other countries whose channels are shown, in display order. */
export type TvCountry = "gb" | "es" | "us";

export type TvAbroad = TvInfo & { country: TvCountry };

export type Highlight = {
  url: string;
  title: string;
  channel: string;
};

export type Score = {
  home: number;
  away: number;
  pens?: { home: number; away: number };
  /** True when the match went to extra time (the score is after 120 minutes); absent otherwise. */
  extraTime?: true;
};

export type Match = {
  id: string;
  competitionId: string;
  round?: string;
  /** 1 or 2, only on a two-legged tie of a cup or tournament. */
  leg?: number;
  /** Canonical id of the side that went through, once the tie's series is completed. */
  tieWinnerId?: string;
  kickoffUtc: string;
  status: MatchStatus;
  home: TeamRef;
  away: TeamRef;
  score?: Score;
  tvPt?: TvInfo;
  /** Channels in the UK, Spain and the US, in that order; a country with none is left out. */
  tvAbroad?: TvAbroad[];
  highlight?: Highlight;
  importance: number;
  /** Which provider this match came from, e.g. "football-data". */
  source: string;
  /** A finished match's goals, in match order; absent when the provider gave none. */
  goals?: Goal[];
  /**
   * How far `goals` was filled: "scorers" from the scoreboard only (no assists yet),
   * "full" once the match summary was read (assists where the provider has them).
   */
  goalDetail?: "scorers" | "full";
  /**
   * A finished match's red cards, in match order (a second yellow is a red card too).
   * Set, possibly empty, on every finished ESPN match; absent means never read.
   */
  redCards?: RedCard[];
  /** Set only in the browser, on a match the live check found in play. */
  liveClock?: LiveClock;
};

/** One red card of a finished match. */
export type RedCard = {
  /** As shown, e.g. "12'" or "90'+6'". */
  minute: string;
  side: "home" | "away";
  /**
   * Full name; the UI shortens it to a surname. Ingest keeps only players' cards, but a
   * snapshot from before 2026-11-30 can hold an unnamed (coach's) card, which the UI skips.
   */
  player?: string;
};

/** One goal of a finished match. */
export type Goal = {
  /** As shown, e.g. "13'" or "45+1'". */
  minute: string;
  /** The side the goal counts for (an own goal counts for the other team). */
  side: "home" | "away";
  /** Full name, as the provider gives it; the UI shortens it to a surname. */
  scorer: string;
  /** The provider's player id as "espn-<id>"; absent when it gave none. Ingest only, the UI ignores it. */
  scorerId?: string;
  assist?: string;
  assistId?: string;
  ownGoal: boolean;
  penalty: boolean;
};

/** One phase of a cup or tournament, in the provider's order. */
export type Phase = {
  competitionId: string;
  /** 1 = the first phase; also its key within the competition. */
  order: number;
  /** As the provider names it, e.g. "Semifinals"; the UI translates the names it knows. */
  name: string;
  /** "table": a group or league phase, shown as the standings; "ties": knockout, shown as its matches. */
  kind: "table" | "ties";
  /** The knockout round this phase is (one of the competition's `rounds`); absent for a table phase. */
  round?: RoundId;
  /** A table phase only: the kickoff of its earliest match, UTC ISO; absent when unknown or for a knockout phase. */
  firstKickoffUtc?: string;
  /** The phase's matches, oldest first; always empty for a table phase. */
  matches: Match[];
};

export type ResultLetter = "W" | "D" | "L";

export type StandingRow = {
  competitionId: string;
  group?: string;
  position: number;
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  /** Last 5 league results, computed from matches, most recent last. */
  form: ResultLetter[];
  /** The row's position `movement_days` ago (scripts/ingest/movement.ts); absent when unknown. */
  previousPosition?: number;
  /**
   * Set only in the browser, never by the ingest: the team is playing now and the numbers
   * above include the live score (src/live/table.ts); the letter is how it stands now, which
   * colours the live dot.
   */
  live?: ResultLetter;
};

/** One line of a goals or assists leaderboard. */
export type Leader = {
  playerName: string;
  teamId: string;
  value: number;
};

/** Separate lists: the top assisters are not the top scorers. */
export type CompetitionLeaders = {
  competitionId: string;
  goals: Leader[];
  assists: Leader[];
};

/** Freshness of one competition's data from one provider. */
export type SourceStatus = {
  competitionId: string;
  provider: string;
  /** The last run that fetched this competition successfully. */
  lastSuccessUtc: string;
  /** True when the latest run failed and the data is carried over from lastSuccessUtc. */
  stale: boolean;
};

/** One finished league match, kept for head-to-head tie-breaks. Goals exclude penalty shoot-outs. */
export type LeagueResult = {
  competitionId: string;
  homeId: string;
  awayId: string;
  homeGoals: number;
  awayGoals: number;
};

/** The whole of public/data/dashboard.json: everything the dashboard reads. */
export type Snapshot = {
  /** The last run that changed any data. */
  generatedUtc: string;
  /** The last run that checked, even if nothing changed. Absent in older snapshots. */
  checkedUtc?: string;
  /** In config order, which is the dashboard's left-to-right order. */
  competitions: Competition[];
  teams: Team[];
  standings: StandingRow[];
  /** Matches inside week_window_days around generatedUtc. */
  matches: Match[];
  /** The phases of cups and tournaments; empty for a plain league. */
  phases: Phase[];
  leaders: CompetitionLeaders[];
  /** Every finished match of the season, only for a league whose tiebreak is "head-to-head". Absent in older snapshots. */
  results?: LeagueResult[];
  sources: SourceStatus[];
  /** Team ids from config/teams.yaml, so the UI can tint them. */
  favourites: string[];
  follow: string[];
};

/** The four columns of the feeds view, in display order. */
export type FeedColumnId = "pt-news" | "en-news" | "podcasts" | "youtube";

/** One headline, episode or video: a link out, never read or played inside footdash. */
export type FeedItem = {
  title: string;
  url: string;
  publishedUtc: string;
  /** An image the feed gives (article picture, video thumbnail); absent when none. */
  imageUrl?: string;
  /** Podcasts and videos, when the feed or the Data API gives it. */
  durationSeconds?: number;
};

/** One configured source (an outlet, a podcast, a channel) and its latest items, newest first. */
export type FeedSource = {
  /** From config/feeds.yaml, e.g. "record". */
  id: string;
  name: string;
  column: FeedColumnId;
  /** A podcast's show on Spotify (config `spotify_show`): its items open the Spotify app. */
  spotifyShowId?: string;
  items: FeedItem[];
  /** The last run that read this source successfully. */
  lastSuccessUtc: string;
  /** True when the latest run failed and `items` are carried over from lastSuccessUtc. */
  stale: boolean;
};

/** public/data/feeds.json: written by `pnpm feeds`, apart from the dashboard snapshot. */
export type FeedsSnapshot = {
  generatedUtc: string;
  sources: FeedSource[];
};
