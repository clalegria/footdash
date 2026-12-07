/**
 * Resolves the TV channels of a match (.claude/rules/ingest.md). Pure: the rights
 * configs are passed in. PT is a manual override (confirmed), else a national team's
 * channels in a Tier N match, else the rights map (likely). UK/ES/US keep the provider's
 * own listing (confirmed), else the rights map (likely). Safe to run twice on the same match.
 */
import type { Match, TvAbroad, TvCountry, TvInfo } from "../../src/model.js";
import type {
  BroadcastersAbroadFile,
  BroadcastersPtFile,
  RightsEntry,
  RightsMap,
  TvOverridesFile,
} from "../lib/config.js";

export type TvConfig = {
  pt: BroadcastersPtFile;
  abroad: BroadcastersAbroadFile;
  overrides: TvOverridesFile;
};

/** Shown in this order. */
const ABROAD_COUNTRIES: TvCountry[] = ["gb", "es", "us"];

/** The channels a rights entry gives this match: the first matching exception, else the default. */
function channelsFromEntry(match: Match, entry: RightsEntry): string[] {
  for (const exception of entry.exceptions) {
    const isHome = exception.team === match.home.id;
    const isAway = exception.team === match.away.id;
    const bothFlagsOff = exception.home !== true && exception.away !== true;
    const applies =
      (exception.home === true && isHome) ||
      (exception.away === true && isAway) ||
      (bothFlagsOff && (isHome || isAway));
    if (applies) return exception.channels;
  }
  return entry.channels;
}

function likelyFromMap(match: Match, map: RightsMap): string[] {
  const entry = map[match.competitionId];
  return entry === undefined ? [] : channelsFromEntry(match, entry);
}

/** The PT channels of a national team in the match (home side first), or none. */
function nationalChannels(match: Match, tv: TvConfig): string[] {
  for (const teamId of [match.home.id, match.away.id]) {
    const channels = tv.pt.national_teams[teamId]?.channels ?? [];
    if (channels.length > 0) return channels;
  }
  return [];
}

/**
 * A copy of the match with tvPt and tvAbroad resolved from scratch. `inNationalCompetition`
 * is true for a Tier N match: a team of `national_teams` playing it gives its channels first.
 */
export function applyTv(match: Match, tv: TvConfig, inNationalCompetition = false): Match {
  // Drop what an earlier run resolved; keep only the provider's confirmed listings.
  const { tvPt: _oldPt, tvAbroad: oldAbroad, ...rest } = match;
  const result: Match = { ...rest };

  const override = tv.overrides.overrides[match.id];
  let pt: TvInfo | undefined;
  if (override !== undefined && override.length > 0) {
    pt = { channels: override, confidence: "confirmed" };
  } else {
    const national = inNationalCompetition ? nationalChannels(match, tv) : [];
    const channels = national.length > 0 ? national : likelyFromMap(match, tv.pt.competitions);
    if (channels.length > 0) pt = { channels, confidence: "likely" };
  }
  if (pt !== undefined) result.tvPt = pt;

  const abroad: TvAbroad[] = [];
  for (const country of ABROAD_COUNTRIES) {
    const provider = oldAbroad?.find((a) => a.country === country && a.confidence === "confirmed");
    if (provider !== undefined && provider.channels.length > 0) {
      abroad.push(provider);
      continue;
    }
    const channels = likelyFromMap(match, tv.abroad.countries[country]);
    if (channels.length > 0) abroad.push({ country, channels, confidence: "likely" });
  }
  if (abroad.length > 0) result.tvAbroad = abroad;

  return result;
}
