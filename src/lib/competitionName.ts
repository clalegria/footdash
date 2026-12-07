import type { Competition } from "../model.js";
import type { Lang } from "./i18n.js";

/** The name to show for a competition: the Portuguese one in PT when config gave it, else `name`. */
export function competitionName(
  competition: Pick<Competition, "name" | "namePt">,
  lang: Lang,
): string {
  return lang === "pt" ? (competition.namePt ?? competition.name) : competition.name;
}
