import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Fragment, useState } from "react";
import { pickTableLines, type TableLine } from "../../lib/dashboard.js";
import { isContinentalFlag, isEuropeanFlag } from "../../lib/flags.js";
import { currentPhaseIndex, hasPhases } from "../../lib/phases.js";
import { MAX_MAIN } from "../../lib/tablesView.js";
import type { Competition, Phase, ResultLetter, StandingRow, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";
import { PhaseView } from "./PhaseView.js";

/**
 * Last 5 results as ticks on a baseline, oldest to newest. Shape carries the
 * meaning (tick up = win, dot = draw, tick down = loss); colour only backs it up.
 */
function FormMarks({ form }: { form: ResultLetter[] }) {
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

/** Rows shown per table in matches mode. */
const COMPACT_ROWS = 5;

type Props = {
  competition: Competition;
  rows: StandingRow[];
  /** This competition's phases in order; empty for a league. */
  phases: Phase[];
  teams: Map<string, Team>;
  /** Whether the calendar is filtered to this competition. */
  filtered: boolean;
  /** Matches mode: only the top rows, so the table needs no scrolling. */
  compact: boolean;
  onToggleFilter: () => void;
  /** The team chosen for the calendar, if any; its row is highlighted. */
  selectedTeamId: string | null;
  /** A team row was clicked (the same team again clears the choice). */
  onSelectTeam: (teamId: string) => void;
  /** Which view the move button sends the competition to; absent means no button. */
  moveTo?: "main" | "secondary" | undefined;
  onMove?: () => void;
  /** The move button is off: main is full (moving up) or would be left empty (moving down). */
  moveDisabled?: boolean;
  /** Replaces the usual reason shown under a disabled move item. */
  moveReason?: string | undefined;
  /** Swap with the neighbour on the left; absent at the left end, where the button is disabled. */
  onMoveLeft?: (() => void) | undefined;
  /** Swap with the neighbour on the right; absent at the right end, where the button is disabled. */
  onMoveRight?: (() => void) | undefined;
};

/** A funnel: filter the calendar. */
function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinejoin="round" d="M3 4.5h18l-7 8.5v6l-4 1.5V13Z" />
    </svg>
  );
}

/** A trophy: the domestic cups (not built yet). */
function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8"
      />
    </svg>
  );
}

/** Three dots in a row: the options menu. */
function DotsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  );
}

/** A chevron pointing left: swap with the competition on the left. */
function LeftIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
    </svg>
  );
}

/** A chevron pointing right: swap with the competition on the right. */
function RightIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  );
}

/** An arrow pointing down: move to the secondary view. */
function DownIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  );
}

/** An arrow pointing up: move to the main view. */
function UpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

/** Rows of a grouped table (a tournament's group stage): by group, then position. */
function groupedLines(rows: StandingRow[]): TableLine[] {
  const sorted = [...rows].sort(
    (a, b) => (a.group ?? "").localeCompare(b.group ?? "") || a.position - b.position,
  );
  return sorted.map((row) => ({ row, cutAfter: false }));
}

