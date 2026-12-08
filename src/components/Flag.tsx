import type { ReactNode } from "react";
import { flagUrl } from "../lib/flagFiles.js";

/** The ring of 12 stars of the European flag, as small dots around the centre. */
function euDots(color = "#ffcc00"): ReactNode[] {
  const dots: ReactNode[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i * 30 * Math.PI) / 180;
    const cx = 12 + 5 * Math.sin(angle);
    const cy = 8 - 5 * Math.cos(angle);
    dots.push(<circle key={i} cx={cx.toFixed(2)} cy={cy.toFixed(2)} r="0.9" fill={color} />);
  }
  return dots;
}

/** The ring of 10 gold dots around a white centre circle, as on the CONMEBOL badge. */
function conmebolDots(): ReactNode[] {
  const dots: ReactNode[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i * 36 * Math.PI) / 180;
    const cx = 12 + 5 * Math.sin(angle);
    const cy = 8 - 5 * Math.cos(angle);
    dots.push(<circle key={i} cx={cx.toFixed(2)} cy={cy.toFixed(2)} r="0.9" fill="#c9a34e" />);
  }
  return dots;
}

/** The points of a five-pointed star with its centre at (cx, cy) and outer radius r. */
function starPoints(cx: number, cy: number, r: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.4;
    const angle = (i * 36 * Math.PI) / 180;
    points.push(
      `${(cx + radius * Math.sin(angle)).toFixed(2)},${(cy - radius * Math.cos(angle)).toFixed(2)}`,
    );
  }
  return points.join(" ");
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
    case "ua":
      return (
        <>
          <rect width="24" height="16" fill="#0057b7" />
          <rect y="8" width="24" height="8" fill="#ffd700" />
        </>
      );
    case "no":
      return (
        <>
          <rect width="24" height="16" fill="#ba0c2f" />
          <rect x="6" width="4" height="16" fill="#ffffff" />
          <rect y="6" width="24" height="4" fill="#ffffff" />
          <rect x="7" width="2" height="16" fill="#00205b" />
          <rect y="7" width="24" height="2" fill="#00205b" />
        </>
      );
    case "az":
      return (
        <>
          <rect width="24" height="16" fill="#509e2f" />
          <rect width="24" height="5.34" fill="#00b5e2" />
          <rect y="5.33" width="24" height="5.34" fill="#ef3340" />
          <circle cx="11.5" cy="8" r="2.2" fill="#ffffff" />
          <circle cx="12.2" cy="8" r="1.8" fill="#ef3340" />
          <circle cx="14.2" cy="8" r="0.7" fill="#ffffff" />
        </>
      );
    case "cz":
      return (
        <>
          <rect width="24" height="16" fill="#d7141a" />
          <rect width="24" height="8" fill="#ffffff" />
          <path d="M0 0L12 8L0 16Z" fill="#11457e" />
        </>
      );
    case "sk":
      return (
        <>
          <rect width="24" height="16" fill="#ee1c25" />
          <rect width="24" height="10.66" fill="#0b4ea2" />
          <rect width="24" height="5.34" fill="#ffffff" />
          <rect
            x="4.5"
            y="3.5"
            width="6"
            height="8"
            fill="#ee1c25"
            stroke="#ffffff"
            strokeWidth="0.6"
          />
          <rect x="7" y="5" width="1" height="5" fill="#ffffff" />
          <rect x="5.7" y="6.5" width="3.6" height="1" fill="#ffffff" />
        </>
      );
    case "hu":
      return (
        <>
          <rect width="24" height="16" fill="#477050" />
          <rect width="24" height="10.66" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#ce2939" />
        </>
      );
    case "hr":
      return (
        <>
          <rect width="24" height="16" fill="#171796" />
          <rect width="24" height="10.66" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#ff0000" />
          <rect
            x="9.5"
            y="4.5"
            width="5"
            height="6"
            fill="#ff0000"
            stroke="#171796"
            strokeWidth="0.5"
          />
          <rect x="10.5" y="5.5" width="1.5" height="1.5" fill="#ffffff" />
          <rect x="12" y="7" width="1.5" height="1.5" fill="#ffffff" />
          <rect x="10.5" y="8.5" width="1.5" height="1.5" fill="#ffffff" />
        </>
      );
    case "bg":
      return (
        <>
          <rect width="24" height="16" fill="#d62612" />
          <rect width="24" height="10.66" fill="#00966e" />
          <rect width="24" height="5.34" fill="#ffffff" />
        </>
      );
    case "cy":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <path d="M5 8.5L8 6L11 6.5L14 4.5L17 6L19 7.5L16 8.5L13 9.5L9 9L6 10Z" fill="#d57800" />
          <path d="M8 12Q12 14 16 12" fill="none" stroke="#4e5b31" strokeWidth="1" />
        </>
      );
    case "si":
      return (
        <>
          <rect width="24" height="16" fill="#ed1c24" />
          <rect width="24" height="10.66" fill="#005da4" />
          <rect width="24" height="5.34" fill="#ffffff" />
          <rect
            x="3"
            y="2.5"
            width="4.5"
            height="5.5"
            fill="#005da4"
            stroke="#ffffff"
            strokeWidth="0.6"
          />
        </>
      );
    case "pl":
      return (
        <>
          <rect width="24" height="16" fill="#dc143c" />
          <rect width="24" height="8" fill="#ffffff" />
        </>
      );
    case "il":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect y="2" width="24" height="2" fill="#0038b8" />
          <rect y="12" width="24" height="2" fill="#0038b8" />
          <path
            d="M12 4.8L14.6 9.4H9.4ZM12 11.2L9.4 6.6H14.6Z"
            fill="none"
            stroke="#0038b8"
            strokeWidth="0.8"
          />
        </>
      );
    case "am":
      return (
        <>
          <rect width="24" height="16" fill="#f2a800" />
          <rect width="24" height="10.66" fill="#0033a0" />
          <rect width="24" height="5.34" fill="#d90012" />
        </>
      );
    case "dk":
      return (
        <>
          <rect width="24" height="16" fill="#c8102e" />
          <rect x="7" width="2.5" height="16" fill="#ffffff" />
          <rect y="6.8" width="24" height="2.4" fill="#ffffff" />
        </>
      );
    case "se":
      return (
        <>
          <rect width="24" height="16" fill="#006aa7" />
          <rect x="7" width="3" height="16" fill="#fecc00" />
          <rect y="6.5" width="24" height="3" fill="#fecc00" />
        </>
      );
    case "ro":
      return (
        <>
          <rect width="24" height="16" fill="#ce1126" />
          <rect width="16" height="16" fill="#fcd116" />
          <rect width="8" height="16" fill="#002b7f" />
        </>
      );
    case "rs":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#c6363c" />
          <rect y="5.33" width="24" height="5.34" fill="#0c4076" />
          <rect
            x="4"
            y="4"
            width="4"
            height="6"
            fill="#c6363c"
            stroke="#edb92e"
            strokeWidth="0.6"
          />
        </>
      );
    case "lv":
      return (
        <>
          <rect width="24" height="16" fill="#9e3039" />
          <rect y="6.4" width="24" height="3.2" fill="#ffffff" />
        </>
      );
    case "ba":
      return (
        <>
          <rect width="24" height="16" fill="#002395" />
          <path d="M6 0H18V16Z" fill="#fecb00" />
          <circle cx="8" cy="1.5" r="0.8" fill="#ffffff" />
          <circle cx="11" cy="5" r="0.8" fill="#ffffff" />
          <circle cx="14" cy="8.5" r="0.8" fill="#ffffff" />
          <circle cx="17" cy="12" r="0.8" fill="#ffffff" />
        </>
      );
    case "gi":
      return (
        <>
          <rect width="24" height="16" fill="#da000c" />
          <rect width="24" height="11" fill="#ffffff" />
          <rect x="9" y="5" width="6" height="8" fill="#da000c" />
          <rect x="10.5" y="3" width="3" height="3" fill="#da000c" />
        </>
      );
    case "al":
      return (
        <>
          <rect width="24" height="16" fill="#e41e20" />
          <path d="M12 3.5L15.5 6.5L13.5 8.5L15 12.5H9L10.5 8.5L8.5 6.5Z" fill="#000000" />
        </>
      );
    case "kz":
      return (
        <>
          <rect width="24" height="16" fill="#00afca" />
          <circle cx="12" cy="7" r="2.8" fill="#fec50c" />
          <rect x="7" y="11.5" width="10" height="1" fill="#fec50c" />
        </>
      );
    case "ge":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect x="10.5" width="3" height="16" fill="#ff0000" />
          <rect y="6.5" width="24" height="3" fill="#ff0000" />
          <path
            d="M5.5 2V4.4M4.3 3.2H6.7M18.5 2V4.4M17.3 3.2H19.7M5.5 11.6V14M4.3 12.8H6.7M18.5 11.6V14M17.3 12.8H19.7"
            fill="none"
            stroke="#ff0000"
            strokeWidth="0.8"
          />
        </>
      );
    case "fi":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect x="6" width="4" height="16" fill="#003580" />
          <rect y="6" width="24" height="4" fill="#003580" />
        </>
      );
    case "ad":
      return (
        <>
          <rect width="24" height="16" fill="#fedf00" />
          <rect width="8" height="16" fill="#10069f" />
          <rect x="16" width="8" height="16" fill="#d50032" />
          <rect x="10" y="5" width="4" height="6" fill="#d50032" />
        </>
      );
    case "lt":
      return (
        <>
          <rect width="24" height="16" fill="#c1272d" />
          <rect width="24" height="10.66" fill="#006a44" />
          <rect width="24" height="5.34" fill="#fdb913" />
        </>
      );
    case "ie":
      return (
        <>
          <rect width="24" height="16" fill="#ff883e" />
          <rect width="16" height="16" fill="#ffffff" />
          <rect width="8" height="16" fill="#169b62" />
        </>
      );
    case "is":
      return (
        <>
          <rect width="24" height="16" fill="#02529c" />
          <rect x="6" width="4" height="16" fill="#ffffff" />
          <rect y="6" width="24" height="4" fill="#ffffff" />
          <rect x="7" width="2" height="16" fill="#dc1e35" />
          <rect y="7" width="24" height="2" fill="#dc1e35" />
        </>
      );
    case "gb-wls":
      return (
        <>
          <rect width="24" height="16" fill="#00ab39" />
          <rect width="24" height="8" fill="#ffffff" />
          <path d="M5 11L8 6.5L12 7.5L15 4L18 7L16 9L19 11L12 10.5Z" fill="#d30731" />
        </>
      );
    case "gb-nir":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect x="10" width="4" height="16" fill="#cf142b" />
          <rect y="6" width="24" height="4" fill="#cf142b" />
          <circle cx="12" cy="8" r="2.8" fill="#ffffff" />
          <circle cx="12" cy="8" r="1.3" fill="#cf142b" />
        </>
      );
    case "md":
      return (
        <>
          <rect width="24" height="16" fill="#cc092f" />
          <rect width="16" height="16" fill="#ffd200" />
          <rect width="8" height="16" fill="#0046ae" />
          <ellipse cx="12" cy="8" rx="1.6" ry="2.4" fill="#b5651d" />
        </>
      );
    case "me":
      return (
        <>
          <rect width="24" height="16" fill="#d3ae3b" />
          <rect x="0.8" y="0.8" width="22.4" height="14.4" fill="#c40308" />
          <circle cx="12" cy="8" r="2.6" fill="#d3ae3b" />
        </>
      );
    case "mk":
      return (
        <>
          <rect width="24" height="16" fill="#d20000" />
          <path
            d="M12 8L0 0M12 8L24 0M12 8L0 16M12 8L24 16M12 8H0M12 8H24M12 8V0M12 8V16"
            fill="none"
            stroke="#ffe600"
            strokeWidth="1.4"
          />
          <circle cx="12" cy="8" r="2.6" fill="#ffe600" />
        </>
      );
    case "xk":
      return (
        <>
          <rect width="24" height="16" fill="#244aa5" />
          <path d="M7 10.5L9 8L12 7.5L15 7L17.5 9L16 11.5L12 12.5L8.5 12Z" fill="#d0a650" />
          <circle cx="6.5" cy="3.4" r="0.7" fill="#ffffff" />
          <circle cx="9" cy="2.8" r="0.7" fill="#ffffff" />
          <circle cx="11.5" cy="2.5" r="0.7" fill="#ffffff" />
          <circle cx="14" cy="2.5" r="0.7" fill="#ffffff" />
          <circle cx="16.5" cy="2.8" r="0.7" fill="#ffffff" />
          <circle cx="19" cy="3.4" r="0.7" fill="#ffffff" />
        </>
      );
    case "by":
      return (
        <>
          <rect width="24" height="16" fill="#4aa657" />
          <rect width="24" height="10.66" fill="#c8313e" />
          <rect width="2.8" height="16" fill="#ffffff" />
          <path
            d="M1.4 2L2.4 3.5L1.4 5L0.4 3.5ZM1.4 6.5L2.4 8L1.4 9.5L0.4 8ZM1.4 11L2.4 12.5L1.4 14L0.4 12.5Z"
            fill="#c8313e"
          />
        </>
      );
    case "lu":
      return (
        <>
          <rect width="24" height="16" fill="#00a1de" />
          <rect width="24" height="10.66" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#ed2939" />
        </>
      );
    case "mt":
      return (
        <>
          <rect width="24" height="16" fill="#cf142b" />
          <rect width="12" height="16" fill="#ffffff" />
          <path d="M3.5 1.5V4.5M2 3H5" fill="none" stroke="#999999" strokeWidth="0.8" />
        </>
      );
    case "fo":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect x="6" width="4" height="16" fill="#ef303e" />
          <rect y="6" width="24" height="4" fill="#ef303e" />
          <rect x="7" width="2" height="16" fill="#0065bd" />
          <rect y="7" width="24" height="2" fill="#0065bd" />
        </>
      );
    case "ee":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="24" height="10.66" fill="#000000" />
          <rect width="24" height="5.34" fill="#0072ce" />
        </>
      );
    case "sm":
      return (
        <>
          <rect width="24" height="16" fill="#5eb6e4" />
          <rect width="24" height="8" fill="#ffffff" />
          <circle cx="12" cy="8" r="1.8" fill="#c9b037" />
        </>
      );
    case "li":
      return (
        <>
          <rect width="24" height="16" fill="#ce1126" />
          <rect width="24" height="8" fill="#002b7f" />
          <path d="M3 5.5L3.5 2.5L5 4L6.5 2.5L7 5.5Z" fill="#ffd83d" />
        </>
      );
    case "ru":
      return (
        <>
          <rect width="24" height="16" fill="#d52b1e" />
          <rect width="24" height="10.66" fill="#0039a6" />
          <rect width="24" height="5.34" fill="#ffffff" />
        </>
      );
    case "eu":
      return (
        <>
          <rect width="24" height="16" fill="#003399" />
          {euDots()}
        </>
      );
    case "eu-ucl":
      return (
        <>
          <rect width="24" height="16" fill="#0b1a4a" />
          {euDots("#ffffff")}
        </>
      );
    case "eu-uel":
      return (
        <>
          <rect width="24" height="16" fill="#f26f21" />
          {euDots("#000000")}
        </>
      );
    case "eu-uecl":
      return (
        <>
          <rect width="24" height="16" fill="#00be14" />
          {euDots("#ffffff")}
        </>
      );
    case "conmebol":
      return (
        <>
          <rect width="24" height="16" fill="#0c2340" />
          <circle cx="12" cy="8" r="2.6" fill="#ffffff" />
          {conmebolDots()}
        </>
      );
    case "world":
      return (
        <>
          <rect width="24" height="16" fill="#0b3d91" />
          <g fill="none" stroke="#ffffff" strokeWidth="0.9">
            <circle cx="12" cy="8" r="5.5" />
            <ellipse cx="12" cy="8" rx="2.4" ry="5.5" />
            <path d="M6.5 8H17.5" />
          </g>
        </>
      );
    case "friendly":
      // Friendlies: the goals button's football (BallIcon in dashboard/Rail.tsx), shrunk to the flag's height.
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <g
            transform="translate(4 0) scale(0.6667)"
            fill="none"
            stroke="#111111"
            strokeWidth="1.6"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9.2" />
            <path
              fill="#111111"
              strokeWidth="0.4"
              d="M15 13l-1.1-3.6h-3.8L9 13l3 2.2ZM15 19.3l-3-1-3 1 1.1 1.6h3.8ZM13.9 4.3l1.8 2.6 3 1v-2l-3-2.2ZM5.3 7.9l3-1 1.8-2.6-1.8-.6-3 2.2ZM19.9 11.4L18 14v3.1l1.9-.6L21 13ZM6 17.1V14l-1.9-2.6L3 13l1.1 3.5Z"
            />
          </g>
        </>
      );
    case "caf":
      return (
        <>
          <rect width="24" height="16" fill="#fcd116" />
          <path
            d="M7.5 3L12 2L15 3L17.5 5.5L19.5 7L17 9L15.5 9.5L15 12L13.5 14.5L11.5 14.5L10.5 11.5L10 8.5L7 7.5L5.5 5.5Z"
            fill="#009a44"
          />
        </>
      );
    case "afc":
      return (
        <>
          <rect width="24" height="16" fill="#00529b" />
          <path d="M7 11.5A5 5 0 0 1 17 11.5Z" fill="#f2b705" />
          <path
            d="M12 4V2.2M6.5 6L5.2 4.8M17.5 6L18.8 4.8M4 11.5H20"
            fill="none"
            stroke="#f2b705"
            strokeWidth="1"
          />
        </>
      );
    case "concacaf":
      return (
        <>
          <rect width="24" height="16" fill="#000000" />
          <path
            d="M15.2 4.8A4.5 4.5 0 1 0 15.2 11.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
          />
        </>
      );
    case "ofc":
      return (
        <>
          <rect width="24" height="16" fill="#0077c8" />
          <polygon points={starPoints(12, 3.5, 2)} fill="#ffffff" />
          <polygon points={starPoints(12, 12.5, 2)} fill="#ffffff" />
          <polygon points={starPoints(7.5, 8, 1.8)} fill="#ffffff" />
          <polygon points={starPoints(16.5, 8, 1.8)} fill="#ffffff" />
          <polygon points={starPoints(14.5, 10.5, 1)} fill="#ffffff" />
        </>
      );
    case "olympics":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <g fill="none" strokeWidth="0.9">
            <circle cx="6.5" cy="6" r="2.4" stroke="#0085c7" />
            <circle cx="12" cy="6" r="2.4" stroke="#000000" />
            <circle cx="17.5" cy="6" r="2.4" stroke="#df0024" />
            <circle cx="9.25" cy="9.6" r="2.4" stroke="#f4c300" />
            <circle cx="14.75" cy="9.6" r="2.4" stroke="#009f3d" />
          </g>
        </>
      );
    case "ar":
      return (
        <>
          <rect width="24" height="16" fill="#74acdf" />
          <rect y="5.34" width="24" height="5.34" fill="#ffffff" />
          <circle cx="12" cy="8" r="1.5" fill="#f6b40e" />
        </>
      );
    case "bo":
      return (
        <>
          <rect width="24" height="16" fill="#007934" />
          <rect width="24" height="10.66" fill="#f9e300" />
          <rect width="24" height="5.34" fill="#d52b1e" />
        </>
      );
    case "cl":
      return (
        <>
          <rect width="24" height="16" fill="#d52b1e" />
          <rect width="24" height="8" fill="#ffffff" />
          <rect width="8" height="8" fill="#0039a6" />
          <circle cx="4" cy="4" r="1.3" fill="#ffffff" />
        </>
      );
    case "co":
      return (
        <>
          <rect width="24" height="16" fill="#ce1126" />
          <rect width="24" height="12" fill="#003893" />
          <rect width="24" height="8" fill="#fcd116" />
        </>
      );
    case "ec":
      return (
        <>
          <rect width="24" height="16" fill="#ed1c24" />
          <rect width="24" height="12" fill="#034ea2" />
          <rect width="24" height="8" fill="#ffdd00" />
          <circle cx="12" cy="8" r="2" fill="#8a5a2b" />
        </>
      );
    case "py":
      return (
        <>
          <rect width="24" height="16" fill="#0038a8" />
          <rect width="24" height="10.66" fill="#ffffff" />
          <rect width="24" height="5.34" fill="#d52b1e" />
          <circle cx="12" cy="8" r="1.8" fill="#4e8a3a" />
        </>
      );
    case "pe":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="8" height="16" fill="#d91023" />
          <rect x="16" width="8" height="16" fill="#d91023" />
        </>
      );
    case "uy":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect y="1.78" width="24" height="1.78" fill="#0038a8" />
          <rect y="5.33" width="24" height="1.78" fill="#0038a8" />
          <rect y="8.89" width="24" height="1.78" fill="#0038a8" />
          <rect y="12.44" width="24" height="1.78" fill="#0038a8" />
          <rect width="9" height="9" fill="#ffffff" />
          <circle cx="4.5" cy="4.5" r="2" fill="#f6c200" />
        </>
      );
    case "ve":
      return (
        <>
          <rect width="24" height="16" fill="#cf142b" />
          <rect width="24" height="10.66" fill="#00247d" />
          <rect width="24" height="5.34" fill="#ffcc00" />
          <circle cx="7" cy="9" r="0.6" fill="#ffffff" />
          <circle cx="8.8" cy="7.6" r="0.6" fill="#ffffff" />
          <circle cx="10.8" cy="6.9" r="0.6" fill="#ffffff" />
          <circle cx="13.2" cy="6.9" r="0.6" fill="#ffffff" />
          <circle cx="15.2" cy="7.6" r="0.6" fill="#ffffff" />
          <circle cx="17" cy="9" r="0.6" fill="#ffffff" />
          <circle cx="18.4" cy="10.8" r="0.6" fill="#ffffff" />
          <circle cx="5.6" cy="10.8" r="0.6" fill="#ffffff" />
        </>
      );
    case "ma":
      return (
        <>
          <rect width="24" height="16" fill="#c1272d" />
          <polygon points={starPoints(12, 8.4, 4)} fill="none" stroke="#006233" strokeWidth="0.9" />
        </>
      );
    case "sn":
      return (
        <>
          <rect width="24" height="16" fill="#fdef42" />
          <rect width="8" height="16" fill="#00853f" />
          <rect x="16" width="8" height="16" fill="#e31b23" />
          <polygon points={starPoints(12, 8.3, 3)} fill="#00853f" />
        </>
      );
    case "jp":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <circle cx="12" cy="8" r="4.8" fill="#bc002d" />
        </>
      );
    case "mx":
      return (
        <>
          <rect width="24" height="16" fill="#ffffff" />
          <rect width="8" height="16" fill="#006847" />
          <rect x="16" width="8" height="16" fill="#ce1126" />
          <circle cx="12" cy="8" r="2.2" fill="#8c6a3a" />
        </>
      );
    default:
      return undefined;
  }
}

/**
 * A small flag: our drawing when there is one, else the flag-icons SVG of the code as an image,
 * cover-fitted into the same 16×11 box. An unknown code renders nothing, so the caller can fall back.
 */
export function Flag({ code, title }: { code: string; title: string }) {
  const drawing = shapes(code);
  if (drawing === undefined) {
    const url = flagUrl(code);
    if (url === undefined) {
      return null;
    }
    return (
      <img
        className="flag"
        src={url}
        width="16"
        height="11"
        alt={title}
        title={title}
        loading="lazy"
        style={{ objectFit: "cover" }}
      />
    );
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
  return code !== undefined && (shapes(code) !== undefined || flagUrl(code) !== undefined);
}
