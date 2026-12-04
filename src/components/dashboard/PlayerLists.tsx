import { rowProps } from "../../lib/clubColour.js";
import type { CompetitionLeaders, Leader, Team } from "../../model.js";
import { useLang } from "../LangProvider.js";

/** One list: rank, full player name, full team name and the number. Every line has its club's edge bar. */
function PlayerTable({
  title,
  leaders,
  teams,
}: {
  title: string;
  leaders: Leader[];
  teams: Map<string, Team>;
}) {
  return (
    <section className="plist">
      <h3>{title}</h3>
      <div className="tbl-scroll">
        <table className="tbl">
          <tbody>
            {leaders.map((leader, i) => {
              const team = teams.get(leader.teamId);
              const band = rowProps(team?.colour);
              return (
                <tr
                  key={`${leader.playerName}-${leader.teamId}`}
                  className={band?.className}
                  style={band?.style}
                >
                  <td className="num pos">{i + 1}</td>
                  <td>{leader.playerName}</td>
                  <td className="who-team">{team?.name ?? leader.teamId}</td>
                  <td className="num pts">{leader.value}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The goals and assists lists of a competition, side by side when there is room. */
export function PlayerLists({
  leaders,
  teams,
}: {
  leaders: CompetitionLeaders | undefined;
  teams: Map<string, Team>;
}) {
  const { t } = useLang();
  return (
    <div className="plists">
      {leaders === undefined || leaders.goals.length === 0 ? null : (
        <PlayerTable title={t.goals} leaders={leaders.goals} teams={teams} />
      )}
      {leaders === undefined || leaders.assists.length === 0 ? null : (
        <PlayerTable title={t.assistsLong} leaders={leaders.assists} teams={teams} />
      )}
    </div>
  );
}
