import { Link } from "@tanstack/react-router";
import { formatCheckTime } from "../lib/time.js";
import { useLang } from "./LangProvider.js";

/**
 * The foot of every page: when the data was last checked (dashboard only), then the
 * credit line and two links, pushed right and wrapping on a narrow screen.
 * `utc` is the snapshot's checkedUtc, else its generatedUtc; the pages with no snapshot
 * in hand leave it out.
 */
export function Footer({ utc }: { utc?: string }) {
  const { t } = useLang();
  return (
    <footer className="foot">
      {utc === undefined ? null : <span>{t.checkedAt(formatCheckTime(utc))}</span>}
      <span className="note">
        <span>{t.creditLine}</span>
        <Link to="/about" className="foot-link">
          {t.aboutLink}
        </Link>
        <Link to="/about" search={{ tab: "submit-bug" }} className="foot-link">
          {t.bugLink}
        </Link>
      </span>
    </footer>
  );
}
