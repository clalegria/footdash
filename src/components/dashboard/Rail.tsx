import type { ReactNode } from "react";
import type { InterestFilter } from "../../lib/dashboard.js";
import type { DashView } from "../../lib/tablesView.js";
import { useLang } from "../LangProvider.js";

const STAR = "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z";

/** One filled star: the main teams. */
function MainIcon() {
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
      <path d={STAR} fill="currentColor" />
    </svg>
  );
}

/** Two smaller stars, one filled and one outline: main and secondary teams. */
function MainSecondaryIcon() {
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
      <path d={STAR} fill="currentColor" strokeWidth="3.4" transform="translate(1 2) scale(0.5)" />
      <path d={STAR} strokeWidth="3.4" transform="translate(11 10) scale(0.5)" />
    </svg>
  );
}

const SHIELD = "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z";

/** A filled shield: the main clubs. */
function ClubsMainIcon() {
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
      <path d={SHIELD} fill="currentColor" />
    </svg>
  );
}

/** An outline shield: the secondary clubs. */
function ClubsSecondaryIcon() {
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
      <path d={SHIELD} />
    </svg>
  );
}

/** A flag on a pole: the national teams. */
function NationalIcon() {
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
      <path d="M6 21V4M6 4h12l-2.5 4L18 12H6" />
    </svg>
  );
}

/** A folded newspaper with text lines: news, podcasts and videos. */
function FeedsIcon() {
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
      <path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2h-1M8 9h5M8 13h5M8 16h3" />
    </svg>
  );
}

/** Table rows with a narrow detail column on the right: the form column and the assists. */
function DetailedIcon() {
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
      <path d="M4 7h10M4 12h10M4 17h10M18 7v10" />
    </svg>
  );
}

type ViewRailProps = {
  value: DashView;
  onChange: (value: DashView) => void;
  /** Whether the tables show the form column and the assists. */
  detailed: boolean;
  /** Absent where the layout has no choice (not the desktop layout): no button. */
  onToggleDetailed?: (() => void) | undefined;
};

/**
 * The top of the left rail: four icon buttons choosing what the tables area shows, and under
 * them, on the desktop layout, a toggle for the detailed columns (a setting, not a view).
 */
export function ViewRail({ value, onChange, detailed, onToggleDetailed }: ViewRailProps) {
  const { t } = useLang();
  const options: Array<{ value: DashView; label: string; icon: ReactNode }> = [
    { value: "main", label: t.viewMain, icon: <ClubsMainIcon /> },
    { value: "secondary", label: t.viewSecondary, icon: <ClubsSecondaryIcon /> },
    { value: "national", label: t.viewNational, icon: <NationalIcon /> },
    { value: "feeds", label: t.viewFeeds, icon: <FeedsIcon /> },
  ];
  return (
    <fieldset className="rail rail-top" aria-label={t.viewGroup}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="icon-btn rail-btn"
          aria-pressed={value === option.value}
          aria-label={option.label}
          title={option.label}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
        </button>
      ))}
      {onToggleDetailed === undefined ? null : (
        <button
          type="button"
          className="icon-btn rail-btn rail-gap"
          aria-pressed={detailed}
          aria-label={t.detailedColumns}
          title={t.detailedColumns}
          onClick={onToggleDetailed}
        >
          <DetailedIcon />
        </button>
      )}
    </fieldset>
  );
}

/**
 * A football, like ⚽: the black patches of a real ball (a truncated icosahedron) seen face on,
 * one in the middle and five cut by the edge. Seams are left out: at 15px they only add clutter.
 * Always a white ball with black patches, whatever the theme or button state (index.css colours
 * `.ball`): only the button's own colour shows whether it is on.
 */
export function BallIcon() {
  return (
    <svg
      className="ball"
      viewBox="0 0 24 24"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle className="ball-body" cx="12" cy="12" r="9.2" />
      <path
        className="ball-patches"
        strokeWidth="0.4"
        d="M15 13l-1.1-3.6h-3.8L9 13l3 2.2ZM15 19.3l-3-1-3 1 1.1 1.6h3.8ZM13.9 4.3l1.8 2.6 3 1v-2l-3-2.2ZM5.3 7.9l3-1 1.8-2.6-1.8-.6-3 2.2ZM19.9 11.4L18 14v3.1l1.9-.6L21 13ZM6 17.1V14l-1.9-2.6L3 13l1.1 3.5Z"
      />
    </svg>
  );
}

type InterestRailProps = {
  value: InterestFilter;
  /** A competition or team filter is on and shows every match, so the chosen button greys out. */
  overridden: boolean;
  onChange: (value: InterestFilter) => void;
  /** Whether every finished match's goals are open. */
  goalsOpen: boolean;
  onToggleGoals: () => void;
};

/** The left rail's bottom part: two filter buttons, each on or off; with both off the calendar shows every match. */
export function InterestRail({
  value,
  overridden,
  onChange,
  goalsOpen,
  onToggleGoals,
}: InterestRailProps) {
  const { t } = useLang();
  const options: Array<{ value: InterestFilter; label: string; icon: ReactNode }> = [
    { value: "main", label: t.interestMain, icon: <MainIcon /> },
    { value: "mainSecondary", label: t.interestMainSecondary, icon: <MainSecondaryIcon /> },
  ];
  return (
    <fieldset className="rail rail-bottom" aria-label={t.interestGroup}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={overridden ? "icon-btn rail-btn rail-overridden" : "icon-btn rail-btn"}
          aria-pressed={value === option.value}
          aria-label={option.label}
          title={overridden ? `${option.label} (${t.interestOverridden})` : option.label}
          // Clicking the active filter again removes it.
          onClick={() => onChange(value === option.value ? "all" : option.value)}
        >
          {option.icon}
        </button>
      ))}
      <button
        type="button"
        className="icon-btn rail-btn rail-gap"
        aria-pressed={goalsOpen}
        aria-label={goalsOpen ? t.goalsHideAll : t.goalsShowAll}
        title={goalsOpen ? t.goalsHideAll : t.goalsShowAll}
        onClick={onToggleGoals}
      >
        <BallIcon />
      </button>
    </fieldset>
  );
}
