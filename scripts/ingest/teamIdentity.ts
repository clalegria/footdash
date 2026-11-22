/**
 * Team identity (.claude/rules/ingest.md): the canonical id is a slug such as
 * "fc-porto". Teams listed in config/teams.yaml keep the slug the owner chose;
 * every other team gets a slug made from its ESPN name.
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

/** Keeps the first team seen for each id, in order. */
export function uniqueTeams(teams: Team[]): Team[] {
  const seen = new Set<string>();
  const result: Team[] = [];
  for (const team of teams) {
    if (seen.has(team.id)) continue;
    seen.add(team.id);
    result.push(team);
  }
  return result;
}
