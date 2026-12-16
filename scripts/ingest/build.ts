/**
 * Turns what a provider returned for one competition into the snapshot's pieces:
 * keeps the week window's matches, fills in form, decides whether the competition
 * is active. Pure: "now" is always passed in.
 */
import type {
  EspnLive,
  LeagueResult,
  Match,
  Phase,
  Round,
  RoundThresholds,
  StandingRow,
  TablesView,
  Team,
} from "../../src/model.js";
import type { CompetitionConfig } from "../lib/config.js";
import { isInWindow, windowAround } from "../probe/window.js";
import { computeForm } from "./form.js";
import { uniqueTeams } from "./teamIdentity.js";
import type { CompetitionData, ProviderCompetition } from "./types.js";

export type DayWindow = { past: number; future: number };

export type Windows = {
  /** teams.yaml week_window_days: which matches go in the snapshot. */
  week: DayWindow;
  /** competitions.yaml active_window_days: when a competition counts as active. */
  active: DayWindow;
  /** competitions.yaml movement_days: how far back the table arrows look. */
  movementDays: number;
};

function matchesInWindow(matches: Match[], now: Date, days: DayWindow): Match[] {
  const window = windowAround(now, days.past, days.future);
  return matches.filter((match) => isInWindow(match.kickoffUtc, window));
}

/** Config's `rounds` as a field for Competition: `{ roundThresholds }` with the thresholds it sets, or nothing. */
export function roundThresholdsField(config: CompetitionConfig): {
  roundThresholds?: RoundThresholds;
} {
  if (config.rounds === undefined) return {};
  const thresholds: RoundThresholds = {};
  if (config.rounds.secondary_from !== undefined) {
    thresholds.secondaryFrom = config.rounds.secondary_from;
  }
  if (config.rounds.main_from !== undefined) {
    thresholds.mainFrom = config.rounds.main_from;
  }
  return { roundThresholds: thresholds };
}

/** Config's `calendar: secondary` as a field for Competition: `{ calendarSecondary: true }` when set, or nothing. */
export function calendarField(config: CompetitionConfig): { calendarSecondary?: boolean } {
  return config.calendar === "secondary" ? { calendarSecondary: true } : {};
}

/** Config's `card: false` as a field for Competition: `{ noCard: true }` when set, or nothing. */
export function cardField(config: CompetitionConfig): { noCard?: boolean } {
  return config.card === false ? { noCard: true } : {};
}

/** Config's `flag_mark` as a field for Competition: `{ flagMark }` when set, or nothing. */
export function flagMarkField(config: CompetitionConfig): { flagMark?: string } {
  return config.flag_mark === undefined ? {} : { flagMark: config.flag_mark };
}

/** Config's `age_group` as a field for Competition: `{ ageGroup: true }` when set, or nothing. */
export function ageGroupField(config: CompetitionConfig): { ageGroup?: boolean } {
  return config.age_group === true ? { ageGroup: true } : {};
}

/** Config's `qualifier` as a field for Competition: `{ qualifier: true }` when set, or nothing. */
export function qualifierField(config: CompetitionConfig): { qualifier?: boolean } {
  return config.qualifier === true ? { qualifier: true } : {};
}

/** Config's `occasional` as a field for Competition: `{ occasional: true }` when set, or nothing. */
export function occasionalField(config: CompetitionConfig): { occasional?: boolean } {
  return config.occasional === true ? { occasional: true } : {};
}

/** Config's `name_pt` as a field for Competition: `{ namePt }` when set, or nothing. */
export function namePtField(config: CompetitionConfig): { namePt?: string } {
  return config.name_pt === undefined ? {} : { namePt: config.name_pt };
}

/**
 * `inProgress` for Competition: only a Tier N competition has it, true when a match of the
 * edition is still SCHEDULED after now, however far ahead (set on a match or in a phase).
 */
export function inProgressField(
  config: CompetitionConfig,
  matches: Match[],
  phases: Phase[],
  now: Date,
): { inProgress?: true } {
  if (config.tier !== "N") return {};
  const upcoming = [...matches, ...phases.flatMap((phase) => phase.matches)].some(
    (match) => match.status === "SCHEDULED" && Date.parse(match.kickoffUtc) > now.getTime(),
  );
  return upcoming ? { inProgress: true } : {};
}

/** The league that lists this cup in its `cups:`, if any. */
export function hostOf(
  config: CompetitionConfig,
  competitions: CompetitionConfig[],
): CompetitionConfig | undefined {
  return competitions.find((c) => c.cups?.includes(config.id) === true);
}

/** `hostId` for Competition: the id of the hosting league, or nothing. */
export function hostIdField(host: CompetitionConfig | undefined): { hostId?: string } {
  return host === undefined ? {} : { hostId: host.id };
}

