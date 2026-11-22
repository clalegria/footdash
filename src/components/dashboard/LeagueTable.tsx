import { pickTableLines } from "../../lib/dashboard.js";
import type { Competition, ResultLetter, StandingRow, Team } from "../../model.js";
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
};

/** One competition's header and full table: #, team, played, points, form. */
export function LeagueTable({ competition, rows, teams, favourites, follow }: Props) {
  const { t } = useLang();
  const lines = pickTableLines(rows, competition.cutLines);

  return (
    <>
      <div className="lg-head">
        <h2 title={competition.name}>{competition.name}</h2>
        <span className="meta">{competition.season}</span>
      </div>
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
            if (line.kind === "gap") {
              const range = `${line.from}–${line.to}`;
              return (
                <tr key={`gap-${line.from}`} className="gap">
                  <td colSpan={5} title={range}>
                    {`⋯ ${range}`}
                  </td>
                </tr>
              );
            }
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
    </>
  );
}
