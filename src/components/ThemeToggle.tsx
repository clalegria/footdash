import { useEffect, useState } from "react";
import { applyTheme, otherTheme, readTheme, type Theme } from "../lib/theme.js";
import { useLang } from "./LangProvider.js";

/** Hand-drawn rather than pulling in an icon set for two glyphs. */
function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path
        strokeLinecap="round"
        d="M12 2.5v2.2M12 19.3v2.2M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z"
      />
    </svg>
  );
}

/**
 * Switches between the two themes and remembers the choice. The icon shows where
 * the button goes, not where you are: a sun means "switch to light".
 */
export function ThemeToggle() {
  const { t } = useLang();
  // Read once, on mount. The blocking script in index.html has already put the
  // stored theme on the document, so there is no flash of the wrong palette.
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const next = otherTheme(theme);
  const label = next === "light" ? t.themeToLight : t.themeToDark;

  return (
    <button
      type="button"
      className="icon-btn"
      title={label}
      aria-label={label}
      onClick={() => {
        setTheme(next);
      }}
    >
      {next === "light" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
