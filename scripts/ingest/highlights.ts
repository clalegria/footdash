/**
 * Matches stored YouTube videos to finished matches (.claude/rules/ingest.md). Pure: the
 * store, the channel config and the team aliases are passed in. A video belongs to a match
 * when it is on a channel covering the competition, is published soon after kickoff, and
 * its title names both teams; a video that fits two matches is used for neither. A second,
 * looser pass then retries the still-bare matches over the videos pass 1 never fitted, with
 * folded spellings and any distinctive single word of a name ("Salzburg", "Beer Sheva").
 * A match with no clear video gets no `highlight` at all: never a guess.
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

/**
 * Words too common to name a club on their own ("Real", "United", "Dinamo"), so pass 2 never
 * takes one as a team's short name. Stored as written; compared after loose folding.
 */
const GENERIC_NAME_WORDS = [
  "afc",
  "kaa",
  "tsg",
  "vfb",
  "vfl",
  "ssc",
  "rcd",
  "club",
  "clube",
  "real",
  "sporting",
  "united",
  "utd",
  "city",
  "town",
  "athletic",
  "atletico",
  "olympique",
  "olympic",
  "inter",
  "racing",
  "deportivo",
  "union",
  "royal",
  "saint",
  "sint",
  "young",
  "boys",
  "rapid",
  "dinamo",
  "dynamo",
  "hapoel",
  "maccabi",
  "red",
  "star",
  "sport",
  "sports",
  "borussia",
  "eintracht",
  "stade",
  "the",
  "and",
  "del",
];

/**
 * Pass 2 spelling: apostrophes removed first ("Be'er" → "beer"), then normalised, then
 * "ph"→"f", "k"→"c", "y"→"i" and a doubled letter made single: "Olympiakos" and "Olympiacos"
 * both become "olimpiacos".
 */
export function looseText(text: string): string {
  return normalizeText(text.replace(/['’‘`]/g, ""))
    .replace(/ph/g, "f")
    .replace(/k/g, "c")
    .replace(/y/g, "i")
    .replace(/([a-z])\1/g, "$1");
}

const LOOSE_GENERIC_WORDS = new Set(GENERIC_NAME_WORDS.map(looseText));

/**
 * Pass 2 names for a team: each loose full name, plus each of its words that is at least 3
 * characters, not a number and not generic ("Salzburg" for "RB Salzburg").
 */
function looseTeamNames(
  teamId: string,
  refName: string,
  teamsById: Map<string, Team>,
  aliases: Record<string, string[]>,
): string[] {
  const team = teamsById.get(teamId);
  const raw = [refName, team?.name ?? "", team?.shortName ?? "", ...(aliases[teamId] ?? [])];
  const names: string[] = [];
  for (const text of raw) {
    const full = looseText(text);
    if (full.length >= 3) names.push(full);
    for (const word of full.split(" ")) {
      if (word.length < 3) continue;
      if (/^[0-9]+$/.test(word)) continue;
      if (LOOSE_GENERIC_WORDS.has(word)) continue;
      names.push(word);
    }
  }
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

/** A usable video with its title already normalised the way the pass wants it. */
type PoolItem = Candidate & { normalizedTitle: string };

type PassResult = {
  /** Match id → every video that fits it. */
  candidatesByMatch: Map<string, Candidate[]>;
  /** Video id → how many of the pass's matches it fits; a video that fits none is absent. */
  matchCountByVideo: Map<string, number>;
};

/** One pass: which of these matches could each video belong to, with the given team names? */
function findCandidates(
  matches: Match[],
  pool: PoolItem[],
  namesFor: (teamId: string, refName: string) => string[],
  input: HighlightsInput,
): PassResult {
  const candidatesByMatch = new Map<string, Candidate[]>();
  const matchCountByVideo = new Map<string, number>();
  for (const match of matches) {
    const homeNames = namesFor(match.home.id, match.home.name);
    const awayNames = namesFor(match.away.id, match.away.name);
    const list: Candidate[] = [];
    for (const item of pool) {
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
  return { candidatesByMatch, matchCountByVideo };
}

/** Per match, the best video that fits no other match of the pass (ambiguous ones are dropped). */
function pickBestByMatch(matches: Match[], pass: PassResult): Map<string, Candidate> {
  const best = new Map<string, Candidate>();
  for (const match of matches) {
    const list = (pass.candidatesByMatch.get(match.id) ?? []).filter(
      (candidate) => pass.matchCountByVideo.get(candidate.video.id) === 1,
    );
    const first = [...list].sort(compareCandidates)[0];
    if (first !== undefined) best.set(match.id, first);
  }
  return best;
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

  const finished = matches.filter(
    (match) => match.status === "FINISHED" && coveredCompetitions.has(match.competitionId),
  );

  // Pass 1: exact names. Which finished matches could each video belong to?
  const strictNames = (teamId: string, refName: string): string[] =>
    teamNames(teamId, refName, teamsById, input.aliases);
  const pass1 = findCandidates(finished, usable, strictNames, input);
  const bestPass1 = pickBestByMatch(finished, pass1);

  // Pass 2: loose names, only for finished matches pass 1 left bare (and not pinned), and only
  // over videos that fit no match in pass 1: a video pass 1 placed or found ambiguous is not reused.
  const looseNames = (teamId: string, refName: string): string[] =>
    looseTeamNames(teamId, refName, teamsById, input.aliases);
  const bareMatches = finished.filter(
    (match) => bestPass1.get(match.id) === undefined && input.overrides[match.id] === undefined,
  );
  const freeVideos = usable
    .filter((item) => !pass1.matchCountByVideo.has(item.video.id))
    .map((item) => ({ ...item, normalizedTitle: looseText(item.video.title) }));
  // Ambiguity counts every finished match, so a loose title that also fits a match pass 1
  // already placed (another channel's copy of it) is never given to a bare one.
  const pass2 = findCandidates(finished, freeVideos, looseNames, input);
  const bestPass2 = pickBestByMatch(bareMatches, pass2);

  // Build the result: a pinned video wins, then the pass 1 pick, then the pass 2 pick.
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
    const best = bestPass1.get(match.id) ?? bestPass2.get(match.id);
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
    .filter((item) => pass1.matchCountByVideo.get(item.video.id) !== 1)
    .filter((item) => pass2.matchCountByVideo.get(item.video.id) !== 1)
    .map((item) => `${item.video.channel}: ${item.video.title}`);

  return { matches: result, report: { matched, finished: finished.length, unmatchedTitles } };
}
