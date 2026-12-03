/**
 * Matches stored YouTube videos to finished matches (.claude/rules/ingest.md). Pure: the
 * store, the channel config and the team aliases are passed in. A video belongs to a match
 * when it is on a channel covering the competition, is published soon after kickoff, and
 * its title names both teams; a video that fits two matches is used for neither. A match
 * with no clear video gets no `highlight` at all: never a guess.
 */
import type { Match, Team } from "../../src/model.js";
import type { HighlightChannelsFile } from "../lib/config.js";
import type { StoredVideo } from "./highlightStore.js";

/** What matching needs besides the snapshot. */
export type HighlightsInput = {
  videos: StoredVideo[];
  /** The channels in config order: that order breaks ties between two videos. */
  channels: HighlightChannelsFile["channels"];
  /** Canonical team slug → aliases from teams.yaml. */
  aliases: Record<string, string[]>;
  /** How long after kickoff a video can still be that match's highlight. */
  maxHours: number;
  /** Canonical match id → YouTube video id, from highlight-overrides.yaml: wins over matching. */
  overrides: Record<string, string>;
};

export type HighlightReport = {
  /** Matches that got a highlight. */
  matched: number;
  /** Finished matches in competitions some channel covers. */
  finished: number;
  /** "Channel: title" of highlight videos that fit no match or several, for the owner to add aliases. */
  unmatchedTitles: string[];
};

/** Words that mark a match highlight (PT, ES, EN, IT, FR, DE), already normalised. */
const HIGHLIGHT_WORDS = [
  "resumo",
  "resumen",
  "highlights",
  "melhores momentos",
  "sintesi",
  "resume",
  "zusammenfassung",
  "extended highlights",
  "ozet",
  "ozeti",
];

/** Words that mark something else about a match (interviews, previews, single goals), normalised. */
const EXCLUDED_WORDS = [
  "interview",
  "entrevista",
  "flash",
  "conferencia",
  "conference",
  "conferenza",
  "antevisao",
  "preview",
  "reacao",
  "reaction",
  "golo",
  "golos",
  "gol",
  "gols",
  "goal",
  "goals",
  "treino",
  "training",
  // CONMEBOL: shoot-out clips ("DISPUTA DE PÊNALTIS | A X B").
  "penaltis",
  "penales",
  // Turkish (beIN): post-match statements, goals compilations, refereeing panels, fan shows.
  "aciklamalari",
  "golleri",
  "pozisyonlari",
  "taraftar",
];

/**
 * Words that mark another team or sport with the same club names: excluded even when the
 * title also has a highlight word ("Highlights Ajax Vrouwen - ADO Den Haag").
 */
const OTHER_TEAM_WORDS = [
  "vrouwen",
  "frauen",
  "women",
  "jong",
  "basketbol",
  // CONMEBOL Libertadores Feminina (PT and ES spellings) and futsal, same club names.
  "feminina",
  "femenina",
  "feminino",
  "femenino",
  "futsal",
];

