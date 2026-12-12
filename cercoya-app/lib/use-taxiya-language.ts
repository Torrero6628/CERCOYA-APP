"use client";

import { useCallback, useSyncExternalStore } from "react";

export type TaxiyaLanguage = "es" | "en" | "ru" | "fr";

const STORAGE_KEY = "taxiya_language";
const EVENT_NAME = "taxiya-language-change";

function readLanguage(): TaxiyaLanguage {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  return saved === "es" || saved === "en" || saved === "ru" || saved === "fr" ? saved : "es";
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(EVENT_NAME, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(EVENT_NAME, onStoreChange);
  };
}

function getServerLanguage(): TaxiyaLanguage {
  return "es";
}

export function useTaxiyaLanguage() {
  const language = useSyncExternalStore(subscribe, readLanguage, getServerLanguage);
  const setLanguage = useCallback((nextLanguage: TaxiyaLanguage) => {
    window.localStorage.setItem(STORAGE_KEY, nextLanguage);
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  }, []);

  return [language, setLanguage] as const;
}
