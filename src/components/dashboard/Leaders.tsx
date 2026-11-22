import { surname } from "../../lib/dashboard.js";
import type { CompetitionLeaders, Leader, Team } from "../../model.js";
import { useLang } from "../LangProvider.js";

/** How many names each list shows. */
const TOP_N = 3;

function LeaderList({
  title,
  leaders,
  teams,
}: {
  title: string;
  leaders: Leader[];
  teams: Map<string, Team>;
}) {
  return (
    <div>
      <h3>{title}</h3>
      {leaders.slice(0, TOP_N).map((leader) => {
        const team = teams.get(leader.teamId);
        return (
          <div className="row" key={`${leader.playerName}-${leader.teamId}`}>
            <span className="who" title={leader.playerName}>
              {surname(leader.playerName)}
            </span>
            {/* The abbreviation fits the narrow column; the full short name is the tooltip. */}
            <span className="tla" title={team?.shortName ?? leader.teamId}>
              {team?.abbreviation ?? ""}
            </span>
            <span className="n">{leader.value}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Top 3 goals and top 3 assists, side by side, under a league table. */
export function Leaders({
  leaders,
  teams,
}: {
  leaders: CompetitionLeaders | undefined;
  teams: Map<string, Team>;
}) {
  const { t } = useLang();
  return (
    <div className="sc">
      <LeaderList title={t.goals} leaders={leaders?.goals ?? []} teams={teams} />
      <LeaderList title={t.assists} leaders={leaders?.assists ?? []} teams={teams} />
    </div>
  );
}
