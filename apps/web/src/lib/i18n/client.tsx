"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Language } from "./resident";
import { staffTexts } from "./staff";

const LanguageContext = createContext<Language>("mk");

export function LanguageProvider({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export const useTexts = () => staffTexts(useContext(LanguageContext));
