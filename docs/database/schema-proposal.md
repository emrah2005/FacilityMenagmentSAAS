# Database schema and tenant security: proposal

**Status:** Approved on 26 December 2026.

**Built so far:** organizations, profiles, permissions, roles, role_permissions, organization_members, audit_logs, properties, buildings, spaces, member_properties, work_orders, work_order_events, qr_codes, maintenance_requests and work_order_comments. [Database architecture](../architecture/DATABASE_ARCHITECTURE.md) describes the result.

**Built differently:** Public reports are written by database functions that visitors may call, not by an Edge Function with the secret key ([decision 19](../decisions/README.md)). `spaces` has no `entrance` kind yet; entrances can be added when a customer needs them. Properties use `status` (`active`, `archived`) instead of `archived_at`.

**Not built yet from Phase 2:** organization_settings, invitations, number_counters and the subscription tables. The `slug` column is added when company addresses are.

**Depends on:** the decisions in [product plan v2](../architecture/product-plan-v2.md). This schema assumes the recommended answers. The last section shows what changes otherwise.

## 1. Rules for every table

1. **Company data has a required `organization_id`**, child tables included.
2. **Links stay inside one company.** Foreign keys use `(organization_id, <id>)`. A database error, not application code, stops a link to another company's row.
3. **RLS is on, and each table is granted to the API explicitly.** Both are already checked by `supabase/tests/security_guards.test.sql`.
4. Every company table also has `id uuid`, `created_at` and `created_by`; editable ones have `updated_at`. These are not repeated below.
5. **Money** is `numeric(14,2)` plus `currency` (`MKD` or `EUR`). Totals never add different currencies.
6. **Important records are archived** (`archived_at`), not deleted. A "Delete" button deletes only records nothing refers to.
7. Issued financial records and history rows cannot be edited. Corrections are new rows.
8. Times are stored in UTC. Dates such as a contract end are plain dates.

