"use client";

import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import type { PlaceOptions } from "@/components/work-orders/forms";
import { useTexts } from "@/lib/i18n/client";
import { createQrCode } from "@/lib/qr-codes/actions";
import { qrCodeSchema } from "@/lib/qr-codes/schemas";

export function CreateQrCodeForm({
  propertyId,
  places,
}: {
  propertyId: string;
  places: PlaceOptions;
}) {
  const t = useTexts();
  return (
    <ActionForm
      columns
      schema={qrCodeSchema(t)}
      action={createQrCode.bind(null, propertyId)}
      submitLabel={t.qrCodes.add}
      fields={[
        {
          name: "location",
          label: t.qrCodes.where,
          type: "select",
          options: places,
        },
      ]}
    />
  );
}

export function PrintButton() {
  const t = useTexts();
  return (
    <Button variant="outline" onClick={() => window.print()}>
      {t.qrCodes.print}
    </Button>
  );
}
