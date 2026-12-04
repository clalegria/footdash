import type { CSSProperties } from "react";

// Club colours (.claude/rules/ui.md). The theme is a document attribute, so the
// maths here is pure: faintness is worked out for both themes and handed to CSS as classes.

/** Approximations of the card background (`--color-card`) in each theme. */
const CARD_LIGHT = "#fdfdfe";
const CARD_DARK = "#262b31";
/**
 * A colour closer than this to the card (straight-line distance between the two in RGB, 0 to
 * 441) disappears into it: white on the light card, black on the dark one. Yellow or light blue
 * on white are far enough, since their hue differs even where their brightness doesn't.
 */
const FAINT_BELOW = 80;

const TEXT_DARK = "#111418";
const TEXT_LIGHT = "#ffffff";

/** WCAG relative luminance of `#rrggbb`, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const linear = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linear((n >> 16) & 255) + 0.7152 * linear((n >> 8) & 255) + 0.0722 * linear(n & 255)
  );
}

/** WCAG contrast ratio between two `#rrggbb` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const x = relativeLuminance(a);
  const y = relativeLuminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Straight-line distance between two `#rrggbb` colours in RGB, 0 (same) to 441 (black to white). */
export function rgbDistance(a: string, b: string): number {
  const x = Number.parseInt(a.slice(1), 16);
  const y = Number.parseInt(b.slice(1), 16);
  const red = ((x >> 16) & 255) - ((y >> 16) & 255);
  const green = ((x >> 8) & 255) - ((y >> 8) & 255);
  const blue = (x & 255) - (y & 255);
  return Math.sqrt(red * red + green * green + blue * blue);
}

/** Black-ish or white text, whichever has the higher contrast on this colour. */
export function textOn(hex: string): string {
  return contrastRatio(hex, TEXT_DARK) >= contrastRatio(hex, TEXT_LIGHT) ? TEXT_DARK : TEXT_LIGHT;
}

/** Whether the colour nearly matches the card, in the light and in the dark theme. */
export function faintPerTheme(hex: string): { light: boolean; dark: boolean } {
  return {
    light: rgbDistance(hex, CARD_LIGHT) < FAINT_BELOW,
    dark: rgbDistance(hex, CARD_DARK) < FAINT_BELOW,
  };
}

type ClubProps = { className: string; style: CSSProperties };

/** Class names for the faint themes; CSS picks one by the document's theme. */
function faintClasses(hex: string): string[] {
  const faint = faintPerTheme(hex);
  return [faint.light ? "faint-light" : "", faint.dark ? "faint-dark" : ""].filter((c) => c !== "");
}

/** Props for the wash behind an unpicked club's name; undefined without a colour. */
export function washProps(colour: string | undefined): ClubProps | undefined {
  if (colour === undefined) return undefined;
  return {
    className: ["club-wash", ...faintClasses(colour)].join(" "),
    // CSS custom properties are not in CSSProperties' keys, hence the cast.
    style: { "--c": colour, "--on-c": textOn(colour) } as CSSProperties,
  };
}

/** Props for a club's colour cue that isn't a pick: a top scorer's band, a table leader's bar. */
export function rowProps(colour: string | undefined): ClubProps | undefined {
  if (colour === undefined) return undefined;
  return {
    className: ["club-row", ...faintClasses(colour)].join(" "),
    style: { "--c": colour, "--on-c": textOn(colour) } as CSSProperties,
  };
}

/** Props for a picked club's row or chip, filled with its colour; undefined without one. */
export function pickedProps(colour: string | undefined): ClubProps | undefined {
  if (colour === undefined) return undefined;
  return {
    className: ["sel-colour", ...faintClasses(colour)].join(" "),
    style: { "--c": colour, "--on-c": textOn(colour) } as CSSProperties,
  };
}
