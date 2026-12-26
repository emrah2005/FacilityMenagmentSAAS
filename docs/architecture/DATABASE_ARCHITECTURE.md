# Database architecture

**Date:** 26 December 2026. This describes the migrations in `supabase/migrations`. Planned tables are in the [schema proposal](../database/schema-proposal.md).

| Migration             | Adds                                               | On the hosted development project |
| --------------------- | -------------------------------------------------- | --------------------------------- |
| `security_baseline`   | No API access without an explicit grant            | Yes                               |
| `companies_and_roles` | Companies, profiles, roles, members, audit log     | Yes                               |
| `properties`          | Properties, buildings, spaces, property assignment | Yes                               |
| `work_orders`         | Work orders, steps, history                        | Yes                               |
| `resident_requests`   | QR codes, reports, messages                        | Yes                               |

```mermaid
erDiagram
  organizations ||--o{ organization_members : has
  roles ||--o{ organization_members : "given to"
  organizations ||--o{ properties : owns
  properties ||--o{ buildings : has
  buildings ||--o{ spaces : has
  properties ||--o{ work_orders : has
  organization_members |o--o{ work_orders : "works on"
  work_orders ||--o{ work_order_events : history
  work_orders ||--o{ work_order_comments : messages
  work_orders ||--o{ maintenance_requests : "reported by"
  properties ||--o{ qr_codes : has
  qr_codes ||--o{ maintenance_requests : receives
```

## Names in the brief

The brief lists tables that already exist under other names. They were not duplicated.

| Brief                                     | Here                               |
| ----------------------------------------- | ---------------------------------- |
| organization_users, users                 | `organization_members`, `profiles` |
| floors, units, common areas               | `spaces` with a kind               |
| tickets                                   | `work_orders`                      |
| ticket_status_history, ticket_assignments | `work_order_events`                |
| ticket_comments                           | `work_order_comments`              |
| resident request                          | `maintenance_requests`             |

## Rules

1. Every company table has `organization_id`. Links between tables include it, so a row cannot point to another company.
2. Row Level Security is on everywhere. Access follows the person's role and assigned properties.
3. Functions with raised rights live in the `private` schema, which the API cannot reach. Public functions only pass the call on.
4. Steps of a work order are rows in `private.work_order_transitions`. A change that is not listed fails.
5. History, audit log and counters are written only by the database.

## Who sees a work order

| Role permission              | Sees                                            |
| ---------------------------- | ----------------------------------------------- |
| See all work orders          | All in their properties                         |
| Work on work orders          | Only those assigned to them or added by them    |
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

## Tests

`supabase/tests` holds 229 checks. `security_guards` fails when a table has no access rules, or when a function becomes callable without an account and is not on the reviewed list of four.
