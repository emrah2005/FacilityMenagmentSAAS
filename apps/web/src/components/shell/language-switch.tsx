import { setLanguage } from "@/lib/i18n/actions";
import { languageNames } from "@/lib/i18n/resident";
import { getLanguage, getTexts } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

export async function LanguageSwitch() {
  const [current, t] = await Promise.all([getLanguage(), getTexts()]);
  return (
    <div role="group" aria-label={t.language} className="flex gap-1">
      {Object.entries(languageNames).map(([key, name]) => (
        <form key={key} action={setLanguage.bind(null, key)}>
          <button
            type="submit"
            lang={key}
            aria-pressed={key === current}
            className={cn(
              "h-10 rounded-control px-3 text-xs",
              key === current
                ? "font-medium"
                : "text-primary hover:bg-canvas hover:underline",
            )}
          >
            {name}
          </button>
        </form>
      ))}
    </div>
  );
}
