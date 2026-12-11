import type {
  Competition,
  Match,
  Phase,
  Round,
  RoundId,
  RoundThresholds,
  RoundTier,
} from "../model.js";

/**
 * From which round each cup's matches count as secondary and as main whoever plays,
 * remembered between visits. Nothing stored means the defaults from the snapshot
 * (each competition's roundThresholds, from config/competitions.yaml).
 */
const STORAGE_KEY = "footdash.roundThresholds";

/** The key of the earlier choice, one tier per round; read once to convert it, then removed. */
const OLD_STORAGE_KEY = "footdash.roundTiers";

/** The whole choice: for each competition id, its two thresholds. */
export type RoundTiers = Record<string, RoundThresholds>;

/** The earlier choice: for each competition id, its rounds that were main or secondary. */
export type OldRoundTiers = Record<string, Record<string, RoundTier>>;

/** Match ids of the rounds chosen as main and as secondary. */
export type RoundMatches = { main: Set<string>; secondary: Set<string> };

/** The round id for every table phase of a competition (group stage, league phase); not a knockout round. */
export const GROUP_STAGE: RoundId = "group-stage";

/** The rounds every cup shares, in playing order, with the name ESPN gives them. */
export const SHARED_ROUNDS: Round[] = [
  { id: "playoff", name: "Knockout Round Playoffs" },
  { id: "round-of-16", name: "Round of 16" },
  { id: "quarter-final", name: "Quarterfinals" },
  { id: "semi-final", name: "Semifinals" },
  { id: "final", name: "Final" },
];

/** The rounds in playing order, for sorting only; a round not here sorts after these. Not the names: SHARED_ROUNDS gives those. */
const ROUND_ORDER: RoundId[] = [
  "group-stage",
  "playoff",
  "round-of-32",
  "round-of-16",
  "quarter-final",
  "semi-final",
  "3rd-place-match",
  "bronze-medal-match",
  "final",
  "gold-medal-match",
];

function isRoundTier(value: unknown): value is RoundTier {
  return value === "main" || value === "secondary";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads the stored JSON; anything that is not an object of objects gives null, junk entries and thresholds that are not strings are dropped. */
export function parseRoundTiers(raw: string | null): RoundTiers | null {
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!isPlainObject(value)) {
      return null;
    }
    const tiers: RoundTiers = {};
    for (const [competitionId, entry] of Object.entries(value)) {
      if (!isPlainObject(entry)) {
        continue;
      }
      const thresholds: RoundThresholds = {};
      if (typeof entry.secondaryFrom === "string") {
        thresholds.secondaryFrom = entry.secondaryFrom;
      }
      if (typeof entry.mainFrom === "string") {
        thresholds.mainFrom = entry.mainFrom;
      }
      tiers[competitionId] = thresholds;
    }
    return tiers;
  } catch {
    // A broken value means nothing is stored.
  }
  return null;
}

/** Reads the earlier per-round choice; same rules as parseRoundTiers, with a tier per round id. */
export function parseOldRoundTiers(raw: string | null): OldRoundTiers | null {
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!isPlainObject(value)) {
      return null;
    }
    const old: OldRoundTiers = {};
    for (const [competitionId, rounds] of Object.entries(value)) {
      if (!isPlainObject(rounds)) {
        continue;
      }
      const tiers: Record<string, RoundTier> = {};
      for (const [roundId, tier] of Object.entries(rounds)) {
        if (isRoundTier(tier)) {
          tiers[roundId] = tier;
        }
      }
      old[competitionId] = tiers;
    }
    return old;
  } catch {
    // A broken value means nothing is stored.
  }
  return null;
}

/**
 * Turns the earlier per-round choice into thresholds: for each tier, the earliest round set to
 * it, in the competition's offered order. A competition with no round set becomes `{}` (all off);
 * one the snapshot does not have, or a round it does not offer, is dropped.
 */
export function convertOldRoundTiers(
  old: OldRoundTiers,
  competitions: Competition[],
  phases: Phase[],
): RoundTiers {
  const result: RoundTiers = {};
  for (const competition of competitions) {
    const rounds = old[competition.id];
    if (rounds === undefined) {
      continue;
    }
    const thresholds: RoundThresholds = {};
    for (const round of offeredRounds(competition, phases)) {
      const tier = rounds[round.id];
      if (tier === "secondary" && thresholds.secondaryFrom === undefined) {
        thresholds.secondaryFrom = round.id;
      }
      if (tier === "main" && thresholds.mainFrom === undefined) {
        thresholds.mainFrom = round.id;
      }
    }
    result[competition.id] = thresholds;
  }
  return result;
}

/**
 * The stored choice, or null for "use the snapshot defaults"; storage can throw, so it is wrapped.
 * When only the earlier per-round choice is stored, it is converted, saved and removed once.
 */
