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

/**
 * The teams named for the settings page, where a youth side sits beside the senior one: a
 * national youth team keeps its age ("Portugal Sub-21" in PT; EN keeps ESPN's "Portugal U21").
 * Everywhere else the competition already says the age, so the plain country name is enough.
 */
export function settingsTeams(teams: Team[], lang: Lang): Team[] {
  return teams.map((team) => {
    const country = teamNameFor(team, lang);
    if (country === team.name) {
      return team;
    }
    const age = /\bU-?(\d{2})$/.exec(team.name);
    const ageNumber = age?.[1];
    const name =
      ageNumber === undefined ? country : DICTIONARY[lang].youthTeamName(country, ageNumber);
    return { ...team, name, shortName: name };
  });
}
