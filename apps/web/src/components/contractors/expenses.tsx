import Link from "next/link";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { formatDate, formatMoney } from "@/components/work-orders/format";
import { cancelExpense } from "@/lib/contractors/actions";
import type { Expense } from "@/lib/contractors/queries";
import { getTexts } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

// Counted in deni, because sums of fractions are not exact.
const total = (expenses: Expense[]) =>
  expenses
    .filter(({ cancelled_at }) => !cancelled_at)
    .reduce((sum, { amount }) => sum + Math.round(amount * 100), 0) / 100;

export async function Expenses({
  expenses,
  canManage,
  linkWork = false,
}: {
  expenses: Expense[];
  canManage: boolean;
  linkWork?: boolean;
}) {
  const t = await getTexts();
  const e = t.expenses;
  if (expenses.length === 0) {
    return <p className="mb-5 text-muted">{e.none}</p>;
  }
  return (
    <>
      <p className="mb-2 font-medium">
        {e.total}: {formatMoney(t, total(expenses))}
      </p>
      <ul className="mb-5 divide-y divide-line">
        {expenses.map((expense) => (
          <li
            key={expense.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0 flex-1 basis-48">
              <p className="break-words">{expense.description}</p>
              <p className="mt-0.5 text-xs break-words text-muted">
                {[
                  formatDate(t, expense.spent_on),
                  linkWork ? expense.property_name : expense.contractor_name,
                  expense.invoice_number &&
                    `${e.invoice}: ${expense.invoice_number}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {linkWork && expense.work_order_id && (
                  <>
                    {" · "}
                    <Link
                      href={`/work-orders/${expense.work_order_id}`}
                      className="text-primary hover:underline"
                    >
                      {expense.work_order_number
                        ? `WO-${expense.work_order_number}`
                        : t.workOrders.one}
                    </Link>
                  </>
                )}
              </p>
              {expense.cancelled_at && (
                <p className="mt-0.5 text-xs break-words text-danger">
                  {e.cancelled}: {expense.cancel_reason}
                </p>
              )}
            </div>
            <span
              className={cn(
                "font-medium whitespace-nowrap",
                expense.cancelled_at && "text-muted line-through",
              )}
            >
              {formatMoney(t, expense.amount)}
            </span>
            {canManage && !expense.cancelled_at && (
              <ConfirmButton
                label={e.cancel}
                title={e.cancelTitle}
                description={`${expense.description}, ${formatMoney(t, expense.amount)}. ${e.cancelText}`}
                note={{ label: e.cancelReason, required: true }}
                action={cancelExpense.bind(null, expense.id)}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
