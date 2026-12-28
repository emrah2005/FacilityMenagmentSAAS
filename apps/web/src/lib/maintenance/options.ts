import "server-only";
import { placeOptions } from "@/components/work-orders/format";
import { listAssetChoices } from "@/lib/assets/queries";
import { listContractorChoices } from "@/lib/contractors/queries";
import { listDepartments } from "@/lib/employees/queries";
import type { StaffTexts } from "@/lib/i18n/staff";
import { listPlaces } from "@/lib/properties/queries";
import { listWorkers, type Plan } from "./queries";
import { assetTarget } from "./schemas";

type Option = [value: string, name: string];

// Everything that can be chosen in the form of a plan. What the plan already uses stays in
// the lists, even when it was switched off.
export async function planOptions(
  t: StaffTexts,
  propertyId: string,
  plan?: Plan,
) {
  const [places, assets, departments, workers, contractors] = await Promise.all(
    [
      listPlaces(propertyId),
      listAssetChoices(propertyId, plan?.asset_id),
      listDepartments(),
      listWorkers(propertyId),
      listContractorChoices(plan?.contractor_id),
    ],
  );
  const people = workers.map(({ member_id, name }): Option => [
    member_id,
    name,
  ]);
  if (
    plan?.assignee_id &&
    !people.some(([member]) => member === plan.assignee_id)
  ) {
    people.push([
      plan.assignee_id,
      plan.assignee_name ?? t.workOrders.unknownPerson,
    ]);
  }
  return {
    assets,
    targets: [
      ...placeOptions(t, places),
      ...assets.map(({ id, name }): Option => [
        assetTarget(id),
        t.maintenance.targetEquipment(name),
      ]),
    ],
    departments: departments
      .filter(({ id, is_active }) => is_active || id === plan?.department_id)
      .map(({ id, name }): Option => [id, name]),
    people,
    contractors,
  };
}
