/**
 * Turns what a provider returned for one competition into the snapshot's pieces:
 * keeps the week window's matches, fills in form, decides whether the competition
 * is active. Pure: "now" is always passed in.
 */
import type { Match, StandingRow, TablesView, Team } from "../../src/model.js";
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

/** The tables view a competition starts in: config's `view`, else by tier. */
export function defaultViewOf(config: CompetitionConfig): TablesView {
  if (config.view !== undefined) return config.view;
  if (config.tier === "N") return "national";
  if (config.tier === "A") return "main";
  return "secondary";
}

export function buildCompetitionData(
  config: CompetitionConfig,
  provider: ProviderCompetition,
  now: Date,
  windows: Windows,
): CompetitionData {
  const weekMatches = matchesInWindow(provider.matches, now, windows.week);
  // "Active" comes from fixtures near now, never from the season label.
  const active = matchesInWindow(provider.matches, now, windows.active).length > 0;

  // Form looks at every match fetched (back to the season's start), not the week window.
  const standings: StandingRow[] = provider.standings.map((row) => ({
    ...row,
    form: computeForm(provider.matches, row.teamId, now),
  }));

  // Only teams that the snapshot actually mentions.
  const referenced = new Set<string>();
  for (const row of standings) referenced.add(row.teamId);
  for (const match of weekMatches) {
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
    },
    teams,
    standings,
    matches: weekMatches,
    leaders: provider.leaders,
  };
}
