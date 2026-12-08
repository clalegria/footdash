import type {
  Competition,
  Match,
  Phase,
  Round,
  RoundId,
  RoundInterest,
  RoundTier,
} from "../model.js";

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
      for (const [roundId, tier] of Object.entries(rounds)) {
        if (isRoundTier(tier)) {
          interest[roundId] = tier;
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
  roundId: RoundId,
): RoundTier | "none" {
  return tiers[competitionId]?.[roundId] ?? "none";
}

/** A copy of the choice with one round set to `tier`; "none" removes it. */
export function setRoundTier(
  tiers: RoundTiers,
  competitionId: string,
  roundId: RoundId,
  tier: RoundTier | "none",
): RoundTiers {
  const rounds: RoundInterest = { ...tiers[competitionId] };
  if (tier === "none") {
    delete rounds[roundId];
  } else {
    rounds[roundId] = tier;
  }
  return { ...tiers, [competitionId]: rounds };
}

/**
 * Ids of the matches in phases whose round is set to main, and to secondary, for their competition.
 * The group stage is every table phase: a table phase holds no matches, so its matches are the
 * competition's whose `round` is the table phase's name.
 */
export function roundMatches(phases: Phase[], matches: Match[], tiers: RoundTiers): RoundMatches {
  const result: RoundMatches = { main: new Set(), secondary: new Set() };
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
    const tier = roundTierOf(tiers, match.competitionId, GROUP_STAGE);
    if (tier !== "none") {
      result[tier].add(match.id);
    }
  }
  for (const phase of phases) {
    if (phase.round === undefined) {
      continue;
    }
    const tier = roundTierOf(tiers, phase.competitionId, phase.round);
    if (tier === "none") {
      continue;
    }
    for (const match of phase.matches) {
      result[tier].add(match.id);
    }
  }
  return result;
}

/** Where a round id sits among the shared ones; rounds that are not shared go after them. */
function sharedPosition(roundId: RoundId): number {
  const index = SHARED_ROUNDS.findIndex((round) => round.id === roundId);
  return index === -1 ? SHARED_ROUNDS.length : index;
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
    tablePhase !== undefined || competition.roundInterest?.[GROUP_STAGE] !== undefined;
  function add(roundId: RoundId, name: string | undefined) {
    const known = [...rounds, ...extra].some((round) => round.id === roundId);
    // The group stage is added first below, not among the knockout rounds.
    if (known || roundId === GROUP_STAGE) {
      return;
    }
    const shared = SHARED_ROUNDS.find((round) => round.id === roundId);
    extra.push({ id: roundId, name: name ?? shared?.name ?? roundId });
  }
  for (const roundId of Object.keys(competition.roundInterest ?? {})) {
    add(roundId, undefined);
  }
  for (const phase of phases) {
    if (phase.competitionId === competition.id && phase.round !== undefined) {
      add(phase.round, phase.name);
    }
  }
  // Array.prototype.sort is stable, so rounds that are not shared keep the order found.
  extra.sort((a, b) => sharedPosition(a.id) - sharedPosition(b.id));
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
