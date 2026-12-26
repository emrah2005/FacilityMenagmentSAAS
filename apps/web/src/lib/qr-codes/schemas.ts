import { z } from "zod";
import type { StaffTexts } from "@/lib/i18n/staff";
import { location } from "@/lib/work-orders/schemas";

export const qrCodeSchema = (t: StaffTexts) =>
  z.object({ location: location(t) });

// Such an address works only on this computer or in this office or home network.
export function isLocalAddress(origin: string) {
  const { hostname } = new URL(origin);
  return (
    hostname === "localhost" ||
    /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(hostname)
  );
}
