/**
 * When a Tier N (national team) competition is worth fetching. Most of the year they are
 * idle, so an inactive one is refetched only every `national_refetch_days`.
 * Pure: "now" and the previous snapshot are passed in.
 */
import type { Snapshot } from "../../src/model.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * True when a full run should carry this competition over instead of fetching it: it is
 * Tier N, the previous snapshot has it with `active: false`, and its last good fetch is
 * younger than `refetchDays`. Naming it in `--competitions` bypasses this (the caller's job).
 */
export function isNationalFresh(
  tier: string,
  competitionId: string,
  previous: Snapshot | null,
  now: Date,
  refetchDays: number,
): boolean {
  if (tier !== "N" || previous === null) return false;
  const competition = previous.competitions.find((c) => c.id === competitionId);
  if (competition === undefined || competition.active) return false;
  const source = previous.sources.find((s) => s.competitionId === competitionId);
  if (source === undefined) return false;
  const lastSuccess = Date.parse(source.lastSuccessUtc);
  if (Number.isNaN(lastSuccess)) return false;
  return now.getTime() - lastSuccess < refetchDays * DAY_MS;
}