/** `espn` for Competition: the ESPN slugs of the live check (league, then qualifying), or nothing without an ESPN slug. */
export function espnLiveField(config: CompetitionConfig): { espn?: EspnLive } {
  const slug = config.providers.espn;
  if (slug === undefined) return {};
  const slugs = [slug];
  if (config.providers.espn_qualifying !== undefined) slugs.push(config.providers.espn_qualifying);
  return { espn: { slugs, assists: config.espn_assists } };
}

/** `tiebreak` for Competition: set only when config says head-to-head or wins, else nothing (goal difference). */
export function tiebreakField(config: CompetitionConfig): { tiebreak?: "head-to-head" | "wins" } {
  if (config.tiebreak === "head-to-head" || config.tiebreak === "wins") {
    return { tiebreak: config.tiebreak };
  }
  return {};
}

/**
 * Every finished match of the season with a score, for the browser to order a head-to-head
 * table by when live scores change it. Only a head-to-head league has any; knockout matches
 * (those in a "ties" phase) never count. Goals exclude penalty shoot-outs.
 */
export function leagueResultsOf(
  config: CompetitionConfig,
  matches: Match[],
  phases: Phase[],
): LeagueResult[] {
  if (config.tiebreak !== "head-to-head") return [];
  const knockoutIds = new Set(
    phases
      .filter((phase) => phase.kind === "ties")
      .flatMap((phase) => phase.matches.map((m) => m.id)),
  );
  const results: LeagueResult[] = [];
  for (const match of matches) {
    if (match.status !== "FINISHED" || match.score === undefined) continue;
    if (knockoutIds.has(match.id)) continue;
    results.push({
      competitionId: config.id,
      homeId: match.home.id,
      awayId: match.away.id,
      homeGoals: match.score.home,
      awayGoals: match.score.away,
    });
  }
  return results;
}

/** The tables view a competition starts in: config's `view`, else by tier; a hosted cup takes its host's. */
export function defaultViewOf(config: CompetitionConfig, host?: CompetitionConfig): TablesView {
  if (host !== undefined) return defaultViewOf(host);
  if (config.view !== undefined) return config.view;
  if (config.tier === "N") return "national";
  if (config.tier === "A") return "main";
  return "secondary";
}

/**
 * The phases worth keeping, built from every match fetched (not the week window): a
 * knockout phase with at least one match, a table phase when the competition has a table.
 * In a new season with nothing played yet (no knockout match, no game in the table) the
 * previous phases stay, so the last final is shown until the new edition starts. Within the
 * same edition the fetch wins: its placeholder ties are gone once the provider drops them.
 */
function keepPhases(
  fetched: Phase[],
  standings: StandingRow[],
  previousPhases: Phase[],
  newEdition: boolean,
): { phases: Phase[]; usedPrevious: boolean } {
  const hasTies = fetched.some((phase) => phase.kind === "ties" && phase.matches.length > 0);
  const hasPlayed = standings.some((row) => row.played > 0);
  if (newEdition && fetched.length > 0 && !hasTies && !hasPlayed && previousPhases.length > 0) {
    return { phases: previousPhases, usedPrevious: true };
  }
  const phases = fetched.filter((phase) =>
    phase.kind === "ties" ? phase.matches.length > 0 : standings.length > 0,
  );
  return { phases, usedPrevious: false };
}

/**
 * Each table phase with the kickoff of its earliest match (a match's round is its table
 * phase's name), so the UI can say when a stage that has not started begins. A knockout
 * phase, or a table phase with no matching match, comes back unchanged.
 */
export function withFirstKickoffs(phases: Phase[], matches: Match[]): Phase[] {
  return phases.map((phase) => {
    if (phase.kind !== "table") return phase;
    let first: string | undefined;
    for (const match of matches) {
      if (match.round !== phase.name) continue;
      if (first === undefined || match.kickoffUtc < first) first = match.kickoffUtc;
    }
    if (first === undefined) return phase;
    const { matches: phaseMatches, ...rest } = phase;
    return { ...rest, firstKickoffUtc: first, matches: phaseMatches };
  });
}

/** Every knockout round of the calendar in playing order, played or not; none for a league. */
function roundsOf(fetched: Phase[]): Round[] {
  const rounds: Round[] = [];
  for (const phase of fetched) {
    if (phase.kind !== "ties" || phase.round === undefined) continue;
    if (rounds.some((round) => round.id === phase.round)) continue;
    rounds.push({ id: phase.round, name: phase.name });
  }
  return rounds;
}

/** What the previous snapshot held for this competition and the next build may keep. */
export type PreviousCompetition = {
  phases: Phase[];
  rounds?: Round[] | undefined;
  /** The previous edition's label: phases carry over only into the same edition. */
  season?: string | undefined;
  /** The previous snapshot's teams, for the clubs of carried-over matches. */
  teams?: Team[] | undefined;
};

/**
 * Whether a competition needs its whole season fetched: it has no phases yet, or a
 * finished ESPN match was stored before red cards were read (`redCards` absent). After
 * one full-history run every finished match has the field, so this can't fire again.
 */
