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
        <span className="brand-tile">
          <svg
            className="brand-ball"
            viewBox="1.9 1.9 20.2 20.2"
            strokeWidth="1.6"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle className="brand-ball-body" cx="12" cy="12" r="9.2" />
            <path
              className="brand-ball-patches"
              strokeWidth="0.4"
              d="M15 13l-1.1-3.6h-3.8L9 13l3 2.2ZM15 19.3l-3-1-3 1 1.1 1.6h3.8ZM13.9 4.3l1.8 2.6 3 1v-2l-3-2.2ZM5.3 7.9l3-1 1.8-2.6-1.8-.6-3 2.2ZM19.9 11.4L18 14v3.1l1.9-.6L21 13ZM6 17.1V14l-1.9-2.6L3 13l1.1 3.5Z"
            />
          </svg>
        </span>
        <span>
          <span className="brand-foot">foot</span>dash
        </span>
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
