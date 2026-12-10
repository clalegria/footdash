import { pickedProps } from "../../lib/clubColour.js";
import { liveMinuteLabel, withClockStatus } from "../../lib/dashboard.js";
import { tiesOf } from "../../lib/phases.js";
import { formatKickoffTime, formatMatchDay } from "../../lib/time.js";
import type { Match, Phase, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

type Props = {
  phase: Phase;
  teams: Map<string, Team>;
  /** Show each club's country flag before its name (continental competitions). */
  showClubFlags: boolean;
  /** Without `onSelectTeam` the teams are plain text (the expand popup). */
  selectedTeamId?: string | null | undefined;
  onSelectTeam?: ((teamId: string) => void) | undefined;
};

/** A knockout phase: one block per tie, one line per leg. Scrolls inside the card. */
export function PhaseView({ phase, teams, showClubFlags, selectedTeamId, onSelectTeam }: Props) {
  const { t, lang } = useLang();
  const ties = tiesOf(phase);
  // Read when drawn: the dashboard redraws every minute, which moves a live minute on.
  const now = new Date();

  function teamButton(teamId: string, winnerId: string | undefined) {
    const team = teams.get(teamId);
    const name = team?.name ?? teamId;
    const selected = selectedTeamId === teamId;
    const flag =
      showClubFlags && hasFlag(team?.country) ? (
        <Flag code={team.country} title={t.countryName[team.country] ?? team.country} />
      ) : null;
    if (onSelectTeam === undefined) {
      return (
        <span
          className={teamId === winnerId ? "team-pick plain win" : "team-pick plain"}
          title={name}
        >
          {flag}
          {team?.shortName ?? teamId}
        </span>
      );
    }
    // A picked team with a colour fills with it; without one it keeps the green fill.
    const picked = selected ? pickedProps(team?.colour) : undefined;
    const classes = [
      "team-pick",
      teamId === winnerId ? "win" : "",
      selected ? "sel" : "",
      picked?.className ?? "",
    ]
      .filter((c) => c !== "")
      .join(" ");
    return (
      <button
        type="button"
        className={classes}
        style={picked?.style}
        title={name}
        aria-pressed={selected}
        aria-label={selected ? t.clearTeamFilter : t.showTeamMatches(name)}
        onClick={() => onSelectTeam(teamId)}
      >
        {flag}
        {team?.shortName ?? teamId}
      </button>
    );
  }

  function middle(match: Match): string {
    if (match.status === "POSTPONED" || match.status === "CANCELLED") {
      return t.statusShort[match.status];
    }
    if (match.score === undefined) {
      return formatKickoffTime(match.kickoffUtc);
    }
    // Extra time only: a shoot-out is already in the tie's summary line.
    const aet = match.score.extraTime === true && match.score.pens === undefined;
    return `${match.score.home}–${match.score.away}${aet ? ` ${t.aetShort}` : ""}`;
  }

  return (
    <div className="tbl-scroll ties">
      {ties.map((tie) => {
        const lastLeg = tie.legs[tie.legs.length - 1];
        const pens = lastLeg?.score?.pens;
        // The last leg's penalties are from its home side's view; show them first-team first.
        const pensText =
          pens === undefined || lastLeg === undefined
            ? ""
            : lastLeg.home.id === tie.firstTeamId
              ? `${pens.home}–${pens.away}`
              : `${pens.away}–${pens.home}`;
        const aggregateText =
          tie.aggregate === undefined ? "" : `${tie.aggregate.first}–${tie.aggregate.second}`;
        const summary = [
          tie.aggregate === undefined ? "" : `${t.aggregate} ${aggregateText}`,
          pensText === "" ? "" : `(${pensText} ${t.pensShort})`,
        ]
          .filter((part) => part !== "")
          .join(" ");
        return (
          <div className="tie" key={tie.legs.map((m) => m.id).join("+")}>
            {tie.legs.map((leg) => {
              // Live as the calendar has it: the live check said so, or the clock says it has kicked off.
              const match = withClockStatus(leg, now);
              const live = match.status === "LIVE";
              return (
                <div className={live ? "tie-leg live" : "tie-leg"} key={match.id}>
                  <span className="tie-day">
                    {formatMatchDay(match.kickoffUtc, now, lang)}
                    {live ? (
                      <>
                        <span className="live-dot" title={t.liveNow} aria-hidden="true" />
                        {match.liveClock === undefined
                          ? t.statusLong.LIVE
                          : liveMinuteLabel(match.liveClock, now, t)}
                      </>
                    ) : null}
                  </span>
                  <span className="tie-home">{teamButton(match.home.id, tie.winnerId)}</span>
                  <span className="tie-score">{middle(match)}</span>
                  <span className="tie-away">{teamButton(match.away.id, tie.winnerId)}</span>
                </div>
              );
            })}
            {summary === "" ? null : <div className="tie-agg">{summary}</div>}
          </div>
        );
      })}
    </div>
  );
}
