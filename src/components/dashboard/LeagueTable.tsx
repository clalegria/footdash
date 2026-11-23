import { pickTableLines } from "../../lib/dashboard.js";
import type { Competition, ResultLetter, StandingRow, Team } from "../../model.js";
import { Flag } from "../Flag.js";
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

type Props = {
  competition: Competition;
  rows: StandingRow[];
  teams: Map<string, Team>;
  favourites: Set<string>;
  follow: Set<string>;
  /** Whether the calendar is filtered to this competition. */
  filtered: boolean;
  onToggleFilter: () => void;
  onHide: () => void;
};

/** A funnel: filter the calendar. */
function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinejoin="round" d="M3 4.5h18l-7 8.5v6l-4 1.5V13Z" />
    </svg>
  );
}

/** An eye with a slash: hide this league. */
function HideIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path
        strokeLinejoin="round"
        d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"
      />
      <circle cx="12" cy="12" r="2.8" />
      <path strokeLinecap="round" d="M4 4l16 16" />
    </svg>
  );
}

/** One competition's header and full table: #, team, played, points, form. */
export function LeagueTable({
  competition,
  rows,
  teams,
  favourites,
  follow,
  filtered,
  onToggleFilter,
  onHide,
}: Props) {
  const { t } = useLang();
  const lines = pickTableLines(rows, competition.cutLines);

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
        <button
          type="button"
          className="lg-btn"
          aria-label={t.hideLeague(competition.name)}
          title={t.hideLeague(competition.name)}
          onClick={onHide}
        >
          <HideIcon />
        </button>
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
              const kind = favourites.has(row.teamId)
                ? "fav"
                : follow.has(row.teamId)
                  ? "follow"
                  : "";
              const className = `${kind}${line.cutAfter ? " cut" : ""}`.trim();
              return (
                <tr key={row.teamId} className={className === "" ? undefined : className}>
                  <td className="num pos">{row.position}</td>
                  <td title={team?.name ?? row.teamId}>{team?.shortName ?? row.teamId}</td>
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
