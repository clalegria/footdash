import { useLang } from "../LangProvider.js";

/** The Tier B sidebar. Empty for now; it keeps its place so the layout holds its shape. */
export function OtherLeagues() {
  const { t } = useLang();
  return (
    <aside className="side" aria-label={t.otherLeagues}>
      <div className="side-title">{t.otherLeagues}</div>
      <div className="mini placeholder">{t.otherLeaguesSoon}</div>
    </aside>
  );
}
