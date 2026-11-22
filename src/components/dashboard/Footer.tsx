import { freshnessText, providerFreshness } from "../../lib/dashboard.js";
import type { SourceStatus } from "../../model.js";
import { useLang } from "../LangProvider.js";

/** One line: each provider's freshness. A stale provider is marked and says how old its data is. */
export function Footer({
  sources,
  generatedUtc,
  now,
}: {
  sources: SourceStatus[];
  generatedUtc: string;
  now: Date;
}) {
  const { lang } = useLang();
  const providers = providerFreshness(sources, generatedUtc, now);
  return (
    <footer className="foot">
      {providers.map((p) => (
        <span className="src" key={p.provider}>
          <span className={p.stale ? "stale" : "ok"} />
          {`${p.provider} · `}
          {p.stale ? (
            <span className="warn-text">{freshnessText(lang, true, p.ageMinutes)}</span>
          ) : (
            freshnessText(lang, false, p.ageMinutes)
          )}
        </span>
      ))}
    </footer>
  );
}
