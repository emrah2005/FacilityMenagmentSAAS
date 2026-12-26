"use server";

import { cookies } from "next/headers";
import { readLanguage } from "./resident";
import { LANGUAGE_COOKIE } from "./server";

// Next.js draws the page again after this, in the new language.
export async function setLanguage(language: string) {
  (await cookies()).set(LANGUAGE_COOKIE, readLanguage(language), {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
    sameSite: "lax",
  });
}
