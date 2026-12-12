"use client";

import { useEffect, useState } from "react";

export type TaxiyaLanguage = "es" | "en" | "ru" | "fr";

const STORAGE_KEY = "taxiya_language";
const EVENT_NAME = "taxiya-language-change";

export function useTaxiyaLanguage() {
  const [language, setLanguageState] = useState<TaxiyaLanguage>("es");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "es" || saved === "en" || saved === "ru" || saved === "fr") {
      setLanguageState(saved);
    }
    const sync = (event?: Event) => {
      const value = event instanceof CustomEvent ? event.detail : window.localStorage.getItem(STORAGE_KEY);
      if (value === "es" || value === "en" || value === "ru" || value === "fr") setLanguageState(value);
    };
    window.addEventListener("storage", sync);
    window.addEventListener(EVENT_NAME, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(EVENT_NAME, sync);
    };
  }, []);

  function setLanguage(language: TaxiyaLanguage) {
    window.localStorage.setItem(STORAGE_KEY, language);
    setLanguageState(language);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: language }));
  }

  return [language, setLanguage] as const;
}
