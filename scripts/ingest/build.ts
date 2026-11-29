/**
 * Turns what a provider returned for one competition into the snapshot's pieces:
 * keeps the week window's matches, fills in form, decides whether the competition
 * is active. Pure: "now" is always passed in.
 */
import type {
  KnockoutStage,
  Match,
  Phase,
  RoundInterest,
  StandingRow,
  TablesView,
  Team,
} from "../../src/model.js";
import type { CompetitionConfig } from "../lib/config.js";
import { isInWindow, windowAround } from "../probe/window.js";
import { computeForm } from "./form.js";
import type { CompetitionData, ProviderCompetition } from "./types.js";

export type DayWindow = { past: number; future: number };

export type Windows = {
  /** teams.yaml week_window_days: which matches go in the snapshot. */
  week: DayWindow;
  /** competitions.yaml active_window_days: when a competition counts as active. */
  active: DayWindow;
};

function matchesInWindow(matches: Match[], now: Date, days: DayWindow): Match[] {
  const window = windowAround(now, days.past, days.future);
  return matches.filter((match) => isInWindow(match.kickoffUtc, window));
}

const KNOCKOUT_STAGES: KnockoutStage[] = [
  "playoff",
  "round-of-16",
  "quarter-final",
  "semi-final",
  "final",
];

/** Config's `rounds` as a field for Competition: `{ roundInterest }` with the stages it sets, or nothing. */
export function roundInterestField(config: CompetitionConfig): { roundInterest?: RoundInterest } {
  if (config.rounds === undefined) return {};
  const roundInterest: RoundInterest = {};
  for (const stage of KNOCKOUT_STAGES) {
    const tier = config.rounds[stage];
    if (tier !== undefined) roundInterest[stage] = tier;
  }
  return { roundInterest };
}

/** The tables view a competition starts in: config's `view`, else by tier. */
export function defaultViewOf(config: CompetitionConfig): TablesView {
  if (config.view !== undefined) return config.view;
  if (config.tier === "N") return "national";
  if (config.tier === "A") return "main";
  return "secondary";
}

/**
 * The phases worth keeping, built from every match fetched (not the week window): a
 * knockout phase with at least one match, a table phase when the competition has a table.
 * In a new season with nothing played yet (no knockout match, no game in the table) the
 * previous phases stay, so the last final is shown until the new edition starts.
 */
function keepPhases(fetched: Phase[], standings: StandingRow[], previousPhases: Phase[]): Phase[] {
  const hasTies = fetched.some((phase) => phase.kind === "ties" && phase.matches.length > 0);
  const hasPlayed = standings.some((row) => row.played > 0);
  if (fetched.length > 0 && !hasTies && !hasPlayed && previousPhases.length > 0) {
    return previousPhases;
  }
  return fetched.filter((phase) =>
    phase.kind === "ties" ? phase.matches.length > 0 : standings.length > 0,
  );
}

export function buildCompetitionData(
  config: CompetitionConfig,
  provider: ProviderCompetition,
  now: Date,
  windows: Windows,
  /** This competition's phases in the previous snapshot. */
  previousPhases: Phase[] = [],
): CompetitionData {
  const weekMatches = matchesInWindow(provider.matches, now, windows.week);
  // "Active" comes from fixtures near now, never from the season label.
  const active = matchesInWindow(provider.matches, now, windows.active).length > 0;

  // Form looks at every match fetched (back to the season's start), not the week window.
  const standings: StandingRow[] = provider.standings.map((row) => ({
    ...row,
    form: computeForm(provider.matches, row.teamId, now),
  }));

  const phases = keepPhases(provider.phases, provider.standings, previousPhases);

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
  const teams: Team[] = provider.teams.filter((team) => referenced.has(team.id));

  return {
    competition: {
      id: config.id,
      name: config.name,
      tier: config.tier,
      type: config.type,
      season: provider.season,
      active,
      code: config.code,
      ...(config.flag !== undefined ? { flag: config.flag } : {}),
      cutLines: config.cut_lines,
      defaultView: defaultViewOf(config),
      ...roundInterestField(config),
    },
    teams,
    standings,
    matches: weekMatches,
    phases,
    leaders: provider.leaders,
  };
}
