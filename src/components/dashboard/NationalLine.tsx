import { useState } from "react";
import { competitionName } from "../../lib/competitionName.js";
import { nationalStatus } from "../../lib/national.js";
import { formatMonthYear } from "../../lib/time.js";
import type { Competition, Phase, StandingRow, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";
import { ExpandDialog, type ExpandExtra } from "./ExpandDialog.js";

type Props = {
  competition: Competition;
  rows: StandingRow[];
  phases: Phase[];
  teams: Map<string, Team>;
  /** What the popup shows besides the table; its matches and clock also give the status. */
  expand: ExpandExtra;
};

/**
 * An inactive national competition (or occasional club one, e.g. the Club World Cup) as two lines: flag and name, then its status (next
 * match's month, last winner or season). It opens the same popup as a card's expand button.
 */
export function NationalLine({ competition, rows, phases, teams, expand }: Props) {
  const { lang, t } = useLang();
  const [open, setOpen] = useState(false);
  const status = nationalStatus(competition, phases, expand.matches, expand.now);
  let text: string;
  if (status.kind === "next") {
    text = t.nationalNext(formatMonthYear(status.kickoffUtc, lang));
  } else if (status.kind === "winner") {
    const names = status.teamIds.map((id) => teams.get(id)?.name ?? id);
    text = t.nationalWinner(names, status.year);
  } else {
    text = status.year;
  }
  return (
    <>
      <button
        type="button"
        className="nat-line"
        aria-label={t.nationalLineOpen(competitionName(competition, lang), text)}
        title={competitionName(competition, lang)}
        onClick={() => setOpen(true)}
      >
        <span className="nat-top">
          <span className="nat-flag">
            {hasFlag(competition.flag) ? (
              <span className="flag-box">
                <Flag code={competition.flag} title={competitionName(competition, lang)} />
                {competition.flagMark === undefined ? null : (
                  <span className="flag-mark">{competition.flagMark}</span>
                )}
              </span>
            ) : (
              competition.code
            )}
          </span>
          <span className="nat-name">{competitionName(competition, lang)}</span>
        </span>
        <span className="nat-status">{text}</span>
      </button>
      <ExpandDialog
        open={open}
        onOpenChange={setOpen}
        competition={competition}
        rows={rows}
        phases={phases}
        teams={teams}
        extra={expand}
      />
    </>
  );
}