## 2. Overview

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    ROLES ||--o{ ORGANIZATION_MEMBERS : "given to"
    ORGANIZATION_MEMBERS ||--o{ MEMBER_PROPERTIES : "limited to"
    ORGANIZATIONS ||--o{ PROPERTIES : manages
    PROPERTIES ||--o{ BUILDINGS : contains
    BUILDINGS ||--o{ SPACES : "floors, units, common areas"
    SPACES ||--o{ ASSETS : contains
    PEOPLE ||--o{ UNIT_OWNERSHIPS : owns
    PEOPLE ||--o{ UNIT_OCCUPANCIES : occupies
    SPACES ||--o{ UNIT_OWNERSHIPS : ""
    SPACES ||--o{ UNIT_OCCUPANCIES : ""
    QR_CODES ||--o{ MAINTENANCE_REQUESTS : receives
    WORK_ORDERS ||--o{ MAINTENANCE_REQUESTS : "answers one or more"
    PROPERTIES ||--o{ WORK_ORDERS : has
    WORK_ORDERS ||--o{ WORK_ORDER_ASSIGNMENTS : ""
    WORK_ORDERS ||--o{ WORK_ORDER_EVENTS : records
    WORK_ORDERS ||--o{ RESPONSIBILITY_DECISIONS : ""
    CONTRACTS ||--o{ RESPONSIBILITY_RULES : defines
    CONTRACTORS ||--o{ WORK_ORDER_ASSIGNMENTS : performs
    WORK_ORDERS ||--o{ EXPENSES : costs
    MAINTENANCE_PLANS ||--o{ WORK_ORDERS : creates
```

## 3. Tables

"Phase" refers to product plan v2.

### Platform and access (Phase 2)

| Table                   | Main columns                                                                                          | Notes                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `organizations`         | name, slug, status                                                                                    | The slug appears in the address but never grants access                                                |
| `organization_settings` | logo, colours, default_language, timezone, default_currency, public_reporting_enabled, business_hours | One row per company                                                                                    |
| `profiles`              | user_id, full_name, language                                                                          | **Shared table.** One per login; visible to colleagues only through a limited view                     |
| `organization_members`  | user_id, role_id, status, property_scope (`all`, `assigned`)                                          | Unique per company and user. Employees only                                                            |
| `member_properties`     | member_id, property_id                                                                                | Used when the scope is `assigned`                                                                      |
| `permissions`           | key, such as `work_orders.assign`                                                                     | **Shared table.** Fixed list, changed only by migration                                                |
| `roles`                 | name, template_key, is_protected                                                                      | Standard roles are **copied into each company** when it is created, so each company can configure them |
| `role_permissions`      | role_id, permission_key                                                                               | Nobody can grant a permission they do not hold                                                         |
| `invitations`           | email, role_id, token_hash, expires_at, accepted_at                                                   | One use, expires                                                                                       |
| `audit_logs`            | actor_id, action, record_type, record_id, before, after                                               | Append only                                                                                            |
| `number_counters`       | kind, next_value                                                                                      | Gives each company its own `WO-2048` numbers, with no duplicates when two people save at once          |

### Subscription and platform administration (tables in Phase 2, screens in Phase 6)

| Table                   | Main columns                        | Notes                                                                 |
| ----------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| `plans`, `plan_modules` | name, limits; module_key            | **Shared tables**                                                     |
| `subscriptions`         | plan_id, status, starts_on, ends_on | Updated by hand at first; no payment provider                         |
| `organization_modules`  | module_key, enabled                 | Exceptions to the plan, also used as feature flags                    |
| `platform_admins`       | user_id                             | **Shared table.** Never a company role. Two-factor login required     |
| `support_access_grants` | admin_id, reason, expires_at        | The only way platform staff see customer data; visible to the company |

### Properties and people (Phase 3)

| Table                        | Main columns                                                                                                                                                           | Notes                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `properties`                 | name, type (`residential`, `commercial`, `mixed`, `industrial`), address, city, latitude, longitude, status                                                            | What the Figma "Buildings" cards show                                  |
| `buildings`                  | property_id, name, address                                                                                                                                             | A single-building property creates its one building automatically      |
| `spaces`                     | building_id, parent_id, kind (`entrance`, `floor`, `unit`, `common_area`), unit_type, label, floor_area                                                                | Replaces separate floor and unit tables; the brief's hierarchy is kept |
| `people`                     | full_name or company_name, email, phone, user_id (optional)                                                                                                            | Owners, occupants and contacts                                         |
| `unit_ownerships`            | space_id, person_id, share, valid_from, valid_to                                                                                                                       | Owner pays and votes                                                   |
| `unit_occupancies`           | space_id, person_id, valid_from, valid_to                                                                                                                              | Occupancy rate is **calculated** from this                             |
| `property_contacts`          | property_id, person_id, purpose                                                                                                                                        | For example caretaker or building representative                       |
| `employees`                  | member_id (optional), full_name, job_title, phone                                                                                                                      | An employee can exist without a login                                  |
| `teams`, `team_members`      | name; employee_id                                                                                                                                                      |                                                                        |
| `asset_categories`, `assets` | name; building_id, space_id, category_id, code, manufacturer, model, serial_number, purchased_on, warranty_until, status                                               | Basic list early, because a lift can carry a QR code                   |
| `attachments`                | storage_path, file_type, size, document_type, valid_until, visibility, and **exactly one** link: property, asset, request, work order, contract, contractor or expense | One table instead of three. A check constraint enforces "exactly one"  |

### Work orders (Phase 3) and QR reporting (Phase 4)

| Table                     | Main columns                                                                                                                                                                                                                                                 | Notes                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `service_categories`      | names in three languages, is_public, default_priority                                                                                                                                                                                                        | One list shared by reports, contracts and contractors                                                                                              |
| `work_orders`             | number, title, description, property_id, building_id, space_id, asset_id, category_id, priority, status, response_due_at, resolution_due_at, paused_minutes, estimated_cost, actual_cost, currency, resolution_notes, resolved_at, closed_at, reopened_count | The record staff work with                                                                                                                         |
| `maintenance_requests`    | work_order_id, qr_code_id, description, reporter_name, reporter_email, reporter_phone, person_id, tracking_token_hash                                                                                                                                        | What the resident sent. **Contact details live here, so contractors do not receive them.** Several reports of one broken lift share one work order |
| `work_order_assignments`  | employee_id **or** contractor_id, status, assigned_at, accepted_at, completed_at                                                                                                                                                                             | Allows several workers and keeps history                                                                                                           |
| `work_order_events`       | type, from_status, to_status, actor_id, details                                                                                                                                                                                                              | Append only. Includes the status history                                                                                                           |
| `work_order_comments`     | body, visibility (`internal`, `contractor`, `public`)                                                                                                                                                                                                        |                                                                                                                                                    |
| `time_entries`            | work_order_id, employee_id, started_at, minutes, note                                                                                                                                                                                                        | Work log                                                                                                                                           |
| `sla_policies`            | priority, category_id, contract_id, response_minutes, resolution_minutes, pause_while_waiting                                                                                                                                                                | Most specific policy wins                                                                                                                          |
| `qr_codes`                | token, property_id, building_id, space_id, asset_id, label, is_active                                                                                                                                                                                        | Random token; can be pointed at another place without reprinting                                                                                   |
| `private.intake_attempts` | code, hashed address, time                                                                                                                                                                                                                                   | Rate limiting. Not reachable through the API; deleted after a short period                                                                         |

### Contractors, contracts and responsibility (Phase 4)

| Table                                          | Main columns                                                                                                                                         | Notes                                                                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `contractors`                                  | name, tax_number, email, phone, status                                                                                                               | Each company has its own record                                                                                     |
| `contractor_contacts`, `contractor_categories` | person details; category_id                                                                                                                          |                                                                                                                     |
| `contractor_users`                             | contractor_id, user_id                                                                                                                               | Portal login. **Not** an organisation member                                                                        |
| `contractor_ratings`                           | work_order_id, score, comment                                                                                                                        | Response time is calculated from assignments                                                                        |
| `contracts`                                    | kind (`management`, `service`), number, client_person_id or contractor_id, starts_on, ends_on, renewal_notice_days, status, approval_limit, currency | The Figma mixes both kinds: "Full FM" is a management contract, "Lift service" a service contract                   |
| `contract_properties`                          | contract_id, property_id                                                                                                                             |                                                                                                                     |
| `contract_services`                            | contract_id, category_id, coverage (`included`, `excluded`), cost_limit                                                                              |                                                                                                                     |
| `responsibility_rules`                         | contract_id, category_id, asset_category_id, cause, cost_from, cost_to, performed_by, paid_by, approval_over, evidence_required                      | Parties: management company, owner, tenant, contractor, insurer                                                     |
| `responsibility_decisions`                     | work_order_id, rule_id, rule_snapshot, performed_by, paid_by, reason, status, decided_by                                                             | The system **suggests**; a person confirms. The copy of the rule means later contract changes never rewrite history |
| `approval_requests`                            | work_order_id, decision_id or expense_id, amount, currency, status, requested_by, decided_by, note                                                   | The Figma "Approval queue"                                                                                          |

### Residential charges, funds and assemblies (Phase 4b)

Unchanged from section 3.4 of the [approved architecture](../architecture/architecture-proposal.md): building_funds, cost_shares, charge_runs, charges, payments, payment_allocations, fund_entries, payment_reminders, maintenance_budgets, assemblies, assembly_attendance, assembly_votes, assembly_decisions. Funds belong to a **building**, not a property, because the law requires records per building.

### Maintenance, money and notifications (Phase 5)

| Table                                                         | Main columns                                                                | Notes                                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `maintenance_plans`                                           | asset_id or building_id, repeat rule, next_due_on, checklist_id, lead_days  |                                                                          |
| `maintenance_runs`                                            | plan_id, due_on, work_order_id                                              | Unique per plan and date, so a job cannot be created twice               |
| `checklists`, `checklist_items`, `work_order_checklist_items` | item text, required; result, note                                           | Copied to the work order, so later edits do not change old results       |
| `expense_categories`, `expenses`                              | property_id, work_order_id, category_id, amount, currency, spent_on, status |                                                                          |
| `contractor_invoices`                                         | contractor_id, number, issued_on, due_on, amount, currency, status          | Invoices **received**. Issuing tax invoices is out of scope              |
| `budgets`                                                     | property_id, category_id, month, amount, currency                           |                                                                          |
| `exchange_rates`                                              | from_currency, to_currency, rate, rate_date, source                         | **Shared table.** A converted report shows the rate and date             |
| `employee_shifts`                                             | employee_id, starts_at, ends_at                                             | Simple schedule                                                          |
| `notifications`, `notification_preferences`                   | user_id, type, record, read_at; channel settings                            | Tables already in Phase 4 for basic use                                  |
| `outbox`                                                      | event, payload, channel, status, attempts                                   | Written in the same transaction as the change. New channels plug in here |

### Differences from the table list in your brief

| Brief                                                            | Here                                            | Why                                             |
| ---------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| floors, units                                                    | `spaces`                                        | Same hierarchy; also covers entrances and roofs |
| tenants                                                          | `people`, `unit_occupancies`, `unit_ownerships` | Owner and occupant are often different people   |
| work_order_attachments, contractor_documents, contract documents | `attachments`                                   | One upload path to secure and test              |
| work_order_status_history                                        | `work_order_events`                             | Also records assignment and cost changes        |
| maintenance_schedules                                            | `maintenance_plans`, `maintenance_runs`         | Plan and occurrence are different things        |
| contractor_services                                              | `contractor_categories`                         | Same meaning                                    |
| invoices                                                         | `contractor_invoices`                           | Makes clear these are received, not issued      |

## 4. Work order status

| From                   | Can move to                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------- |
| New                    | Under Review, Rejected, Cancelled                                                  |
| Under Review           | Approved, Waiting for Approval, Rejected, Cancelled; Assigned only as an emergency |
| Waiting for Approval   | Approved, In Progress, Rejected, Cancelled                                         |
| Approved               | Assigned, Cancelled                                                                |
| Assigned               | In Progress, Waiting for Contractor, Cancelled                                     |
| In Progress            | Waiting for Contractor, Waiting for Approval, Resolved, Cancelled                  |
| Waiting for Contractor | In Progress, Assigned, Resolved, Cancelled                                         |
| Resolved               | Closed, or reopened                                                                |
| Closed, Rejected       | Reopened, with a reason                                                            |

- **Emergency:** people stuck in a lift cannot wait for a cost approval. A manager with `work_orders.expedite` may assign at once; the approval stays open and visible.
- **Reopened** is an action, not a resting status. The work order returns to Under Review, and the event and counter are kept.
- Status changes only through one database function, `change_work_order_status`. The API has no right to update the `status` column directly.

## 5. Tenant security model

### Who is who

| Kind of user                   | Stored in              | Can see                                           |
| ------------------------------ | ---------------------- | ------------------------------------------------- |
| Employee of a company          | `organization_members` | By permission, then by all or assigned properties |
| Technician                     | `organization_members` | Work orders assigned to them                      |
| Contractor                     | `contractor_users`     | Work orders assigned to that contractor           |
| Owner or occupant with a login | `people.user_id`       | Own unit and own requests                         |
| Person scanning a QR code      | no account             | The public form, then their own tracking link     |
| Platform staff                 | `platform_admins`      | Company accounts; customer data only with a grant |

### How a row is checked

Three small functions do all membership checks: `private.is_member(org)`, `private.has_permission(org, permission)` and `private.can_access_property(org, property)`. They read the database each time, so removing a person works on the next request.

```sql
-- Illustration only
create policy "staff read work orders" on public.work_orders
for select to authenticated using (
  (select private.has_permission(organization_id, 'work_orders.read'))
  and (select private.can_access_property(organization_id, property_id))
);
```

The current baseline closes the `private` schema to signed-in users. Phase 2 must let them **run these three functions** without exposing the schema through the API. Speed must be measured with realistic data before building on this pattern.

### What this means for `organization_id` from the browser

The browser may say which company it wants to work in. The database accepts the row only if the signed-in user has the right permission there. Nobody receives the right to **update** `organization_id`, so a person who works for two companies still cannot move a record between them.

### Other doors

| Door                    | Protection                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Files                   | Private bucket, paths start with the company ID, policy checks the matching `attachments` row, short-lived links |
| Live updates (Realtime) | Private channels per company; messages say "something changed" and contain no content                            |
| Views and reports       | Always `security_invoker`, so RLS still applies                                                                  |
| CSV and PDF export      | Run as the signed-in user; text beginning with `=`, `+`, `-` or `@` is made safe for Excel                       |
| Public QR form          | Only the intake Edge Function can write. Checks token, limits, input and files. Replies never reveal names       |
| Tracking link           | Long random secret; only its hash is stored; shows public updates for one request                                |
| Secret key              | Only in Edge Functions, never in Vercel or the browser                                                           |

### Your seven required proofs

| #   | Must be proven                               | Enforced by                                                                         | Test                                                                   |
| --- | -------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | Company A cannot access Company B            | RLS on every table, same-company foreign keys, no update right on `organization_id` | Read, create, change, delete and link, for every table and for files   |
| 2   | QR report without an account                 | Intake function and `public_reporting_enabled`                                      | Succeeds when on, refused when off; direct table writes always refused |
| 3   | A tenant cannot see another tenant's request | Policy through `people.user_id`; hashed tracking secret                             | Two tenants in one building; wrong and guessed links                   |
| 4   | A technician cannot reach administration     | `has_permission` on members, roles and settings                                     | Every administration table and function refused                        |
| 5   | A contractor sees only assigned jobs         | Policy through `contractor_users` and `work_order_assignments`                      | Two contractors in one company; one contractor in two companies        |
| 6   | Responsibility needs permission and approval | `decide_responsibility` function; table not writable directly                       | No permission, over the limit, own request, all refused                |
| 7   | No closing without resolution details        | Check constraint: Closed requires `resolution_notes` and `resolved_at`              | Attempt through the function and directly                              |

## 6. Indexes

- Every table: `organization_id` first in its main indexes.
- `work_orders`: by status and creation date, by property, by deadline for open ones only, and unique `(organization_id, number)`.
- `work_order_assignments`: by employee and by contractor, because policies use them.
- `work_order_events` and `audit_logs`: by record and date.
- Text search on work order title and number starts simple. Add a dedicated index only if it becomes slow.
- Lists load page by page using the last row seen, which stays fast with many records.

## 7. If you choose differently

| Decision                                      | Change to this schema                                                                                 |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| No property level                             | Remove `properties`; `property_id` becomes `building_id` everywhere. Hard to add back later           |
| Requests and work orders fully separate       | A request can exist without a work order and gets its own number and status                           |
| Contractors and tenants as members with roles | Remove `contractor_users`; every "member can read" policy must then exclude them. **Not recommended** |
| Drop residential charges                      | Phase 4b tables disappear; nothing else changes                                                       |
| Secret key in Next.js server routes           | No table change, but one web bug could then cross company boundaries. **Not recommended**             |
