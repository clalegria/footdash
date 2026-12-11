import { Link } from "@tanstack/react-router";
import { formatCheckTime } from "../lib/time.js";
import { useLang } from "./LangProvider.js";

/** The live check's state for the footer; left out when nothing is in play. */
export type LiveFooter =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "done"; checkedUtc: string };

/**
 * The foot of every page: when the data was last checked (dashboard only), then the
 * credit line and two links, pushed right and wrapping on a narrow screen.
 * `utc` is the snapshot's checkedUtc, else its generatedUtc; the pages with no snapshot
 * in hand leave it out. `warning` is the stale-data warning, which the top bar shows only as an
 * icon; it takes the checked time's place, so a phone's footer keeps its one line.
 */
export function Footer({
  utc,
  live,
  warning,
}: {
  utc?: string;
  live?: LiveFooter | undefined;
  warning?: string | undefined;
}) {
  const { t } = useLang();
  return (
    <footer className="foot">
      {warning !== undefined ? (
        <span className="foot-warning">{warning}</span>
      ) : utc === undefined ? null : (
        <span>{t.checkedAt(formatCheckTime(utc))}</span>
      )}
      {live === undefined ? null : live.status === "loading" ? (
        <span className="live-check">
          <span className="spinner" aria-hidden="true" />
          {t.liveChecking}
        </span>
      ) : live.status === "failed" ? (
        <span>{t.liveUnavailable}</span>
      ) : (
        <span>{t.liveCheckedAt(formatCheckTime(live.checkedUtc))}</span>
      )}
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
