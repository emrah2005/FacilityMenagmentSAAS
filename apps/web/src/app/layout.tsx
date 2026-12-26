import type { Metadata } from "next";
import { Inter, Montserrat } from "next/font/google";
import { APP_NAME } from "@/lib/brand";
import { LanguageProvider } from "@/lib/i18n/client";
import { getLanguage, getTexts } from "@/lib/i18n/server";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext", "cyrillic"],
});

// Headings and the wordmark.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin", "latin-ext", "cyrillic"],
});

// The language comes from a cookie, so every page is made for its visitor.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTexts();
  return {
    title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
    description: t.appDescription,
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const language = await getLanguage();
  return (
    <html
      lang={language}
      className={`${inter.variable} ${montserrat.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans text-sm">
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
