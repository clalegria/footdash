import type { ReactNode } from "react";
import type { InterestFilter } from "../../lib/dashboard.js";
import type { TablesView } from "../../model.js";
import { useLang } from "../LangProvider.js";

/** A 2x2 grid of squares: every match. */
function AllIcon() {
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
      <rect x="4" y="4" width="6" height="6" />
      <rect x="14" y="4" width="6" height="6" />
      <rect x="4" y="14" width="6" height="6" />
      <rect x="14" y="14" width="6" height="6" />
    </svg>
  );
}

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

type ViewRailProps = {
  value: TablesView;
  onChange: (value: TablesView) => void;
};

/** The top of the left rail: three icon buttons choosing what the tables area shows. */
export function ViewRail({ value, onChange }: ViewRailProps) {
  const { t } = useLang();
  const options: Array<{ value: TablesView; label: string; icon: ReactNode }> = [
    { value: "main", label: t.viewMain, icon: <ClubsMainIcon /> },
    { value: "secondary", label: t.viewSecondary, icon: <ClubsSecondaryIcon /> },
    { value: "national", label: t.viewNational, icon: <NationalIcon /> },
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
    </fieldset>
  );
}

/** A ball: a circle with a pentagon in the middle. */
export function BallIcon() {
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
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8l3.5 2.5-1.3 4h-4.4l-1.3-4z" />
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

/** The left rail's bottom part: three icon buttons choosing which matches the calendar shows. */
export function InterestRail({
  value,
  overridden,
  onChange,
  goalsOpen,
  onToggleGoals,
}: InterestRailProps) {
  const { t } = useLang();
  const options: Array<{ value: InterestFilter; label: string; icon: ReactNode }> = [
    { value: "all", label: t.interestAll, icon: <AllIcon /> },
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
          onClick={() => onChange(option.value)}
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
