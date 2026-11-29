import type { Competition, KnockoutStage, Phase, RoundInterest, RoundTier } from "../model.js";

/**
 * Which knockout rounds of each cup count as main or secondary matches whoever plays,
 * remembered between visits. Nothing stored means the defaults from the snapshot
 * (each competition's roundInterest, from config/competitions.yaml).
 */
const STORAGE_KEY = "footdash.roundTiers";

/** The whole choice: for each competition id, its rounds that are main or secondary. */
export type RoundTiers = Record<string, RoundInterest>;

/** Match ids of the rounds chosen as main and as secondary. */
export type RoundMatches = { main: Set<string>; secondary: Set<string> };

/** Every knockout round the app knows, in playing order. */
export const STAGE_ORDER: KnockoutStage[] = [
  "playoff",
  "round-of-16",
  "quarter-final",
  "semi-final",
  "final",
];

function isStage(value: string): value is KnockoutStage {
  return STAGE_ORDER.some((stage) => stage === value);
}

function isRoundTier(value: unknown): value is RoundTier {
  return value === "main" || value === "secondary";
}

/** Reads the stored JSON; anything that is not an object of objects gives null, junk entries are dropped. */
export function parseRoundTiers(raw: string | null): RoundTiers | null {
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return null;
    }
    const tiers: RoundTiers = {};
    for (const [competitionId, rounds] of Object.entries(value)) {
      if (typeof rounds !== "object" || rounds === null || Array.isArray(rounds)) {
        continue;
      }
      const interest: RoundInterest = {};
      for (const [stage, tier] of Object.entries(rounds)) {
        if (isStage(stage) && isRoundTier(tier)) {
          interest[stage] = tier;
        }
      }
      tiers[competitionId] = interest;
    }
    return tiers;
  } catch {
    // A broken value means nothing is stored.
  }
  return null;
}

/** The stored choice, or null for "use the snapshot defaults"; storage can throw, so it is wrapped. */
export function readRoundTiers(): RoundTiers | null {
  if (typeof localStorage === "undefined") {
    return null;
  }
  try {
    return parseRoundTiers(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Remembers the choice. Failing to is not worth surfacing. */
export function saveRoundTiers(tiers: RoundTiers): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tiers));
  } catch {
    // Remembering is a convenience.
  }
}

/** Forgets the choice, so the defaults apply again. */
export function clearRoundTiers(): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do.
  }
}

/** Each competition's defaults from the snapshot, with the stored choice on top: a competition the owner has set replaces its defaults. */
export function effectiveRoundTiers(
  stored: RoundTiers | null,
  competitions: Competition[],
): RoundTiers {
  const tiers: RoundTiers = {};
  for (const competition of competitions) {
    if (competition.roundInterest !== undefined) {
      tiers[competition.id] = { ...competition.roundInterest };
    }
  }
  return { ...tiers, ...stored };
}

/** Where a round stands in the choice; a round not listed is "none". */
export function roundTierOf(
  tiers: RoundTiers,
  competitionId: string,
  stage: KnockoutStage,
): RoundTier | "none" {
  return tiers[competitionId]?.[stage] ?? "none";
}

/** A copy of the choice with one round set to `tier`; "none" removes it. */
export function setRoundTier(
  tiers: RoundTiers,
  competitionId: string,
  stage: KnockoutStage,
  tier: RoundTier | "none",
): RoundTiers {
  const rounds: RoundInterest = { ...tiers[competitionId] };
  if (tier === "none") {
    delete rounds[stage];
  } else {
    rounds[stage] = tier;
  }
  return { ...tiers, [competitionId]: rounds };
}

/** Ids of the matches in phases whose stage is set to main, and to secondary, for their competition. */
export function roundMatches(phases: Phase[], tiers: RoundTiers): RoundMatches {
  const result: RoundMatches = { main: new Set(), secondary: new Set() };
  for (const phase of phases) {
    if (phase.stage === undefined) {
      continue;
    }
    const tier = roundTierOf(tiers, phase.competitionId, phase.stage);
    if (tier === "none") {
      continue;
    }
    for (const match of phase.matches) {
      result[tier].add(match.id);
    }
  }
  return result;
}

/** The rounds to offer for a competition, in playing order: those in its phases or its defaults. */
export function offeredStages(competition: Competition, phases: Phase[]): KnockoutStage[] {
  return STAGE_ORDER.filter(
    (stage) =>
      competition.roundInterest?.[stage] !== undefined ||
      phases.some((phase) => phase.competitionId === competition.id && phase.stage === stage),
  );
}

/** The competitions to offer in settings: cups and tournaments, not tier N, with a round to offer; snapshot order. */
export function offeredCompetitions(competitions: Competition[], phases: Phase[]): Competition[] {
  return competitions.filter(
    (competition) =>
      (competition.type === "cup" || competition.type === "tournament") &&
      competition.tier !== "N" &&
      offeredStages(competition, phases).length > 0,
  );
}