/** Lowercase, no diacritics, every run of other characters one space: "Résumé!" → "resume". */
export function normalizeText(text: string): string {
  return text
    .replace(/ı/g, "i") // Turkish dotless i has no accent for NFD to strip: "Kasımpaşa"
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Whole-word test on normalised text: "porto" is in "fc porto 1" but not in "oporto". */
function containsWords(normalizedTitle: string, normalizedName: string): boolean {
  return ` ${normalizedTitle} `.includes(` ${normalizedName} `);
}

export type TitleClass = "highlight" | "excluded" | "plain";

/**
 * "highlight" has a highlight word; "excluded" has an interview/preview/goal word and no
 * highlight word, or any other-team word; "plain" has neither (Ligue 1 titles are just
 * `A - B (2-3) | Week 11`); only a channel with `plain_titles: true` may use a plain title.
 */
export function classifyTitle(title: string): TitleClass {
  const normalized = normalizeText(title);
  if (OTHER_TEAM_WORDS.some((word) => containsWords(normalized, word))) return "excluded";
  if (HIGHLIGHT_WORDS.some((word) => containsWords(normalized, word))) return "highlight";
  if (EXCLUDED_WORDS.some((word) => containsWords(normalized, word))) return "excluded";
  return "plain";
}

/** True when the title has a highlight word; the probe uses it too. */
export function isHighlightTitle(title: string): boolean {
  return classifyTitle(title) === "highlight";
}

/** Names a title may use for a team, normalised; names under 3 characters are ignored. */
function teamNames(
  teamId: string,
  refName: string,
  teamsById: Map<string, Team>,
  aliases: Record<string, string[]>,
): string[] {
  const team = teamsById.get(teamId);
  const raw = [refName, team?.name ?? "", team?.shortName ?? "", ...(aliases[teamId] ?? [])];
  const names = raw.map(normalizeText).filter((name) => name.length >= 3);
  return [...new Set(names)];
}

type Candidate = { video: StoredVideo; titleClass: TitleClass; channelIndex: number };

/** Channel covers the competition, published within the window, title names both teams. */
function isCandidateFor(
  match: Match,
  homeNames: string[],
  awayNames: string[],
  video: StoredVideo,
  normalizedTitle: string,
  channelCompetitions: string[],
  maxHours: number,
): boolean {
  if (!channelCompetitions.includes(match.competitionId)) return false;
  const published = Date.parse(video.publishedUtc);
  const kickoff = Date.parse(match.kickoffUtc);
  if (published < kickoff || published > kickoff + maxHours * 60 * 60 * 1000) return false;
  const hasHome = homeNames.some((name) => containsWords(normalizedTitle, name));
  const hasAway = awayNames.some((name) => containsWords(normalizedTitle, name));
  return hasHome && hasAway;
}

/** Best candidate first: highlight class, then channel order, then earliest, then id. */
function compareCandidates(a: Candidate, b: Candidate): number {
  const classRank = (c: Candidate): number => (c.titleClass === "highlight" ? 0 : 1);
  if (classRank(a) !== classRank(b)) return classRank(a) - classRank(b);
  if (a.channelIndex !== b.channelIndex) return a.channelIndex - b.channelIndex;
  if (a.video.publishedUtc !== b.video.publishedUtc) {
    return a.video.publishedUtc < b.video.publishedUtc ? -1 : 1;
  }
  return a.video.id < b.video.id ? -1 : 1;
}

/**
 * Sets `highlight` on every match that has a clear video and removes it from the rest, so a
 * run starts from scratch. Returns the matches in their original order, plus a report.
 */
export function applyHighlights(
  matches: Match[],
  teams: Team[],
  input: HighlightsInput,
): { matches: Match[]; report: HighlightReport } {
  const teamsById = new Map<string, Team>();
  for (const team of teams) teamsById.set(team.id, team);

  const channelIndex = new Map<string, number>();
  input.channels.forEach((channel, index) => {
    channelIndex.set(channel.name, index);
  });
  const coveredCompetitions = new Set(input.channels.flatMap((channel) => channel.competitions));

  // Videos that can be used at all: a configured channel, not an interview/preview/goal clip,
  // and a plain title (no highlight word) only from a channel flagged `plain_titles`.
  // A video pinned to a match by an override is out of the automatic pool.
  const overriddenIds = new Set(Object.values(input.overrides));
  const usable = input.videos.flatMap((video) => {
    if (overriddenIds.has(video.id)) return [];
    const index = channelIndex.get(video.channel);
    const titleClass = classifyTitle(video.title);
    if (index === undefined || titleClass === "excluded") return [];
    if (titleClass === "plain" && input.channels[index]?.plain_titles !== true) return [];
    return [
      { video, titleClass, channelIndex: index, normalizedTitle: normalizeText(video.title) },
    ];
  });

  // First pass: which finished matches could each video belong to?
  const candidatesByMatch = new Map<string, Candidate[]>();
  const matchCountByVideo = new Map<string, number>();
  const finished = matches.filter(
    (match) => match.status === "FINISHED" && coveredCompetitions.has(match.competitionId),
  );
  for (const match of finished) {
    const homeNames = teamNames(match.home.id, match.home.name, teamsById, input.aliases);
    const awayNames = teamNames(match.away.id, match.away.name, teamsById, input.aliases);
    const list: Candidate[] = [];
    for (const item of usable) {
      const competitions = input.channels[item.channelIndex]?.competitions ?? [];
      if (
        isCandidateFor(
          match,
          homeNames,
          awayNames,
          item.video,
          item.normalizedTitle,
          competitions,
          input.maxHours,
        )
      ) {
        list.push(item);
        matchCountByVideo.set(item.video.id, (matchCountByVideo.get(item.video.id) ?? 0) + 1);
      }
    }
    candidatesByMatch.set(match.id, list);
  }

  // Second pass: drop ambiguous videos, pick the best of the rest.
  let matched = 0;
  const result = matches.map((match): Match => {
    const { highlight: _old, ...rest } = match;
    const pinnedId = input.overrides[match.id];
    if (pinnedId !== undefined) {
      matched += 1;
      const stored = input.videos.find((video) => video.id === pinnedId);
      return {
        ...rest,
        highlight: {
          url: `https://www.youtube.com/watch?v=${pinnedId}`,
          title: stored?.title ?? `${match.home.name} - ${match.away.name}`,
          channel: stored?.channel ?? "YouTube",
        },
      };
    }
    const list = (candidatesByMatch.get(match.id) ?? []).filter(
      (candidate) => matchCountByVideo.get(candidate.video.id) === 1,
    );
    const best = [...list].sort(compareCandidates)[0];
    if (best === undefined) return { ...rest };
    matched += 1;
    return {
      ...rest,
      highlight: {
        url: `https://www.youtube.com/watch?v=${best.video.id}`,
        title: best.video.title,
        channel: best.video.channel,
      },
    };
  });

  // Report: highlight-class videos that fit no match (or several) since the oldest finished match.
  const oldestKickoff = Math.min(...finished.map((match) => Date.parse(match.kickoffUtc)));
  const unmatchedTitles = usable
    .filter((item) => item.titleClass === "highlight")
    .filter((item) => Date.parse(item.video.publishedUtc) >= oldestKickoff)
    .filter((item) => matchCountByVideo.get(item.video.id) !== 1)
    .map((item) => `${item.video.channel}: ${item.video.title}`);

  return { matches: result, report: { matched, finished: finished.length, unmatchedTitles } };
}
