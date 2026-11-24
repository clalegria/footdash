import { pickTableLines } from "../../lib/dashboard.js";
import type { Competition, ResultLetter, StandingRow, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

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
};

/** A funnel: filter the calendar. */
function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinejoin="round" d="M3 4.5h18l-7 8.5v6l-4 1.5V13Z" />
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

/** One competition's header and full table: #, team, played, points, form. */
export function LeagueTable({
  competition,
  rows,
  teams,
  filtered,
  compact,
  onToggleFilter,
  selectedTeamId,
  onSelectTeam,
  moveTo,
  onMove,
}: Props) {
  const { t } = useLang();
  const allLines = pickTableLines(rows, competition.cutLines);
  const lines = compact ? allLines.slice(0, COMPACT_ROWS) : allLines;

  return (
    <>
      <div className="lg-head">
        <h2 title={competition.name}>
          {competition.flag === undefined ? null : (
            <Flag code={competition.flag} title={competition.name} />
          )}
          {competition.name}
        </h2>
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
          <button
            type="button"
            className="lg-btn"
            aria-label={moveTo === "secondary" ? t.moveToSecondary : t.moveToMain}
            title={moveTo === "secondary" ? t.moveToSecondary : t.moveToMain}
            onClick={onMove}
          >
            {moveTo === "secondary" ? <DownIcon /> : <UpIcon />}
          </button>
        )}
      </div>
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
            {lines.map((line) => {
              const row = line.row;
              const team = teams.get(row.teamId);
              const teamName = team?.name ?? row.teamId;
              const selected = selectedTeamId === row.teamId;
              const rowClasses = [line.cutAfter ? "cut" : "", selected ? "sel" : ""]
                .filter((c) => c !== "")
                .join(" ");
              return (
                <tr key={row.teamId} className={rowClasses === "" ? undefined : rowClasses}>
                  <td className="num pos">{row.position}</td>
                  <td title={teamName}>
                    <button
                      type="button"
                      className="team-pick"
                      aria-pressed={selected}
                      aria-label={selected ? t.clearTeamFilter : t.showTeamMatches(teamName)}
                      onClick={() => onSelectTeam(row.teamId)}
                    >
                      {competition.flag === "eu" && hasFlag(team?.country) ? (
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
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