export function readRoundTiers(competitions: Competition[], phases: Phase[]): RoundTiers | null {
  if (typeof localStorage === "undefined") {
    return null;
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      return parseRoundTiers(stored);
    }
    const old = parseOldRoundTiers(localStorage.getItem(OLD_STORAGE_KEY));
    if (old === null) {
      return null;
    }
    const converted = convertOldRoundTiers(old, competitions, phases);
    saveRoundTiers(converted);
    localStorage.removeItem(OLD_STORAGE_KEY);
    return converted;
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
    localStorage.removeItem(OLD_STORAGE_KEY);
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
    if (competition.roundThresholds !== undefined) {
      tiers[competition.id] = { ...competition.roundThresholds };
    }
  }
  return { ...tiers, ...stored };
}

/** Where a round stands: main from the main threshold on, else secondary from the secondary one on, else "none". A threshold not in `order` is off. */
function tierInOrder(
  thresholds: RoundThresholds | undefined,
  order: RoundId[],
  roundId: RoundId,
): RoundTier | "none" {
  const index = order.indexOf(roundId);
  if (thresholds === undefined || index === -1) {
    return "none";
  }
  const mainIndex = thresholds.mainFrom === undefined ? -1 : order.indexOf(thresholds.mainFrom);
  if (mainIndex !== -1 && index >= mainIndex) {
    return "main";
  }
  const secondaryIndex =
    thresholds.secondaryFrom === undefined ? -1 : order.indexOf(thresholds.secondaryFrom);
  if (secondaryIndex !== -1 && index >= secondaryIndex) {
    return "secondary";
  }
  return "none";
}

/** The ids of a competition's offered rounds, in playing order. */
function roundOrder(competition: Competition, phases: Phase[]): RoundId[] {
  return offeredRounds(competition, phases).map((round) => round.id);
}

/** Where a round stands in the choice, by the competition's offered round order. */
export function roundTierOf(
  tiers: RoundTiers,
  competition: Competition,
  phases: Phase[],
  roundId: RoundId,
): RoundTier | "none" {
  return tierInOrder(tiers[competition.id], roundOrder(competition, phases), roundId);
}

/** A copy of the choice with one threshold set to `roundId`; null turns it off (removes the key). */
export function setRoundThreshold(
  tiers: RoundTiers,
  competitionId: string,
  which: "secondaryFrom" | "mainFrom",
  roundId: RoundId | null,
): RoundTiers {
  const thresholds: RoundThresholds = { ...tiers[competitionId] };
  if (roundId === null) {
    delete thresholds[which];
  } else {
    thresholds[which] = roundId;
  }
  return { ...tiers, [competitionId]: thresholds };
}

/** For a competition with one round: a copy of the choice with that round at `tier`; "none" turns both thresholds off. */
export function setOnlyRoundTier(
  tiers: RoundTiers,
  competitionId: string,
  roundId: RoundId,
  tier: RoundTier | "none",
): RoundTiers {
  const thresholds: RoundThresholds = {};
  if (tier === "secondary") {
    thresholds.secondaryFrom = roundId;
  }
  if (tier === "main") {
    thresholds.mainFrom = roundId;
  }
  return { ...tiers, [competitionId]: thresholds };
}

/**
 * Ids of the matches in phases whose round is main, and secondary, for their competition.
 * The group stage is every table phase: a table phase holds no matches, so its matches are the
 * competition's whose `round` is the table phase's name.
 */
export function roundMatches(
  competitions: Competition[],
  phases: Phase[],
  matches: Match[],
  tiers: RoundTiers,
): RoundMatches {
  const result: RoundMatches = { main: new Set(), secondary: new Set() };
  const orders = new Map<string, RoundId[]>();
  for (const competition of competitions) {
    orders.set(competition.id, roundOrder(competition, phases));
  }
  function tierOf(competitionId: string, roundId: RoundId): RoundTier | "none" {
    return tierInOrder(tiers[competitionId], orders.get(competitionId) ?? [], roundId);
  }
  const tableNames = new Set<string>();
  for (const phase of phases) {
    if (phase.kind === "table") {
      tableNames.add(`${phase.competitionId}|${phase.name}`);
    }
  }
  for (const match of matches) {
    if (match.round === undefined || !tableNames.has(`${match.competitionId}|${match.round}`)) {
      continue;
    }
    const tier = tierOf(match.competitionId, GROUP_STAGE);
    if (tier !== "none") {
      result[tier].add(match.id);
    }
  }
  for (const phase of phases) {
    if (phase.round === undefined) {
      continue;
    }
    const tier = tierOf(phase.competitionId, phase.round);
    if (tier === "none") {
      continue;
    }
    for (const match of phase.matches) {
      result[tier].add(match.id);
    }
  }
  return result;
}

/** Where a round id sits in playing order; rounds that ROUND_ORDER does not know go after them. */
function orderPosition(roundId: RoundId): number {
  const index = ROUND_ORDER.indexOf(roundId);
  return index === -1 ? ROUND_ORDER.length : index;
}

