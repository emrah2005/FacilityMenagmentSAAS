import { notFound } from "next/navigation";
import { CreatePropertyForm } from "@/components/properties/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.properties.add);

export default async function NewPropertyPage() {
  const t = await getTexts();
  const { can } = await requireWorkspace();
  if (!can("properties.manage")) notFound();
  return (
    <div className="max-w-3xl">
      <BackLink href="/properties">{t.properties.title}</BackLink>
      <PageHeader title={t.properties.add} description={t.properties.addText} />
      <Card>
        <CreatePropertyForm />
      </Card>
    </div>
  );
}
