import { Fragment, useState } from "react";
import { pickedProps, rowProps } from "../../lib/clubColour.js";
import { pickTableLines, type TableLine } from "../../lib/dashboard.js";
import { showsTeamFlags } from "../../lib/flags.js";
import { currentPhaseIndex, hasPhases, upcomingStart } from "../../lib/phases.js";
import { formatMatchDay } from "../../lib/time.js";
import type { Competition, Phase, ResultLetter, StandingRow, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";
import { LeftIcon, RightIcon } from "./icons.js";
import { PhaseView } from "./PhaseView.js";

/**
 * Last 5 results as ticks on a baseline, oldest to newest. Shape carries the
 * meaning (tick up = win, dot = draw, tick down = loss); colour only backs it up.
 */
export function FormMarks({ form }: { form: ResultLetter[] }) {
  const { t } = useLang();
  const words = form.map((letter) => t.form[letter]).join(" ");
  return (
    <svg width="25" height="13" viewBox="0 0 25 13" role="img">
      <title>{`${t.colForm}: ${words}`}</title>
      <line className="fb" x1="0" x2="25" y1="6.5" y2="6.5" />
      {form.map((letter, i) => {
        // Right-aligned when there are fewer than 5 results.
        const cx = (5 - form.length + i) * 5 + 2.5;
        const key = `${i}-${letter}`;
        if (letter === "W") {
          return <rect key={key} className="fw" x={cx - 1.1} y={1.5} width={2.2} height={4.5} />;
        }
        if (letter === "L") {
          return <rect key={key} className="fl" x={cx - 1.1} y={7} width={2.2} height={4.5} />;
        }
        return <circle key={key} className="fd" cx={cx} cy={6.5} r={1.5} />;
      })}
    </svg>
  );
}

/** True when the row's position differs from `movement_days` ago. */
function hasMoved(row: StandingRow): boolean {
  return row.previousPosition !== undefined && row.previousPosition !== row.position;
}

/**
 * ▲ green or ▼ red when the team's position differs from `movement_days` ago; nothing when
 * it is the same or unknown. The shape carries the meaning, colour only backs it up.
 */
function MovementArrow({ row, reserve }: { row: StandingRow; reserve: boolean }) {
  const { t } = useLang();
  const from = row.previousPosition;
  if (from === undefined || from === row.position) {
    // An empty slot of the same width keeps the names lined up, but only in a table that has
    // an arrow somewhere; a table without any keeps its names next to the position.
    return reserve ? <span className="mv" aria-hidden="true" /> : null;
  }
  const up = from > row.position;
  return (
    <span
      className={up ? "mv mv-up" : "mv mv-down"}
      role="img"
      aria-label={up ? t.movedUp(from) : t.movedDown(from)}
      title={up ? t.movedUp(from) : t.movedDown(from)}
    >
      {up ? "▲" : "▼"}
    </span>
  );
}

/** Rows shown per table in matches mode. */
const COMPACT_ROWS = 5;

/** Rows of a grouped table (a tournament's group stage): by group, then position. */
export function groupedLines(rows: StandingRow[]): TableLine[] {
  const sorted = [...rows].sort(
    (a, b) => (a.group ?? "").localeCompare(b.group ?? "") || a.position - b.position,
  );
  return sorted.map((row) => ({ row, cutAfter: false }));
}

type Props = {
  competition: Competition;
  rows: StandingRow[];
  /** The competition's phases in order; empty for a league. */
  phases: Phase[];
  teams: Map<string, Team>;
  /** Matches mode: only the top rows, so the table needs no scrolling. */
  compact: boolean;
  /** The expand popup: every column, and teams as plain text when `onSelectTeam` is absent. */
  full?: boolean;
  selectedTeamId?: string | null | undefined;
  onSelectTeam?: ((teamId: string) => void) | undefined;
};

/**
 * What sits under a card's header: the phase bar (‹ name ›) with its ties or table for a
 * competition with a knockout, else the standings table. Shared by the league, tournament
 * and cup cards. The phase starts at the current one and is not remembered; give the
 * component a new `key` to start over.
 */
export function PhaseBrowser({
  competition,
  rows,
  phases,
  teams,
  compact,
  full = false,
  selectedTeamId,
  onSelectTeam,
}: Props) {
  const { lang, t } = useLang();
  const grouped = rows.some((r) => r.group !== undefined);
  const allLines = grouped ? groupedLines(rows) : pickTableLines(rows, competition.cutLines);
  const lines = compact && !grouped ? allLines.slice(0, COMPACT_ROWS) : allLines;
  const anyMoved = lines.some((line) => hasMoved(line.row));
  // Cups and tournaments with a knockout browse their phases, starting at the current one.
  const withPhases = hasPhases(phases);
  const [chosenPhase, setChosenPhase] = useState<number | null>(null);
  const now = new Date();
  const phaseIndex = Math.min(chosenPhase ?? currentPhaseIndex(phases, now), phases.length - 1);
  const phase = withPhases ? phases[phaseIndex] : undefined;
  // The line sits inside the scroll box, not between it and the bar, which the card's CSS
  // sizes by adjacency (`.phase-bar + .tbl-scroll`).
  // With no knockout phase yet there is no bar, but a group stage still says when it starts.
  const tablePhase = phase ?? phases.find((p) => p.kind === "table");
  const starts = tablePhase === undefined ? undefined : upcomingStart(tablePhase, now);

  return (
    <>
      {phase === undefined ? null : (
        <div className="phase-bar">
          <button
            type="button"
            className="lg-btn"
            aria-label={t.prevPhase}
            title={t.prevPhase}
            disabled={phaseIndex <= 0}
            onClick={() => setChosenPhase(phaseIndex - 1)}
          >
            <LeftIcon />
          </button>
          <span className="phase-name">{t.phaseName[phase.name] ?? phase.name}</span>
          <button
            type="button"
            className="lg-btn"
            aria-label={t.nextPhase}
            title={t.nextPhase}
            disabled={phaseIndex >= phases.length - 1}
            onClick={() => setChosenPhase(phaseIndex + 1)}
          >
            <RightIcon />
          </button>
        </div>
      )}
      {phase?.kind === "ties" ? (
        <PhaseView
          phase={phase}
          teams={teams}
          showClubFlags={showsTeamFlags(competition)}
          selectedTeamId={selectedTeamId}
          onSelectTeam={onSelectTeam}
        />
      ) : (
        <div className="tbl-scroll">
          {starts === undefined ? null : (
            <div className="phase-starts">{t.phaseStarts(formatMatchDay(starts, now, lang))}</div>
          )}
          <table className={full ? "tbl tbl-full" : "tbl"}>
            {full ? null : (
              <colgroup>
                <col className="c-pos" />
                <col />
                <col className="c-j" />
                <col className="c-pts" />
                <col className="c-form" />
              </colgroup>
            )}
            <thead>
              <tr>
                <th className="num">{t.colPosition}</th>
                <th />
                <th className="num">{t.colPlayed}</th>
                {full ? (
                  <>
                    <th className="num">{t.colWon}</th>
                    <th className="num">{t.colDrawn}</th>
                    <th className="num">{t.colLost}</th>
                    <th className="num">{t.colGoalsFor}</th>
                    <th className="num">{t.colGoalsAgainst}</th>
                    <th className="num">{t.colGoalDiff}</th>
                  </>
                ) : null}
                <th className="num">{t.colPoints}</th>
                <th>{t.colForm}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => {
                const row = line.row;
                const newGroup = grouped && row.group !== lines[i - 1]?.row.group;
                const team = teams.get(row.teamId);
                const teamName = team?.name ?? row.teamId;
                const selected = onSelectTeam !== undefined && selectedTeamId === row.teamId;
                // A picked club with a colour fills its row with it; the leader gets a thin bar of its
                // colour; the others stay plain.
                const picked = selected ? pickedProps(team?.colour) : undefined;
                const leader = !selected && row.position === 1 ? rowProps(team?.colour) : undefined;
                const flag =
                  showsTeamFlags(competition) && hasFlag(team?.country) ? (
                    <Flag code={team.country} title={t.countryName[team.country] ?? team.country} />
                  ) : null;
                const shortName = team?.shortName ?? row.teamId;
                // A live row puts the dot after the name in a flex line, so a long name truncates
                // on its own and the dot stays visible; the other rows are plain inline text.
                const teamLabel =
                  row.live !== undefined ? (
                    <span className="team-line">
                      {flag}
                      <span className="team-text">{shortName}</span>
                      <span
                        className={`live-dot live-${row.live}`}
                        title={t.liveNow}
                        aria-hidden="true"
                      />
                    </span>
                  ) : (
                    <>
                      {flag}
                      {shortName}
                    </>
                  );
                const rowClasses = [
                  line.cutAfter ? "cut" : "",
                  row.live !== undefined ? "live" : "",
                  selected ? "sel" : "",
                  picked?.className ?? "",
                  leader?.className ?? "",
                ]
                  .filter((c) => c !== "")
                  .join(" ");
                return (
                  <Fragment key={row.teamId}>
                    {newGroup && row.group !== undefined ? (
                      <tr className="grp">
                        <td colSpan={full ? 10 : 4}>{t.groupLabel(row.group)}</td>
                        {/* Its own cell under the form column, so the label never spans a hidden column. */}
                        <td />
                      </tr>
                    ) : null}
                    <tr
                      className={rowClasses === "" ? undefined : rowClasses}
                      style={picked?.style ?? leader?.style}
                    >
                      <td className="num pos">{row.position}</td>
                      <td title={teamName}>
                        <span className="team-cell">
                          <MovementArrow row={row} reserve={anyMoved} />
                          {onSelectTeam === undefined ? (
                            <span className="team-pick plain">{teamLabel}</span>
                          ) : (
                            <button
                              type="button"
                              className="team-pick"
                              aria-pressed={selected}
                              aria-label={
                                selected ? t.clearTeamFilter : t.showTeamMatches(teamName)
                              }
                              onClick={() => onSelectTeam(row.teamId)}
                            >
                              {teamLabel}
                            </button>
                          )}
                        </span>
                      </td>
                      <td className="num live-n">{row.played}</td>
                      {full ? (
                        <>
                          <td className="num live-n">{row.won}</td>
                          <td className="num live-n">{row.drawn}</td>
                          <td className="num live-n">{row.lost}</td>
                          <td className="num live-n">{row.gf}</td>
                          <td className="num live-n">{row.ga}</td>
                          <td className="num live-n">{row.gd}</td>
                        </>
                      ) : null}
                      <td className="num pts live-n">{row.points}</td>
                      <td>
                        <FormMarks form={row.form} />
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
