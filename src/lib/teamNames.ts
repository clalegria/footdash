/**
 * National team names: ESPN gives English ones ("Spain"); in Portuguese they take the
 * country name the flags already use ("Espanha"). Clubs keep their own names.
 */
import type { Team } from "../model.js";
import { DICTIONARY, type Lang } from "./i18n.js";

/** The team's name for the language: a national team's country name in Portuguese, else `team.name`. */
export function teamNameFor(team: Team, lang: Lang): string {
  if (lang === "en" || team.national !== true || team.country === undefined) {
    return team.name;
  }
  return DICTIONARY[lang].countryName[team.country] ?? team.name;
}

/**
 * The teams with national ones renamed for the language (name and shortName both), so every
 * table, calendar line and popup built from them shows the same name. Others are untouched.
 */
export function localiseTeams(teams: Team[], lang: Lang): Team[] {
  return teams.map((team) => {
    const name = teamNameFor(team, lang);
    return name === team.name ? team : { ...team, name, shortName: name };
  });
}
