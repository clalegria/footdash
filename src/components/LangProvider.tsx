import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { DICTIONARY, type Dictionary, type Lang, readLang, saveLang } from "../lib/i18n.js";

type LangState = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** The dictionary for the current language: every visible word comes from here. */
  t: Dictionary;
};

const LangContext = createContext<LangState | null>(null);

/** Holds the language choice for the whole app and remembers it between visits. */
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);

  useEffect(() => {
    document.documentElement.lang = DICTIONARY[lang].htmlLang;
  }, [lang]);

  function setLang(next: Lang) {
    saveLang(next);
    setLangState(next);
  }

  return (
    <LangContext.Provider value={{ lang, setLang, t: DICTIONARY[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

/** The current language, its setter and its dictionary. Must be inside LangProvider. */
export function useLang(): LangState {
  const state = useContext(LangContext);
  if (state === null) {
    throw new Error("useLang must be used inside LangProvider");
  }
  return state;
}
