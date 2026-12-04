import * as React from "react";
import { dict, type DictKey, type Lang } from "./dict";

export type { DictKey };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: DictKey) => string };
const I18nContext = React.createContext<Ctx>({ lang: "zh", setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = React.useState<Lang>("zh");
  React.useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);
  const t = React.useCallback((key: DictKey) => dict[lang][key] ?? key, [lang]);
  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => React.useContext(I18nContext);