export function needsFullHistory(previousPhases: Phase[], previousMatches: Match[]): boolean {
  if (previousPhases.length === 0) return true;
  return previousMatches.some(
    (match) =>
      match.status === "FINISHED" && match.source === "espn" && match.redCards === undefined,
  );
}

/**
 * A Tier C cup fetches only the window's months, so its earlier rounds come from the
 * previous snapshot: its knockout matches join the fetched phases, by round id. A fetched
 * match replaces a previous one with the same id; a previous phase whose round the fetch
 * does not know stays. Nothing carries over into a new edition.
 */
export function carryOverPhases(
  fetched: Phase[],
  previous: Phase[],
  sameEdition: boolean,
): Phase[] {
  if (!sameEdition || !fetched.some((phase) => phase.kind === "ties")) return fetched;
  const fetchedIds = new Set(fetched.flatMap((phase) => phase.matches.map((match) => match.id)));
  const carried = (round: string): Match[] =>
    previous
      .filter((phase) => phase.kind === "ties" && phase.round === round)
      .flatMap((phase) => phase.matches)
      .filter((match) => !fetchedIds.has(match.id));
  const merged = fetched.map((phase) => {
    if (phase.kind !== "ties" || phase.round === undefined) return phase;
    const matches = [...phase.matches, ...carried(phase.round)];
    matches.sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
    return { ...phase, matches };
  });
  const knownRounds = new Set(fetched.map((phase) => phase.round));
  const extra = previous.filter(
    (phase) => phase.kind === "ties" && phase.round !== undefined && !knownRounds.has(phase.round),
  );
  return [...merged, ...extra].sort((a, b) => a.order - b.order);
}

export function buildCompetitionData(
  config: CompetitionConfig,
  provider: ProviderCompetition,
  now: Date,
  windows: Windows,
  /** This competition's phases and rounds in the previous snapshot. */
  previous: PreviousCompetition = { phases: [] },
  /** The league that lists this cup in `cups:`, if any. */
  host?: CompetitionConfig,
): CompetitionData {
  const weekMatches = matchesInWindow(provider.matches, now, windows.week);
  // "Active" comes from fixtures near now, never from the season label.
  const active = matchesInWindow(provider.matches, now, windows.active).length > 0;

  // Form looks at every match fetched (back to the season's start), not the week window.
  // The movement arrows are not set here: index.ts recomputes them on every run (movement.ts).
  const standings: StandingRow[] = provider.standings.map((row) => ({
    ...row,
    form: computeForm(provider.matches, row.teamId, now),
  }));

  // A Tier C cup's earlier rounds come from the previous snapshot (same edition only).
  const fetchedPhases =
    config.tier === "C"
      ? carryOverPhases(provider.phases, previous.phases, previous.season === provider.season)
      : provider.phases;
  const kept = keepPhases(
    fetchedPhases,
    provider.standings,
    previous.phases,
    previous.season !== provider.season,
  );
  // Kept previous phases too: a new edition not started yet keeps them, and its first kickoff is the news.
  const phases = withFirstKickoffs(kept.phases, provider.matches);
  // The rounds stay with the phases: when the previous phases are kept, so are their rounds.
  const fetchedRounds = roundsOf(fetchedPhases);
  const rounds =
    kept.usedPrevious && previous.rounds !== undefined ? previous.rounds : fetchedRounds;

  // Only teams that the snapshot actually mentions.
  const referenced = new Set<string>();
  for (const row of standings) referenced.add(row.teamId);
  for (const match of [...weekMatches, ...phases.flatMap((phase) => phase.matches)]) {
    referenced.add(match.home.id);
    referenced.add(match.away.id);
  }
  for (const leader of [...provider.leaders.goals, ...provider.leaders.assists]) {
    referenced.add(leader.teamId);
  }
  const candidates = uniqueTeams([...provider.teams, ...(previous.teams ?? [])]);
  const teams: Team[] = candidates.filter((team) => referenced.has(team.id));

  return {
    competition: {
      id: config.id,
      name: config.name,
      ...namePtField(config),
      tier: config.tier,
      type: config.type,
      season: provider.season,
      active,
      ...inProgressField(config, provider.matches, phases, now),
      code: config.code,
      ...(config.flag !== undefined ? { flag: config.flag } : {}),
      ...flagMarkField(config),
      ...ageGroupField(config),
      ...qualifierField(config),
      ...occasionalField(config),
      cutLines: config.cut_lines,
      ...tiebreakField(config),
      defaultView: defaultViewOf(config, host),
      ...roundThresholdsField(config),
      ...calendarField(config),
      ...cardField(config),
      ...(rounds.length > 0 ? { rounds } : {}),
      ...hostIdField(host),
      ...espnLiveField(config),
    },
    teams,
    standings,
    matches: weekMatches,
    phases,
    leaders: provider.leaders,
    results: leagueResultsOf(config, provider.matches, provider.phases),
  };
}
