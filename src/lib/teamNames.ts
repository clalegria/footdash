/**
 * National team names: ESPN gives English ones ("Spain"); in Portuguese they take the
 * country name the flags already use ("Espanha"). A youth side's age is dropped in both
 * languages (the competition says it); only the settings page keeps it. A club has the name
 * ESPN gave (as fixed in config), and in Portuguese its `namePt` when config has one.
 */
import type { Team } from "../model.js";
import { DICTIONARY, type Lang } from "./i18n.js";

/**
 * The team's name for the language. A national team never carries its age ("France U21" is
 * "France"): English is ESPN's name without the age, Portuguese the country name. A club is
 * `team.name`, or its `namePt` in Portuguese.
 */
export function teamNameFor(team: Team, lang: Lang): string {
  if (team.national !== true) {
    return lang === "pt" && team.namePt !== undefined ? team.namePt : team.name;
  }
  const base = team.name.replace(/\s*\bU-?\d{2}$/, "");
  if (lang === "en" || team.country === undefined) {
    return base;
  }
  return DICTIONARY[lang].countryName[team.country] ?? base;
}

/**
 * The teams with national ones, and clubs with a Portuguese name, renamed for the language
 * (name and shortName both), so every table, calendar line and popup built from them shows
 * the same name. Others are untouched.
 */
export function localiseTeams(teams: Team[], lang: Lang): Team[] {
  return teams.map((team) => {
    const name = teamNameFor(team, lang);
    // A club with a PT name is renamed even when it equals the full name (Boro → Middlesbrough).
    const renamed =
      team.national === true ? name !== team.name : lang === "pt" && team.namePt !== undefined;
    return renamed ? { ...team, name, shortName: name } : team;
  });
}

/**
 * The teams named for the settings page, where a youth side sits beside the senior one: a
 * national youth team keeps its age, read from ESPN's name ("Portugal Sub-21" in PT, "Portugal U21" in EN).
 * Everywhere else the competition already says the age, so the plain country name is enough.
 */
export function settingsTeams(teams: Team[], lang: Lang): Team[] {
  return teams.map((team) => {
    const country = teamNameFor(team, lang);
    if (country === team.name) {
      return team;
    }
    if (team.national !== true) {
      return { ...team, name: country, shortName: country };
    }
    const age = /\bU-?(\d{2})$/.exec(team.name);
    const ageNumber = age?.[1];
    const name =
      ageNumber === undefined ? country : DICTIONARY[lang].youthTeamName(country, ageNumber);
    return { ...team, name, shortName: name };
  });
}
