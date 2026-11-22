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

export type Competition = {
  id: string;
  name: string;
  tier: Tier;
  type: "league" | "cup" | "tournament";
  /** As the provider names it, e.g. "2026-27" or "2026". Never hardcoded. */
  season: string;
  active: boolean;
};

export type TeamLinks = {
  zerozero?: string;
  transfermarkt?: string;
};

export type Team = {
  /** Canonical slug, e.g. "fc-porto" (.claude/rules/ingest.md). */
  id: string;
  name: string;
  shortName: string;
  crestUrl?: string;
  links: TeamLinks;
};

export type TeamRef = {
  id: string;
  name: string;
};

export type MatchStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "POSTPONED" | "CANCELLED";

export type TvInfo = {
  channels: string[];
  /** "confirmed" from tv-overrides.yaml; "likely" from the rights map (docs/design/tv.md). */
  confidence: "confirmed" | "likely";
};

export type Highlight = {
  url: string;
  title: string;
  channel: string;
};

export type Score = {
  home: number;
  away: number;
  pens?: { home: number; away: number };
};

export type Match = {
  id: string;
  competitionId: string;
  round?: string;
  stage?: string;
  kickoffUtc: string;
  status: MatchStatus;
  home: TeamRef;
  away: TeamRef;
  score?: Score;
  tvPt?: TvInfo;
  highlight?: Highlight;
  importance: number;
  /** Which provider this match came from, e.g. "football-data". */
  source: string;
};

export type ResultLetter = "W" | "D" | "L";

export type Trend = {
  direction: "up" | "down" | "flat";
  ppgRecent: number;
  ppgSeason: number;
  /** Position 7 / 28 days ago minus position today; null until history has it. */
  posDelta7: number | null;
  posDelta28: number | null;
};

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
  /** Most recent last. */
  form: ResultLetter[];
  trend: Trend;
};

export type ScorerRow = {
  competitionId: string;
  playerName: string;
  teamId: string;
  goals: number;
  assists?: number;
  penalties?: number;
};
