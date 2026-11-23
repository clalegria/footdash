import type { ReactNode } from "react";

/** The ring of 12 stars of the European flag, as small dots around the centre. */
function euDots(): ReactNode[] {
  const dots: ReactNode[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i * 30 * Math.PI) / 180;
    const cx = 12 + 5 * Math.sin(angle);
    const cy = 8 - 5 * Math.cos(angle);
    dots.push(<circle key={i} cx={cx.toFixed(2)} cy={cy.toFixed(2)} r="0.9" fill="#ffcc00" />);
  }
  return dots;
}

/** The drawing for each known code, in a 24×16 box. */
function shapes(code: string): ReactNode | undefined {
  switch (code) {
    case "pt":
      return (
        <>
          <rect width="24" height="16" fill="#d52b1e" />
          <rect width="9.6" height="16" fill="#006600" />
          <circle cx="9.6" cy="8" r="3" fill="#ffcc00" />
        </>
      );
    case "gb-eng":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect x="10" width="4" height="16" fill="#cf142b" />
          <rect y="6" width="24" height="4" fill="#cf142b" />
        </>
      );
    case "gb":
      return (
        <>
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#ffffff" strokeWidth="3" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#c8102e" strokeWidth="1" />
          <rect x="9" width="6" height="16" fill="#ffffff" />
          <rect y="5" width="24" height="6" fill="#ffffff" />
          <rect x="10" width="4" height="16" fill="#c8102e" />
          <rect y="6" width="24" height="4" fill="#c8102e" />
        </>
      );
    case "us":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="24" height="2.3" fill="#b22234" />
          <rect y="4.57" width="24" height="2.3" fill="#b22234" />
          <rect y="9.14" width="24" height="2.3" fill="#b22234" />
          <rect y="13.7" width="24" height="2.3" fill="#b22234" />
          <rect width="10" height="9" fill="#3c3b6e" />
        </>
      );
    case "gb-sct":
      return (
        <>
          <rect width="24" height="16" fill="#0065bd" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#ffffff" strokeWidth="3" />
        </>
      );
    case "es":
      return (
        <>
          <rect width="24" height="16" fill="#aa151b" />
          <rect y="4" width="24" height="8" fill="#f1bf00" />
        </>
      );
    case "it":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="8" height="16" fill="#009246" />
          <rect x="16" width="8" height="16" fill="#ce2b37" />
        </>
      );
    case "de":
      return (
        <>
          <rect width="24" height="16" fill="#dd0000" />
          <rect width="24" height="5.34" fill="#000000" />
          <rect y="10.66" width="24" height="5.34" fill="#ffce00" />
        </>
      );
    case "fr":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="8" height="16" fill="#002395" />
          <rect x="16" width="8" height="16" fill="#ed2939" />
        </>
      );
    case "nl":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#ae1c28" />
          <rect y="10.66" width="24" height="5.34" fill="#21468b" />
        </>
      );
    case "br":
      return (
        <>
          <rect width="24" height="16" fill="#009c3b" />
          <path d="M12 2L22 8L12 14L2 8Z" fill="#ffdf00" />
          <circle cx="12" cy="8" r="3.2" fill="#002776" />
        </>
      );
    case "be":
      return (
        <>
          <rect width="24" height="16" fill="#fae042" />
          <rect width="8" height="16" fill="#000000" />
          <rect x="16" width="8" height="16" fill="#ed2939" />
        </>
      );
    case "tr":
      return (
        <>
          <rect width="24" height="16" fill="#e30a17" />
          <circle cx="9" cy="8" r="4" fill="#ffffff" />
          <circle cx="10.2" cy="8" r="3.2" fill="#e30a17" />
          <circle cx="14" cy="8" r="1.4" fill="#ffffff" />
        </>
      );
    case "gr":
      return (
        <>
          <rect width="24" height="16" fill="#0d5eaf" />
          <rect y="1.78" width="24" height="1.78" fill="#ffffff" />
          <rect y="5.33" width="24" height="1.78" fill="#ffffff" />
          <rect y="8.89" width="24" height="1.78" fill="#ffffff" />
          <rect y="12.44" width="24" height="1.78" fill="#ffffff" />
          <rect width="10" height="8.9" fill="#0d5eaf" />
          <rect x="4" width="2" height="8.9" fill="#ffffff" />
          <rect y="3.45" width="10" height="2" fill="#ffffff" />
        </>
      );
    case "at":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#ed2939" />
          <rect y="10.66" width="24" height="5.34" fill="#ed2939" />
        </>
      );
    case "ch":
      return (
        <>
          <rect width="24" height="16" fill="#d52b1e" />
          <rect x="10.5" y="3" width="3" height="10" fill="#ffffff" />
          <rect x="7" y="6.5" width="10" height="3" fill="#ffffff" />
        </>
      );
    case "eu":
      return (
        <>
          <rect width="24" height="16" fill="#003399" />
          {euDots()}
        </>
      );
    default:
      return undefined;
  }
}

/** A small inline flag. An unknown code renders nothing, so the caller can fall back. */
export function Flag({ code, title }: { code: string; title: string }) {
  const drawing = shapes(code);
  if (drawing === undefined) {
    return null;
  }
  return (
    <svg className="flag" width="16" height="11" viewBox="0 0 24 16" role="img">
      <title>{title}</title>
      {drawing}
    </svg>
  );
}

/** Whether `Flag` can draw this code; callers use it to decide on the fallback. */
export function hasFlag(code: string | undefined): code is string {
  return code !== undefined && shapes(code) !== undefined;
}
