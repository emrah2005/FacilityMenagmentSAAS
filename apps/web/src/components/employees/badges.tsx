import { Badge } from "@/components/ui/badge";
import type { Employee } from "@/lib/employees/queries";
import type { StaffTexts } from "@/lib/i18n/staff";

export function EmployeeBadges({
  t,
  employee,
}: {
  t: StaffTexts;
  employee: Employee;
}) {
  const e = t.employees;
  return (
    <span className="flex flex-wrap gap-2">
      {!employee.is_active && <Badge>{e.inactive}</Badge>}
      {!employee.member_id && <Badge tone="info">{e.noAccount}</Badge>}
      {employee.isAway && <Badge tone="warning">{e.away}</Badge>}
      {employee.availability && (
        <Badge
          tone={employee.availability === "available" ? "success" : "warning"}
        >
          {e.availabilities[employee.availability]}
        </Badge>
      )}
    </span>
  );
}
