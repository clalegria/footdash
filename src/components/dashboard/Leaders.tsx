import { surname } from "../../lib/dashboard.js";
import type { CompetitionLeaders, Leader, Team } from "../../model.js";
import { useLang } from "../LangProvider.js";

/** How many names each list shows, unless the caller asks for fewer or more. */
const DEFAULT_LIMIT = 3;

function LeaderList({
  title,
  countLabel,
  leaders,
  teams,
  limit,
}: {
  title: string;
  countLabel: (n: number) => string;
  leaders: Leader[];
  teams: Map<string, Team>;
  limit: number;
}) {
  return (
    <div>
      <h3>{title}</h3>
      {leaders.slice(0, limit).map((leader) => {
        const team = teams.get(leader.teamId);
        // The abbreviation fits the narrow column; the row's tooltip has the full names.
        const tip = `${leader.playerName} (${team?.shortName ?? leader.teamId}), ${countLabel(leader.value)}`;
        return (
          <div className="row" key={`${leader.playerName}-${leader.teamId}`} title={tip}>
            <span className="who">{surname(leader.playerName)}</span>
            <span className="tla">{team?.abbreviation ?? ""}</span>
            <span className="n">{leader.value}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Top scorers and top assisters (3 each unless `limit` says otherwise), under a league table. */
export function Leaders({
  leaders,
  teams,
  limit = DEFAULT_LIMIT,
}: {
  leaders: CompetitionLeaders | undefined;
  teams: Map<string, Team>;
  limit?: number;
}) {
  const { t } = useLang();
  return (
    <div className="sc">
      <LeaderList
        title={t.goals}
        countLabel={t.goalsCount}
        leaders={leaders?.goals ?? []}
        teams={teams}
        limit={limit}
      />
      <LeaderList
        title={t.assists}
        countLabel={t.assistsCount}
        leaders={leaders?.assists ?? []}
        teams={teams}
        limit={limit}
      />
    </div>
  );
}
