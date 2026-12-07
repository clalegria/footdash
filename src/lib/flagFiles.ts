/**
 * The flag-icons package's SVGs, one URL per file. Only the URLs are in the bundle (each SVG is
 * its own asset, fetched when an <img> shows it); the package's CSS, which pulls in every flag, is not used.
 */
const flagFiles = import.meta.glob<string>("../../node_modules/flag-icons/flags/4x3/*.svg", {
  query: "?no-inline",
  import: "default",
  eager: true,
});

/** URL of a code's flag by its file name ("ma", "gb-eng"). */
const flagUrls = new Map<string, string>();
for (const [path, url] of Object.entries(flagFiles)) {
  const file = path.slice(path.lastIndexOf("/") + 1);
  flagUrls.set(file.replace(/\.svg$/, ""), url);
}

/** The SVG's URL for a flag-icons code, or undefined when the package has no such flag. */
export function flagUrl(code: string): string | undefined {
  return flagUrls.get(code);
}
