/**
 * Shapes shared by the ingest modules. The canonical model itself lives in
 * src/model.ts; these are only the in-between shapes of a run.
 */
import type {
  Competition,
  CompetitionLeaders,
  LeagueResult,
  Match,
  Phase,
  StandingRow,
  Team,
} from "../../src/model.js";

/** A result that can fail without throwing: provider failures are values, never crashes. */
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

/** What a provider hands back for one competition, already in the canonical model. */
export type ProviderCompetition = {
  /** As the provider names it, e.g. "2026-27". */
  season: string;
  /** Every match in the months fetched, not only the week window. */
  matches: Match[];
  /** Cups and tournaments only: every phase, its matches from all the months fetched. */
  phases: Phase[];
  /** Positions straight from the provider; `form` is still empty here. */
  standings: StandingRow[];
  leaders: CompetitionLeaders;
  /** Every team the matches, standings and leaders mention (may repeat). */
  teams: Team[];
};

/** One competition, ready for the snapshot: windowed matches, form filled in. */
export type CompetitionData = {
  competition: Competition;
  teams: Team[];
  standings: StandingRow[];
  /** Only matches inside the week window. */
  matches: Match[];
  /** Phases worth showing: knockout ones with matches, group ones with a table. */
  phases: Phase[];
  leaders: CompetitionLeaders;
  /** Every finished match of the season; only for a head-to-head league, else empty. */
  results: LeagueResult[];
};

/**
 * The outcome of fetching one competition. `provider` is the one that was asked ("espn",
 * "thesportsdb"). "kept" = not fetched this run (a `--competitions` run): carry it over
 * from the previous snapshot exactly as it was.
 */
export type CompetitionResult =
  | { kind: "ok"; competitionId: string; provider: string; data: CompetitionData }
  | { kind: "failed"; competitionId: string; provider: string; error: string }
  | { kind: "kept"; competitionId: string };
