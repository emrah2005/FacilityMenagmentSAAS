import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { placeOptions } from "@/components/work-orders/format";
import { EditWorkOrderForm } from "@/components/work-orders/forms";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPlaces } from "@/lib/properties/queries";
import { findWorkOrder } from "@/lib/work-orders/queries";
import { isFinal } from "@/lib/work-orders/schemas";

export const generateMetadata = titleIn((t) => t.workOrders.edit);

export default async function EditWorkOrderPage({
  params,
}: PageProps<"/work-orders/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const [{ can }, order] = await Promise.all([
    requireWorkspace(),
    findWorkOrder(id),
  ]);
  if (!can("work_orders.manage") || isFinal(order.status)) notFound();
  const places = await listPlaces(order.property_id);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/work-orders/${id}`}>WO-{order.number}</BackLink>
      <PageHeader
        title={t.workOrders.edit}
        description={[`WO-${order.number}`, order.property_name]
          .filter(Boolean)
          .join(" · ")}
      />
      <Card>
        <EditWorkOrderForm
          id={id}
          places={placeOptions(t, places)}
          values={{
            title: order.title,
            category: order.category,
            priority: order.priority,
            location: [order.building_id, order.space_id]
              .filter(Boolean)
              .join(":"),
            dueOn: order.due_on ?? "",
            description: order.description ?? "",
          }}
        />
      </Card>
    </div>
  );
}
