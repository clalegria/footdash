import { rowProps } from "../../lib/clubColour.js";
import { surname } from "../../lib/dashboard.js";
import type { CompetitionLeaders, Leader, Team } from "../../model.js";
import { useLang } from "../LangProvider.js";

/** How many names each list shows, unless the caller asks for fewer or more. */
const DEFAULT_LIMIT = 3;

function LeaderList({
  title,
  longTitle,
  countLabel,
  leaders,
  teams,
  limit,
}: {
  title: string;
  /** Shown instead of `title` when the column has room (a CSS container query). */
  longTitle?: string;
  countLabel: (n: number) => string;
  leaders: Leader[];
  teams: Map<string, Team>;
  limit: number;
}) {
  return (
    <div>
      {longTitle === undefined || longTitle === title ? (
        <h3>{title}</h3>
      ) : (
        <h3>
          <span className="short">{title}</span>
          <span className="long">{longTitle}</span>
        </h3>
      )}
      {leaders.slice(0, limit).map((leader) => {
        const team = teams.get(leader.teamId);
        // The abbreviation fits the narrow column; the row's tooltip has the full names.
        const tip = `${leader.playerName} (${team?.shortName ?? leader.teamId}), ${countLabel(leader.value)}`;
        const band = rowProps(team?.colour);
        return (
          <div
            className={band === undefined ? "row" : `row ${band.className}`}
            style={band?.style}
            key={`${leader.playerName}-${leader.teamId}`}
            title={tip}
          >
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
  const goals = leaders?.goals ?? [];
  const assists = leaders?.assists ?? [];
  // Nothing to list yet (a new season): no strip rather than two empty headings.
  if (goals.length === 0 && assists.length === 0) return null;
  return (
    <div className="sc">
      <LeaderList
        title={t.goals}
        countLabel={t.goalsCount}
        leaders={goals}
        teams={teams}
        limit={limit}
      />
      <LeaderList
        title={t.assists}
        longTitle={t.assistsLong}
        countLabel={t.assistsCount}
        leaders={assists}
        teams={teams}
        limit={limit}
      />
    </div>
  );
}