/**
 * The rounds to offer for a competition: its `rounds` in playing order, then any round in its
 * defaults or its phases that those leave out (a snapshot without `rounds`), shared rounds first.
 */
export function offeredRounds(competition: Competition, phases: Phase[]): Round[] {
  const rounds: Round[] = [...(competition.rounds ?? [])];
  const extra: Round[] = [];
  const tablePhase = phases.find(
    (phase) => phase.competitionId === competition.id && phase.kind === "table",
  );
  const hasGroupStage =
    tablePhase !== undefined ||
    competition.roundThresholds?.secondaryFrom === GROUP_STAGE ||
    competition.roundThresholds?.mainFrom === GROUP_STAGE;
  function add(roundId: RoundId, name: string | undefined) {
    const known = [...rounds, ...extra].some((round) => round.id === roundId);
    // The group stage is added first below, not among the knockout rounds.
    if (known || roundId === GROUP_STAGE) {
      return;
    }
    const shared = SHARED_ROUNDS.find((round) => round.id === roundId);
    extra.push({ id: roundId, name: name ?? shared?.name ?? roundId });
  }
  const thresholds = competition.roundThresholds;
  for (const roundId of [thresholds?.secondaryFrom, thresholds?.mainFrom]) {
    if (roundId !== undefined) {
      add(roundId, undefined);
    }
  }
  for (const phase of phases) {
    if (phase.competitionId === competition.id && phase.round !== undefined) {
      add(phase.round, phase.name);
    }
  }
  // Array.prototype.sort is stable, so rounds ROUND_ORDER does not know keep the order found.
  extra.sort((a, b) => orderPosition(a.id) - orderPosition(b.id));
  const offered = [...rounds, ...extra];
  // The group stage is played first.
  if (hasGroupStage) {
    // A league phase keeps its name; any other table phase (a qualifier's table rounds) reads as the group stage.
    const name = tablePhase?.name === "League Phase" ? "League Phase" : "Group";
    offered.unshift({ id: GROUP_STAGE, name });
  }
  return offered;
}

/** The competitions to offer in settings: cups and tournaments, national ones too, with a round to offer; snapshot order. */
export function offeredCompetitions(competitions: Competition[], phases: Phase[]): Competition[] {
  return competitions.filter(
    (competition) =>
      competition.noCard !== true &&
      (competition.type === "cup" || competition.type === "tournament") &&
      offeredRounds(competition, phases).length > 0,
  );
}

/** One block of the cup rounds settings: a heading and the competitions under it. */
export type CupGroup = {
  /** Stable key; also what the heading is looked up by. */
  key: string;
  kind: "uefa" | "host" | "conmebol" | "other" | "national";
  /** The host league's flag code, for kind "host". */
  flag?: string;
  competitions: Competition[];
};

/**
 * Groups the offered competitions for display: UEFA ones first, then each Tier A league's
 * cups (under its country, in the snapshot's order of those leagues), then CONMEBOL, then the
 * rest, then the national teams' competitions (tier N, whatever their flag). `all` is every competition in the snapshot, to find the host leagues.
 */
export function groupOfferedCompetitions(offered: Competition[], all: Competition[]): CupGroup[] {
  const groups: CupGroup[] = [];
  const placed = new Set<string>();

  const national = offered.filter((competition) => competition.tier === "N");
  const club = offered.filter((competition) => competition.tier !== "N");

  const uefa = club.filter((competition) => competition.flag?.startsWith("eu") === true);
  if (uefa.length > 0) {
    groups.push({ key: "uefa", kind: "uefa", competitions: uefa });
  }
  for (const competition of uefa) {
    placed.add(competition.id);
  }

  for (const league of all) {
    if (league.type !== "league" || league.tier !== "A") {
      continue;
    }
    const cups = club.filter(
      (competition) => competition.hostId === league.id && !placed.has(competition.id),
    );
    if (cups.length === 0) {
      continue;
    }
    const group: CupGroup = { key: league.id, kind: "host", competitions: cups };
    if (league.flag !== undefined) {
      group.flag = league.flag;
    }
    groups.push(group);
    for (const cup of cups) {
      placed.add(cup.id);
    }
  }

  const conmebol = club.filter(
    (competition) => competition.flag === "conmebol" && !placed.has(competition.id),
  );
  if (conmebol.length > 0) {
    groups.push({ key: "conmebol", kind: "conmebol", competitions: conmebol });
  }
  for (const competition of conmebol) {
    placed.add(competition.id);
  }

  const other = club.filter((competition) => !placed.has(competition.id));
  if (other.length > 0) {
    groups.push({ key: "other", kind: "other", competitions: other });
  }
  if (national.length > 0) {
    groups.push({ key: "national", kind: "national", competitions: national });
  }
  return groups;
}
