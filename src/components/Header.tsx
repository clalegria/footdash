import { Link, useLocation } from "@tanstack/react-router";
import { formatCheckTime, formatUpdated } from "../lib/time.js";
import { useLang } from "./LangProvider.js";
import { LangToggle } from "./LangToggle.js";
import { ThemeToggle } from "./ThemeToggle.js";

type HeaderProps = {
  /** Set once the snapshot is loaded. */
  generatedUtc?: string;
  /** The last run that checked; without it the header only says the data is checked hourly. */
  checkedUtc?: string | undefined;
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

/** The top bar of every page: brand (a link home), then the page's extras, then the toggles. */
export function Header({ generatedUtc, checkedUtc }: HeaderProps) {
  const { lang, t } = useLang();
  // On the settings page the gear's place holds the way back to the dashboard.
  const onSettings = useLocation().pathname === "/settings";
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
      {generatedUtc === undefined ? null : (
        <span className="updated">
          {t.updatedAt(formatUpdated(generatedUtc, lang))}
          <span className="checked">
            {checkedUtc === undefined
              ? t.checkedHourly
              : t.checkedHourlyAt(formatCheckTime(checkedUtc))}
          </span>
        </span>
      )}
      <div className="toggles">
        <LangToggle />
        <ThemeToggle />
        {onSettings ? (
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
