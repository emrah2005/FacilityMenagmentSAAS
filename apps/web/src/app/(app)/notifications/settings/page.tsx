import { PreferencesForm } from "@/components/notifications/preferences-form";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { findPreferences } from "@/lib/notifications/queries";

export const generateMetadata = titleIn((t) => t.notifications.settingsTitle);

export default async function NotificationSettingsPage() {
  const [t, preferences] = await Promise.all([getTexts(), findPreferences()]);
  return (
    <>
      <BackLink href="/notifications">{t.notifications.title}</BackLink>
      <PageHeader
        title={t.notifications.settingsTitle}
        description={t.notifications.settingsText}
      />
      <Card className="max-w-2xl">
        <PreferencesForm {...preferences} />
        {preferences.channels.length === 0 && (
          <p className="mt-5 text-muted">{t.notifications.offChannels}</p>
        )}
      </Card>
    </>
  );
}
