/**
 * Removes CSS cascade layers (`@layer`) from a stylesheet, keeping their rules.
 * Chrome before 99 (such as the LG webOS 22 TV's Chrome 87) drops a whole `@layer`
 * block, and with it every Tailwind rule. Tailwind lists its layers in source order
 * and the app's own CSS comes after them unlayered, so plain source order gives the
 * same cascade as the layers did.
 */

/** True for a character that can continue a CSS identifier: `@layer-x` is not `@layer`. */
function isNameChar(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z0-9_-]/.test(char);
}

/**
 * `@layer a, b;` statements are dropped and `@layer name { ... }` (or `@layer { ... }`)
 * is replaced by its contents. A character scan that skips strings and comments, so a
 * `}` or `@layer` inside either is left alone.
 */
export function unwrapCssLayers(css: string): string {
  let out = "";
  // One entry per open `{`: true when it belongs to an unwrapped layer (its `}` is dropped too).
  const openBlocks: boolean[] = [];
  let i = 0;

  while (i < css.length) {
    const char = css.charAt(i);

    // A comment: copied as it is.
    if (char === "/" && css.charAt(i + 1) === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      out += css.slice(i, stop);
      i = stop;
      continue;
    }

    // A string: copied up to its closing quote, a backslash escaping the next character.
    if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < css.length && css.charAt(j) !== char) {
        j += css.charAt(j) === "\\" ? 2 : 1;
      }
      out += css.slice(i, j + 1);
      i = j + 1;
      continue;
    }

    // `@layer`: read its names up to a `;` (a statement) or a `{` (a block).
    if (css.startsWith("@layer", i) && !isNameChar(css[i + 6])) {
      let j = i + 6;
      while (j < css.length && css.charAt(j) !== ";" && css.charAt(j) !== "{") {
        j++;
      }
      if (css.charAt(j) === "{") {
        openBlocks.push(true);
      }
      i = j + 1;
      continue;
    }

    if (char === "{") {
      openBlocks.push(false);
    } else if (char === "}") {
      // The closing brace of an unwrapped layer is dropped.
      if (openBlocks.pop() === true) {
        i++;
        continue;
      }
    }

    out += char;
    i++;
  }

  return out;
}
