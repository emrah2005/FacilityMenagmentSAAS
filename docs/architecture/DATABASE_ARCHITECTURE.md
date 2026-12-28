# Database architecture

**Date:** 28 December 2026. This describes the migrations in `supabase/migrations`. Planned tables are in the [schema proposal](../database/schema-proposal.md).

| Migration                                   | Adds                                                            | On the hosted development project |
| ------------------------------------------- | --------------------------------------------------------------- | --------------------------------- |
| `security_baseline`                         | No API access without an explicit grant                         | Yes                               |
| `companies_and_roles`                       | Companies, profiles, roles, members, audit log                  | Yes                               |
| `properties`                                | Properties, buildings, spaces, property assignment              | Yes                               |
| `work_orders`                               | Work orders, steps, history                                     | Yes                               |
| `resident_requests`                         | QR codes, reports, messages                                     | Yes                               |
| `report_limits_and_account_deletion`        | Report limits, removal of personal data                         | Yes                               |
| `work_order_photos`, `visitors_open_photos` | Private photos                                                  | Yes                               |
| `employees`                                 | Employees, departments, absences, invitations                   | Yes                               |
| `department_assignment`                     | Department on work orders, lead and helpers, assignment periods | Yes                               |
| `invitations_and_notifications`             | Joining a company, notifications, preferences, delivery queue   | Yes                               |
| `contractors_and_equipment`                 | Contractors, equipment, costs, documents                        | Yes                               |
| `maintenance_plans`                         | Regular maintenance and its hourly timer                        | Yes                               |

```mermaid
erDiagram
  organizations ||--o{ organization_members : has
  roles ||--o{ organization_members : "given to"
  organizations ||--o{ properties : owns
  properties ||--o{ buildings : has
  buildings ||--o{ spaces : has
  properties ||--o{ work_orders : has
  organization_members |o--o{ work_orders : "leads"
  work_orders ||--o{ work_order_assignments : "lead and helpers"
  organization_members ||--o{ work_order_assignments : "works on"
  organization_members ||--o{ notifications : receives
  notifications ||--o{ notification_deliveries : "email and push"
  work_orders ||--o{ work_order_events : history
  work_orders ||--o{ work_order_comments : messages
  work_orders ||--o{ maintenance_requests : "reported by"
  properties ||--o{ qr_codes : has
  qr_codes ||--o{ maintenance_requests : receives
```

## Names in the brief

The brief lists tables that already exist under other names. They were not duplicated.

| Brief                       | Here                               |
| --------------------------- | ---------------------------------- |
| organization_users, users   | `organization_members`, `profiles` |
| floors, units, common areas | `spaces` with a kind               |
| tickets                     | `work_orders`                      |
| ticket_status_history       | `work_order_events`                |
| ticket_assignments          | `work_order_assignments`           |
| ticket_comments             | `work_order_comments`              |
| resident request            | `maintenance_requests`             |

## Rules

1. Every company table has `organization_id`. Links between tables include it, so a row cannot point to another company.
2. Row Level Security is on everywhere. Access follows the person's role and assigned properties.
3. Functions with raised rights live in the `private` schema, which the API cannot reach. Public functions only pass the call on.
4. Steps of a work order are rows in `private.work_order_transitions`. A change that is not listed fails.
5. History, audit log and counters are written only by the database.
6. Edit forms save only if `updated_at` is still the value they were opened with. The app checks this (`lib/record-version.ts`). A new edit form must do the same.

## Who sees a work order

| Role permission              | Sees                                            |
| ---------------------------- | ----------------------------------------------- |
| See all work orders          | All in their properties                         |
| Work on work orders          | Only those they lead, help with or added        |
| Manage work orders           | Also the contact details of the resident        |
| Resident with a private link | Number, own text, simple steps, public messages |

## Work order steps

```mermaid
flowchart LR
  submitted --> under_review
  new --> under_review
  under_review --> awaiting_approval --> approved
  under_review --> approved --> assigned --> in_progress
  in_progress <--> waiting["waiting for contractor, parts or resident"]
  in_progress --> resolved --> closed
  closed --> reopened
```

The picture shows the main path. Rejecting, cancelling and shortcuts are in the `work_orders` migration.

## Personal data

- Contact details of residents are optional and stored only in `maintenance_requests`.
- They are not copied to the audit log, so they can be removed later.
- **Missing:** a screen to remove them and an automatic retention period. Both are needed before real residents use the system.

## Deleting a login

Deleting a user in Supabase runs `private.prepare_user_deletion()` first:

- The profile and memberships disappear. The name is removed from histories and messages; records stay, with a random ID in place of the person.
- Work assigned to the person has nobody assigned, so a manager must choose again.
- The only owner cannot be deleted while colleagues are active.
- When the last active person goes, the company is suspended and its records are kept.
- Supabase's "soft delete" option does not run these steps.

## Contractors, equipment and regular maintenance

- `contractors`, `assets` and `maintenance_plans` are switched off, not deleted, so history stays complete.
- `work_order_contractors` holds every period of a contractor on a work order. A period is ended, never overwritten.
- `expenses` can only be added or cancelled with a reason.
- `documents` belong to a contractor or to equipment. The files are in the private bucket `documents`: PDF or JPEG, at most 4 MB.
- `private.create_due_maintenance()` runs every hour through `pg_cron`. A unique key on plan and date prevents a second work order for the same date, and nothing is created while the earlier one is open. After a gap, only the newest missed date gets a work order.

| Right                                    | Technician | Maintenance manager | Property manager | Facility manager, Administrator, Owner |
| ---------------------------------------- | ---------- | ------------------- | ---------------- | -------------------------------------- |
| See equipment                            | Yes        | Yes                 | Yes              | Yes                                    |
| Change equipment; see and change plans   | Yes        | Yes                 | Yes              | Yes                                    |
| See contractors                          | Yes        | Yes                 | Yes              | Yes                                    |
| See and record costs                     | Yes        | No                  | Yes              | Yes                                    |
| Change contractors, open their documents | Yes        | No                  | No               | Yes                                    |

## Tests

`supabase/tests` holds 700 checks. `security_guards` fails when a table has no access rules, or when a function becomes callable without an account and is not on the reviewed list of four.

## Lead, helpers and notifications

- `work_orders.assignee_id` stays the lead. A trigger writes every period of a lead or helper to `work_order_assignments`: who, department, who assigned, from, until and reason. A period is ended, never overwritten.
- The lead and the helpers see the work, write messages, add photos and take its steps. Only the lead or a manager can mark it as resolved.
- Somebody whose period ended keeps a short record of it (`my_earlier_work`), without later notes or photos.
- `notifications` is written by triggers in the same transaction as the change. An event gives each person at most one notification. The person who made the change gets none.
- Somebody who loses access can no longer read the work order behind an old notification.
- For each connected channel, a row in `private.notification_deliveries` holds the state, attempts and last error. Only the server role can take and finish deliveries. Both channels are off until a sender exists.
