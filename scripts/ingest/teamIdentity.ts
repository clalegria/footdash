/**
 * Team identity (.claude/rules/ingest.md): the canonical id is a slug such as
 * "fc-porto". Teams listed in config/teams.yaml keep the slug the owner chose;
 * every other team gets a slug made from its ESPN name. A provider with names only
 * (TheSportsDB) is matched by name, see `resolveTeamByName`.
 *
 * If two different ESPN teams would get the same slug, the first keeps it, the
 * second gets "<slug>-<espnId>", and the clash is recorded so the owner can map
 * the team in config/teams.yaml. Nothing is ever matched by fuzzy guessing.
 */
import type { Team } from "../../src/model.js";
import type { TeamsFile } from "../lib/config.js";

/** "Atlético de Madrid" -> "atletico-de-madrid". */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Run-wide state: which ESPN id owns which slug. Create one per run. */
export type TeamResolver = {
  /** ESPN team id -> canonical slug, for every team resolved so far. */
  slugByEspnId: Map<string, string>;
  /** Canonical slug -> ESPN team id that owns it ("" for a config team with no ESPN id). */
  ownerBySlug: Map<string, string>;
  /** One human-readable line per clash, for docs/unmatched-teams.md. */
  collisions: string[];
};

export function createTeamResolver(teams: TeamsFile["teams"]): TeamResolver {
  const resolver: TeamResolver = {
    slugByEspnId: new Map(),
    ownerBySlug: new Map(),
    collisions: [],
  };
  for (const [slug, team] of Object.entries(teams)) {
    const espnId = team.providers.espn;
    if (espnId === undefined) {
      resolver.ownerBySlug.set(slug, "");
    } else {
      resolver.slugByEspnId.set(String(espnId), slug);
      resolver.ownerBySlug.set(slug, String(espnId));
    }
  }
  return resolver;
}

/** The canonical id for an ESPN team. Same input always gives the same answer within a run. */
export function resolveTeamId(resolver: TeamResolver, espnId: string, displayName: string): string {
  const known = resolver.slugByEspnId.get(espnId);
  if (known !== undefined) return known;

  const slug = slugify(displayName);
  const owner = resolver.ownerBySlug.get(slug);
  if (owner === undefined) {
    resolver.slugByEspnId.set(espnId, slug);
    resolver.ownerBySlug.set(slug, espnId);
    return slug;
  }

  const withId = `${slug}-${espnId}`;
  resolver.slugByEspnId.set(espnId, withId);
  resolver.ownerBySlug.set(withId, espnId);
  const ownerText = owner === "" ? "a team in config/teams.yaml" : `ESPN id ${owner}`;
  resolver.collisions.push(
    `ESPN id ${espnId} "${displayName}" -> ${withId} (the slug "${slug}" belongs to ${ownerText})`,
  );
  return withId;
}

/** What `resolveTeamByName` found: the team, and a line for docs/unmatched-teams.md when the name was not matched. */
export type NamedTeam = { team: Team; note: string | null };

/** A Team made from a provider's name and badge only, as ESPN's normalize builds one. */
function teamFromName(id: string, name: string, badge: string | undefined): Team {
  const team: Team = {
    id,
    name,
    shortName: name,
    abbreviation: id
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase(),
    links: {},
  };
  if (badge !== undefined && badge !== "") team.crestUrl = badge;
  return team;
}

/**
 * The canonical team for a provider that gives names and no ids (TheSportsDB). Both sides are
 * compared through `slugify`, by exact equality only:
 * 1. a config/teams.yaml team whose slug, name or alias matches gives its slug;
 * 2. else a known team (the previous snapshot's) whose id, name or short name matches, if
 *    exactly one distinct id does;
 * 3. else (no match, or more than one) the slug of the name, with a note for the owner.
 * A known team is returned as it is, so its crest and country carry over.
 */
export function resolveTeamByName(
  name: string,
  badge: string | undefined,
  competitionId: string,
  teams: TeamsFile["teams"],
  known: Team[],
): NamedTeam {
  const key = slugify(name);

  const configSlugs = Object.entries(teams)
    .filter(
      ([slug, team]) =>
        slugify(slug) === key ||
        slugify(team.name) === key ||
        team.aliases.some((alias) => slugify(alias) === key),
    )
    .map(([slug]) => slug);
  if (configSlugs.length === 1) {
    const slug = configSlugs[0] ?? key;
    return {
      team: known.find((team) => team.id === slug) ?? teamFromName(slug, name, badge),
      note: null,
    };
  }

  let candidates = configSlugs;
  if (candidates.length === 0) {
    const knownMatches = known.filter(
      (team) =>
        slugify(team.id) === key || slugify(team.name) === key || slugify(team.shortName) === key,
    );
    candidates = [...new Set(knownMatches.map((team) => team.id))];
    const only = knownMatches[0];
    if (candidates.length === 1 && only !== undefined) return { team: only, note: null };
  }

  const prefix = `TheSportsDB "${name}" (${competitionId}) -> ${key}:`;
  const note =
    candidates.length === 0
      ? `${prefix} no team in teams.yaml or the snapshot has that name; add it as an alias in config/teams.yaml`
      : `${prefix} the name matches more than one team (${candidates.join(", ")}); make the aliases in config/teams.yaml distinct`;
  return { team: teamFromName(key, name, badge), note };
}

/**
 * Keeps the first team seen for each id, in order. A later duplicate's colour fills a
 * kept team that has none (only the scoreboard carries one, and standings may come first).
 */
export function uniqueTeams(teams: Team[]): Team[] {
  const result: Team[] = [];
  const indexById = new Map<string, number>();
  for (const team of teams) {
    const index = indexById.get(team.id);
    if (index === undefined) {
      indexById.set(team.id, result.length);
      result.push(team);
      continue;
    }
    const kept = result[index];
    if (kept !== undefined && kept.colour === undefined && team.colour !== undefined) {
      result[index] = { ...kept, colour: team.colour };
    }
  }
  return result;
}
