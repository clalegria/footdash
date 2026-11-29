/**
 * The screens to capture, in order, and how a reader gets to each.
 *
 * Each browser context starts with empty storage, so a step is reached by clicking
 * on from the one before it: `reach` assumes the page is showing the previous
 * step's screen. Locators go by role and visible text, as a reader finds things,
 * never by CSS class: the styling is the thing these pictures are for checking, and
 * it moves. The labels are the PT ones from `src/lib/i18n.ts` (PT is the default
 * language), so a change there needs a change here.
 *
 * A step is defensive: an optional one returns a reason and is skipped (nothing
 * captured, the walk goes on); a required one that cannot find its element throws,
 * naming the step and what it looked for.
 */

import type { Locator, Page } from "playwright";

export interface Variant {
  /** The viewport's name: `phone`, `desktop`, `laptop` or `wide`. */
  readonly name: string;
  readonly phone: boolean;
}

export interface Step {
  /** The screen's slug in the PNG's file name. */
  readonly name: string;
  /**
   * Gets from the previous step's screen to this one and waits until it is drawn.
   * Returns a reason to skip the capture; nothing to capture is not a failure.
   */
  readonly reach: (page: Page, variant: Variant) => Promise<string | undefined>;
}

/** How long to wait for an element a step needs before reporting it missing. */
const FIND_MS = 5_000;

/** How long to wait for an element a step can do without. */
const OPTIONAL_MS = 1_500;

/** The labels these steps click, as `i18n.ts` words them in PT. */
const VIEW_MAIN = "Clubes (principal)";
const VIEW_SECONDARY = "Clubes (secundária)";
const MORE_ROOM_FOR_MATCHES = "Mais espaço para os jogos";
const FULL_TABLES = "Classificações completas";
const SETTINGS_HEADING = "Definições";
const ABOUT_HEADING = "Sobre este projeto";
const WHATS_NEW_HEADING = "Novidades";

/** Waits for `locator`, or fails naming the step and what it looked for. */
async function need(step: string, what: string, locator: Locator): Promise<Locator> {
  try {
    await locator.waitFor({ state: "visible", timeout: FIND_MS });
  } catch {
    throw new Error(`Step "${step}": did not find ${what}.`);
  }
  return locator;
}

/** True if `locator` shows within a short wait. */
async function appears(locator: Locator): Promise<boolean> {
  try {
    await locator.waitFor({ state: "visible", timeout: OPTIONAL_MS });
    return true;
  } catch {
    return false;
  }
}

export const STEPS: readonly Step[] = [
  {
    name: "main",
    reach: async (page) => {
      // Each league table sits in a section named after its competition: a region.
      await need("main", "a league table (a region)", page.getByRole("region").first());
      return undefined;
    },
  },
  {
    // The first league's options menu, open; the next step closes it.
    name: "menu",
    reach: async (page) => {
      const trigger = await need(
        "menu",
        'a "Mais opções" button',
        page.getByRole("button", { name: "Mais opções" }).first(),
      );
      await trigger.click();
      await need("menu", "the open menu", page.getByRole("menu"));
      return undefined;
    },
  },
  {
    name: "secondary",
    reach: async (page) => {
      // Closes the menu the step before may have left open.
      await page.keyboard.press("Escape");
      const button = await need(
        "secondary",
        `the "${VIEW_SECONDARY}" button`,
        page.getByRole("button", { name: VIEW_SECONDARY, exact: true }),
      );
      await button.click();
      await need(
        "secondary",
        `the "${VIEW_SECONDARY}" button pressed`,
        page.getByRole("button", { name: VIEW_SECONDARY, exact: true, pressed: true }),
      );
      await need("secondary", "a league table (a region)", page.getByRole("region").first());
      return undefined;
    },
  },
  {
    name: "compact",
    reach: async (page) => {
      const main = await need(
        "compact",
        `the "${VIEW_MAIN}" button`,
        page.getByRole("button", { name: VIEW_MAIN, exact: true }),
      );
      await main.click();
      await need(
        "compact",
        `the "${VIEW_MAIN}" button pressed`,
        page.getByRole("button", { name: VIEW_MAIN, exact: true, pressed: true }),
      );
      // The divider button reads "more room for the matches" until it is pressed.
      const divider = page.getByRole("button", { name: MORE_ROOM_FOR_MATCHES });
      if (!(await appears(divider))) {
        return `no "${MORE_ROOM_FOR_MATCHES}" button on the main view`;
      }
      await divider.click();
      await need(
        "compact",
        "the divider button's other label",
        page.getByRole("button", { name: FULL_TABLES }),
      );
      return undefined;
    },
  },
  {
    name: "settings",
    reach: async (page) => {
      await page.goto("/settings");
      await need(
        "settings",
        `the "${SETTINGS_HEADING}" heading`,
        page.getByRole("heading", { name: SETTINGS_HEADING, level: 1 }),
      );
      return undefined;
    },
  },
  {
    name: "about",
    reach: async (page) => {
      await page.goto("/about");
      await need(
        "about",
        `the "${ABOUT_HEADING}" heading`,
        page.getByRole("heading", { name: ABOUT_HEADING, level: 1 }),
      );
      return undefined;
    },
  },
  {
    name: "whats-new",
    reach: async (page) => {
      await page.goto("/about?tab=whats-new");
      await need(
        "whats-new",
        `the "${WHATS_NEW_HEADING}" heading`,
        page.getByRole("heading", { name: WHATS_NEW_HEADING, level: 1 }),
      );
      return undefined;
    },
  },
];
