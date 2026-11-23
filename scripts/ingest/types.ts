/**
 * Shapes shared by the ingest modules. The canonical model itself lives in
 * src/model.ts; these are only the in-between shapes of a run.
 */
import type { Competition, CompetitionLeaders, Match, StandingRow, Team } from "../../src/model.js";

/** A result that can fail without throwing: provider failures are values, never crashes. */
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

/** What a provider hands back for one competition, already in the canonical model. */
export type ProviderCompetition = {
  /** As the provider names it, e.g. "2026-27". */
  season: string;
  /** Every match in the months fetched, not only the week window. */
  matches: Match[];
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
  leaders: CompetitionLeaders;
};

/**
 * The outcome of fetching one competition. "kept" = not fetched this run (a
 * `--competitions` run): carry it over from the previous snapshot exactly as it was.
 */
export type CompetitionResult =
  | { kind: "ok"; competitionId: string; data: CompetitionData }
  | { kind: "failed"; competitionId: string; error: string }
  | { kind: "kept"; competitionId: string };
