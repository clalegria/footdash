import type { Lang } from "../lib/i18n.js";
import { useLang } from "./LangProvider.js";

const LANGS: { code: Lang; label: string }[] = [
  { code: "pt", label: "PT" },
  { code: "en", label: "EN" },
];

/** The PT / EN switch. The two codes are the same in both languages, so they are not translated. */
export function LangToggle() {
  const { lang, setLang, t } = useLang();
  return (
    <fieldset className="lang" aria-label={t.langGroup}>
      {LANGS.map((item) => (
        <button
          key={item.code}
          type="button"
          aria-pressed={lang === item.code}
          onClick={() => {
            setLang(item.code);
          }}
        >
          {item.label}
        </button>
      ))}
    </fieldset>
  );
}
