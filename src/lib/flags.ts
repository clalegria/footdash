import type { Competition } from "../model.js";

/** True for the plain European flag ("eu") and its variants ("eu-ucl", "eu-uel", "eu-uecl"). */
export function isEuropeanFlag(code: string | undefined): boolean {
  if (code === undefined) return false;
  return code === "eu" || code.startsWith("eu-");
}

/** True for a multi-country competition whose clubs get their own flag: European ones, "conmebol", the other confederations and "world". */
export function isContinentalFlag(code: string | undefined): boolean {
  if (isEuropeanFlag(code)) return true;
  return (
    code === "conmebol" ||
    code === "world" ||
    code === "caf" ||
    code === "afc" ||
    code === "concacaf" ||
    code === "ofc"
  );
}

/** Whether a competition's table shows each team's flag: continental clubs and national teams. */
export function showsTeamFlags(competition: Pick<Competition, "tier" | "flag">): boolean {
  return competition.tier === "N" || isContinentalFlag(competition.flag);
}
