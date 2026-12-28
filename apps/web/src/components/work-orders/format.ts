import type { StaffTexts } from "@/lib/i18n/staff";
import type { listPlaces } from "@/lib/properties/queries";
import type { WorkOrder } from "@/lib/work-orders/queries";
import { spaceName } from "@/lib/work-orders/schemas";
import type { PlaceOptions } from "./forms";

// All customers are in this time zone for now.
const timeZone = "Europe/Skopje";

export const formatDate = (t: StaffTexts, day: string) =>
  new Intl.DateTimeFormat(t.locale, { dateStyle: "medium" }).format(
    new Date(day),
  );
export const formatMoney = (t: StaffTexts, amount: number) =>
  new Intl.NumberFormat(t.locale, {
    style: "currency",
    currency: "MKD",
    trailingZeroDisplay: "stripIfInteger",
  }).format(amount);
export const formatDateTime = (t: StaffTexts, moment: string) =>
  new Intl.DateTimeFormat(t.locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(moment));

type Place = Pick<
  WorkOrder,
  | "property_name"
  | "building_name"
  | "space_kind"
  | "space_label"
  | "space_level"
>;

export const placeName = (t: StaffTexts, order: Place) =>
  [
    order.building_name !== order.property_name && order.building_name,
    order.space_kind &&
      spaceName(t, {
        kind: order.space_kind,
        label: order.space_label,
        level: order.space_level,
      }),
  ]
    .filter(Boolean)
    .join(" · ");

export const placeOptions = (
  t: StaffTexts,
  places: Awaited<ReturnType<typeof listPlaces>>,
): PlaceOptions => [
  ["", t.places.wholeProperty],
  ...places.flatMap((building): PlaceOptions => [
    [building.id, t.places.wholeBuildingOf(building.name)],
    ...building.spaces.map((space): [string, string] => [
      `${building.id}:${space.id}`,
      `${building.name}: ${spaceName(t, space)}`,
    ]),
  ]),
];