/** One competition's header and full table: #, team, played, points, form. */
export function LeagueTable({
  competition,
  rows,
  phases,
  teams,
  filtered,
  compact,
  onToggleFilter,
  selectedTeamId,
  onSelectTeam,
  moveTo,
  onMove,
  moveDisabled = false,
  moveReason: moveReasonOverride,
  onMoveLeft,
  onMoveRight,
}: Props) {
  const { t } = useLang();
  const moveLabel = moveTo === "secondary" ? t.moveToSecondary : t.moveToMain;
  // Why the move item is off, shown under its label.
  const moveReason = moveReasonOverride ?? (moveTo === "main" ? t.mainFull(MAX_MAIN) : t.mainLast);
  // The cups button is for domestic leagues only, never European ones.
  const showCups = competition.type === "league" && !isEuropeanFlag(competition.flag);
  const grouped = rows.some((r) => r.group !== undefined);
  const allLines = grouped ? groupedLines(rows) : pickTableLines(rows, competition.cutLines);
  const lines = compact && !grouped ? allLines.slice(0, COMPACT_ROWS) : allLines;
  // Cups and tournaments with a knockout browse their phases, starting at the current one.
  const withPhases = hasPhases(phases);
  const [chosenPhase, setChosenPhase] = useState<number | null>(null);
  const phaseIndex = Math.min(chosenPhase ?? currentPhaseIndex(phases), phases.length - 1);
  const phase = withPhases ? phases[phaseIndex] : undefined;

  return (
    <>
      <div className="lg-head">
        <h2 title={competition.name}>
          {competition.flag === undefined ? null : (
            <Flag code={competition.flag} title={competition.name} />
          )}
          {competition.name}
        </h2>
        {showCups ? (
          <button
            type="button"
            className="lg-btn"
            aria-label={t.cupsSoon}
            title={t.cupsSoon}
            disabled
          >
            <TrophyIcon />
          </button>
        ) : null}
        <button
          type="button"
          className="lg-btn"
          aria-pressed={filtered}
          aria-label={filtered ? t.clearFilter : t.filterLeague(competition.name)}
          title={filtered ? t.clearFilter : t.filterLeague(competition.name)}
          onClick={onToggleFilter}
        >
          <FilterIcon />
        </button>
        {moveTo === undefined ? null : (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="lg-btn"
                aria-label={t.moreOptions}
                title={t.moreOptions}
              >
                <DotsIcon />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="menu" align="end" sideOffset={4}>
                <DropdownMenu.Item
                  className="menu-item"
                  disabled={onMoveLeft === undefined}
                  onSelect={onMoveLeft}
                >
                  <LeftIcon />
                  {t.moveLeft}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className="menu-item"
                  disabled={onMoveRight === undefined}
                  onSelect={onMoveRight}
                >
                  <RightIcon />
                  {t.moveRight}
                </DropdownMenu.Item>
                <DropdownMenu.Item className="menu-item" disabled={moveDisabled} onSelect={onMove}>
                  {moveTo === "secondary" ? <DownIcon /> : <UpIcon />}
                  <span>
                    {moveLabel}
                    {moveDisabled ? <span className="menu-item-reason">{moveReason}</span> : null}
                  </span>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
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
          showClubFlags={isContinentalFlag(competition.flag)}
          selectedTeamId={selectedTeamId}
          onSelectTeam={onSelectTeam}
        />
      ) : (
        <div className="tbl-scroll">
          <table className="tbl">
            <colgroup>
              <col className="c-pos" />
              <col />
              <col className="c-j" />
              <col className="c-pts" />
              <col className="c-form" />
            </colgroup>
            <thead>
              <tr>
                <th className="num">{t.colPosition}</th>
                <th />
                <th className="num">{t.colPlayed}</th>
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
                const selected = selectedTeamId === row.teamId;
                const rowClasses = [line.cutAfter ? "cut" : "", selected ? "sel" : ""]
                  .filter((c) => c !== "")
                  .join(" ");
                return (
                  <Fragment key={row.teamId}>
                    {newGroup && row.group !== undefined ? (
                      <tr className="grp">
                        <td colSpan={5}>{t.groupLabel(row.group)}</td>
                      </tr>
                    ) : null}
                    <tr className={rowClasses === "" ? undefined : rowClasses}>
                      <td className="num pos">{row.position}</td>
                      <td title={teamName}>
                        <button
                          type="button"
                          className="team-pick"
                          aria-pressed={selected}
                          aria-label={selected ? t.clearTeamFilter : t.showTeamMatches(teamName)}
                          onClick={() => onSelectTeam(row.teamId)}
                        >
                          {isContinentalFlag(competition.flag) && hasFlag(team?.country) ? (
                            <Flag
                              code={team.country}
                              title={t.countryName[team.country] ?? team.country}
                            />
                          ) : null}
                          {team?.shortName ?? row.teamId}
                        </button>
                      </td>
                      <td className="num">{row.played}</td>
                      <td className="num pts">{row.points}</td>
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
