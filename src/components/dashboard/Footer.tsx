import { formatCheckTime } from "../../lib/time.js";
import { useLang } from "../LangProvider.js";

/** One line: when the data was last checked. `utc` is the snapshot's checkedUtc, else its generatedUtc. */
export function Footer({ utc }: { utc: string }) {
  const { t } = useLang();
  return <footer className="foot">{t.checkedAt(formatCheckTime(utc))}</footer>;
}
