import "server-only";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { readLanguage } from "./resident";
import { staffTexts, type StaffTexts } from "./staff";

export const LANGUAGE_COOKIE = "language";

export const getLanguage = async () =>
  readLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);

export const getTexts = async () => staffTexts(await getLanguage());

export const titleIn =
  (pick: (t: StaffTexts) => string) => async (): Promise<Metadata> => ({
    title: pick(await getTexts()),
  });
