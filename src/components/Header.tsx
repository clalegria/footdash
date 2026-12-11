import { Link, useLocation } from "@tanstack/react-router";
import { useLang } from "./LangProvider.js";
import { LangToggle } from "./LangToggle.js";

type HeaderProps = {
  /**
   * Already translated; set only when the data is stale or the check is overdue. The bar shows
   * it as an amber icon (the text is its tooltip) so it never wraps; the footer shows the text.
   */
  warning?: string | undefined;
};

/** The standard settings cog, drawn like the other icons. */
function GearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

/** A warning triangle, for the stale-data warning. */
function WarningIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  );
}

/** A left arrow, for the way back to the dashboard. */
function BackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

/** The top bar of every page: brand (a link home), then the page's extras, then the language toggle and the gear. */
export function Header({ warning }: HeaderProps) {
  const { t } = useLang();
  // On every page but the dashboard the gear's place holds the way back to the dashboard.
  const notDashboard = useLocation().pathname !== "/";
  return (
    <header className="bar">
      <Link to="/" className="brand">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <rect x="2.5" y="5" width="19" height="14" />
          <path d="M12 5v14" />
          <circle cx="12" cy="12" r="2.8" />
          <path d="M2.5 9.5h2.5v5H2.5M21.5 9.5H19v5h2.5" />
        </svg>
        footdash
      </Link>
      {warning === undefined ? null : (
        <span className="warning warning-icon" role="img" aria-label={warning} title={warning}>
          <WarningIcon />
        </span>
      )}
      <div className="toggles">
        <LangToggle />
        {notDashboard ? (
          <Link to="/" className="icon-btn" aria-label={t.back} title={t.back}>
            <BackIcon />
          </Link>
        ) : (
          <Link to="/settings" className="icon-btn" aria-label={t.settings} title={t.settings}>
            <GearIcon />
          </Link>
        )}
      </div>
    </header>
  );
}
