# Facility Management SaaS: Architecture Proposal

**Status:** Approved on 24 December 2026. Open questions are listed in [decisions](../decisions/README.md).
**Date:** 24 December 2026
**Scope:** The eight items requested as the first task. No application code, no migrations.

---

## Summary

Your main choices are sound: one codebase, one shared database, isolation enforced by PostgreSQL Row Level Security (RLS), and Supabase plus Next.js. I recommend keeping them.

These are the changes I recommend:

| #   | Your brief                                  | Recommendation                                                             | Why                                                                                            |
| --- | ------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | Flutter mobile app                          | Postpone the choice to Phase 12, and lean towards Expo (React Native)      | The QR flow needs no app. Flutter adds a second language that shares no code with the web app. |
| 2   | First pilot in Phase 13                     | Start a small pilot after Phase 6                                          | You learn whether companies want this months earlier.                                          |
| 3   | Testing and security in Phase 11            | Test isolation from Phase 2; Phase 11 becomes final hardening              | A data leak found in Phase 11 would mean redesigning everything built on top.                  |
| 4   | "Tenant" as the main person record          | Model **owner** and **occupant** separately                                | In residential buildings the owner pays and votes, and the occupant may be someone else.       |
| 5   | Ten fixed roles                             | Fixed list of permissions, standard roles as templates, custom roles later | Flexible without giving each customer its own security logic.                                  |
| 6   | Ownership split by technical layer          | Each founder owns one platform area **and** some product modules           | Otherwise every feature waits on all three of you.                                             |
| 7   | `main` plus a possible `development` branch | `main` only, with short feature branches                                   | Fewer merges for three people.                                                                 |

**Decided on 24 December 2026:** the first customers are managers of **residential** buildings. Owner charges, building funds and owners' assemblies are added as Phase 6b. See [Decision 1](#decision-1-first-customers-decided).

**Before anything is pushed:** the GitHub repository is currently **public**.

---

## 1. Recommended technology stack

| Area                   | Choice                                       | Verdict on your proposal                                         |
| ---------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| Web app                | Next.js, React, TypeScript                   | Keep                                                             |
| Styling and components | Tailwind CSS, shadcn/ui                      | Keep                                                             |
| Database               | PostgreSQL on Supabase                       | Keep                                                             |
| Authentication         | Supabase Auth                                | Keep                                                             |
| File storage           | Supabase Storage, private buckets            | Keep                                                             |
| Background functions   | Supabase Edge Functions                      | Keep, for limited jobs only (see 2.2)                            |
| Scheduled jobs         | Supabase Cron (inside Postgres)              | Add. Needed for recurring maintenance, reminders and escalations |
| Web hosting            | Vercel Pro                                   | Keep, but the free plan is not allowed for this (see 8.1)        |
| Source control and CI  | GitHub, GitHub Actions                       | Keep                                                             |
| Input validation       | Zod                                          | Add. The same rules check forms and server input                 |
| Translations           | `next-intl` or similar                       | Add from day one                                                 |
| Email                  | Resend                                       | Add. Supabase's built-in email is limited to 2 messages per hour |
| Error monitoring       | Sentry                                       | Keep                                                             |
| Uptime monitoring      | UptimeRobot free plan                        | Add                                                              |
| Tests                  | Vitest, Playwright, pgTAP for database rules | Add                                                              |
| Mobile                 | Decide in Phase 12                           | **Change**                                                       |

### Why postpone Flutter

- Tenants scan a QR code and use a web page. Technicians can use a responsive web app that installs to the home screen.
- Flutter uses Dart, so types, validation rules and translations would have to be written twice.
- Expo uses TypeScript and React, which you will already know well by then.
- **When Flutter would still be right:** one of you already has strong Flutter experience, or pilots show a need for heavy offline work.

### What to leave out for now

Microservices, Kubernetes, GraphQL, Redis, a separate API server, a paid feature-flag service, a separate search engine and per-customer databases. None of them solves a problem you have yet.

---

## 2. System architecture

### 2.1 Overview

```mermaid
flowchart TB
    subgraph Users
        STAFF[Company staff]
        TECH[Technicians and contractors]
        OCC[Owners and occupants]
        ANON[Anyone scanning a QR code]
    end

    subgraph Vercel
        WEB[Next.js web app<br/>dashboard, portal, QR page]
    end

    subgraph Supabase["Supabase, Frankfurt region"]
        AUTH[Auth]
        DB[(PostgreSQL + RLS)]
        ST[Private file storage]
        RT[Realtime]
        EF[Edge Functions<br/>QR intake, email sender]
        CRON[Scheduled jobs]
    end

    MAIL[Resend email]
    MON[Sentry and uptime checks]

    STAFF --> WEB
    TECH --> WEB
    OCC --> WEB
    ANON --> WEB
    WEB -- signed-in user's own token --> DB
    WEB --> AUTH
    WEB -- signed links --> ST
    WEB -- QR submission --> EF
    RT --> WEB
    EF --> DB
    EF --> ST
    CRON --> DB
    CRON --> EF
    EF --> MAIL
    WEB --> MON
    EF --> MON
```

This is one application with one database (a "modular monolith"). Modules are separated by folders and clear boundaries, not by separate services.

### 2.2 Where business logic lives

This decision matters most if you later add a mobile app. If rules live only inside Next.js, the mobile app would have to repeat them.

| Kind of logic                                          | Where                | Example                                                                           |
| ------------------------------------------------------ | -------------------- | --------------------------------------------------------------------------------- |
| Who may see or change a row                            | RLS policies         | A technician sees only assigned tickets                                           |
| Changes that touch several tables or must follow rules | PostgreSQL functions | Changing a ticket's status, recording history and queuing a notification together |
| Work needing secrets or no signed-in user              | Edge Functions       | QR submissions, sending email                                                     |
| Screens, forms, PDF export                             | Next.js              | Dashboard, monthly report                                                         |

Two rules follow:

1. **The web app always acts as the signed-in user.** The Supabase secret key, which bypasses RLS, exists only in Edge Functions and never in Vercel. A bug in the web app then still cannot cross company boundaries.
2. **Edge Functions stay small.** They have limits of 256 MB memory and 2 seconds of CPU time, so large PDFs belong elsewhere.

### 2.3 QR ticket flow

```mermaid
sequenceDiagram
    participant P as Person
    participant W as QR web page
    participant F as Intake function
    participant D as Database
    participant S as Storage

    P->>W: Scans the code
    W->>F: Look up token
    F-->>W: Company logo, location label, categories
    P->>W: Describes problem, adds photos
    W->>F: Submit
    F->>F: Check rate limit and input
    F->>D: Create ticket and event
    F-->>W: Limited upload links, private tracking link
    W->>S: Upload photos
    F->>D: Attach checked photos
    D-->>F: Notification queued
```

Design rules:

- **Permanent address.** Codes are printed on walls, so the domain and URL format must be final before the first print. Suggested format: `https://<domain>/q/<random-token>`.
- **Codes can be reassigned.** The token points to a record, and the record points to a building, unit, common area or asset. A replaced elevator keeps its sticker.
- **A QR code is not a password.** Anyone can photograph it. It allows reporting a problem and nothing else. It never shows names, contact details or other tickets.
- **Tracking uses a different secret link**, created per ticket and given only to the reporter.
- **Abuse protection:** limits per code and per address, file type and size limits, and a bot check if needed.
- **Photos:** location metadata is removed, and files stay unattached until checked.

### 2.4 Tickets, work orders and maintenance

Your brief lists tickets, tasks, work orders and maintenance separately. Without clear definitions these become four overlapping systems.

| Term                 | Meaning                                                |
| -------------------- | ------------------------------------------------------ |
| **Ticket**           | Someone reported a problem                             |
| **Work order**       | A piece of work assigned to a technician or contractor |
| **Maintenance plan** | A schedule that creates work orders automatically      |

A ticket can have zero, one or several work orders. There is no separate "task" module.

All nine of your ticket statuses stay. Each belongs to a group so that reports remain simple:

| Group    | Statuses                                     |
| -------- | -------------------------------------------- |
| Open     | New, Pending Review                          |
| Active   | Assigned, In Progress                        |
| Waiting  | Waiting for Contractor, Waiting for Approval |
| Finished | Resolved, Closed, Rejected                   |

Allowed transitions are enforced in the database. Every change is kept in the ticket history. SLA time can pause in the "Waiting" group if the contract says so.

### 2.5 Responsibility rules

The system **suggests** and a person **decides**. It answers three separate questions for each issue:

1. Who does the work?
2. Who pays?
3. Who must approve, and above what amount?

A rule belongs to a contract and can match on building, category, asset type, cause and cost. The most specific rule wins. If none matches, or two conflict, the ticket goes to manual review. The final decision stores a copy of the rule used, so later contract changes never rewrite history.

### 2.6 Customisation without copies of the code

| Need                                             | Mechanism                                                  |
| ------------------------------------------------ | ---------------------------------------------------------- |
| Logo, colours, sender name                       | Branding settings per organisation                         |
| Different categories, SLA times, approval limits | Configuration per organisation                             |
| Paid modules                                     | Plan entitlements                                          |
| New feature for Company A only                   | Feature flag: off by default, switched on per organisation |
| Truly special enterprise work                    | A normal module behind a flag, in the same codebase        |

Never write `if company == "A"` in code. Flags are two small tables. Remove each temporary flag once its rollout is complete. Paid modules are checked in the database as well as in the interface.

### 2.7 Environments

You need **two hosted Supabase projects**, staging and production, plus a local copy per developer.

| Environment                   | Web               | Database           | Data                |
| ----------------------------- | ----------------- | ------------------ | ------------------- |
| Local, one per developer      | Own computer      | Supabase in Docker | Generated test data |
| Preview, one per pull request | Vercel preview    | Staging project    | Test data           |
| Staging                       | Vercel staging    | Staging project    | Test data           |
| Production                    | Vercel production | Production project | Real data           |

- Never copy production personal data to staging.
- Choose the **Frankfurt** region at creation. It cannot be changed later without migrating to a new project.

### 2.8 Releases and rollback

1. A pull request runs type checks, linting, unit tests, database isolation tests and a build.
2. Merging to `main` deploys to staging automatically.
3. A version tag such as `v0.4.0` deploys to production: database changes first, then the web app.
4. New features arrive switched off and are enabled per company.

**To confirm in Phase 1:** by default, hosting platforms usually deploy on every merge. We must test the exact Vercel setup that makes production wait for the tag and for the database changes. Vercel Pro includes one custom environment, which can serve as staging.

**If something breaks:** first switch off the flag. If that is not enough, use Vercel's Instant Rollback for the web app.

**Databases do not roll back cleanly**, so changes are made in steps: add the new column, move the data, switch the code, and remove the old column in a later release. The previous app version then always works with the current database. Mistakes are fixed with a new migration.

---

## 3. Database architecture

### 3.1 Words used in the database

"Tenant" can mean a SaaS customer or a person renting a flat. To avoid serious mistakes:

| Term             | Meaning                                   |
| ---------------- | ----------------------------------------- |
| **Organization** | A company using your platform             |
| **Person**       | A contact record, with or without a login |
| **Owner**        | A person or company owning a unit         |
| **Occupant**     | Someone living or working in a unit       |

The interface can still say "tenant" where customers expect it.

### 3.2 Core model

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ MEMBERSHIPS : has
    USERS ||--o{ MEMBERSHIPS : joins
    ROLES ||--o{ MEMBERSHIPS : "assigned to"
    MEMBERSHIPS ||--o{ BUILDING_ACCESS : "limited to"
    ORGANIZATIONS ||--o{ BUILDINGS : manages
    BUILDINGS ||--o{ BUILDING_ACCESS : ""
    BUILDINGS ||--o{ LOCATIONS : contains
    BUILDINGS ||--o{ ASSETS : contains
    LOCATIONS ||--o{ UNIT_OWNERSHIPS : "owned through"
    LOCATIONS ||--o{ UNIT_OCCUPANCIES : "occupied through"
    PEOPLE ||--o{ UNIT_OWNERSHIPS : ""
    PEOPLE ||--o{ UNIT_OCCUPANCIES : ""
    BUILDINGS ||--o{ QR_CODES : has
    QR_CODES ||--o{ TICKETS : creates
    BUILDINGS ||--o{ TICKETS : has
    TICKETS ||--o{ TICKET_EVENTS : records
    TICKETS ||--o{ WORK_ORDERS : "leads to"
    CONTRACTORS ||--o{ WORK_ORDERS : performs
    CONTRACTS ||--o{ RESPONSIBILITY_RULES : defines
    WORK_ORDERS ||--o{ EXPENSES : costs
```

### 3.3 Tables by module

| Module    | Main tables                                                                                                                                          | Phase             |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Platform  | organizations, organization_settings, plans, plan_entitlements, feature_flags, organization_flags, platform_admins, support_access_grants, audit_log | 2–3               |
| Access    | profiles, memberships, roles, role_permissions, building_access, invitations                                                                         | 2–3               |
| Property  | buildings, locations, assets, documents                                                                                                              | 5                 |
| People    | people, unit_ownerships, unit_occupancies                                                                                                            | 5                 |
| Tickets   | qr_codes, ticket_categories, tickets, ticket_events, ticket_messages, attachments                                                                    | 6                 |
| Work      | work_orders, work_order_assignments, time_entries, maintenance_plans                                                                                 | 7                 |
| Teams     | employees, departments, contractors, contractor_users                                                                                                | 8                 |
| Contracts | contracts, responsibility_rules, responsibility_decisions, approvals                                                                                 | 9                 |
| Money     | expenses, contractor_invoices, cost_allocations                                                                                                      | 9                 |
| Messaging | notifications, notification_preferences, outbox                                                                                                      | 6, extended in 10 |

### 3.4 Residential finance and assemblies

Tables added in Phase 6b: building_funds, cost_shares, charge_runs, charges, payments, payment_allocations, fund_entries, payment_reminders, maintenance_budgets, assemblies, assembly_attendance, assembly_votes, assembly_decisions.

| Legal rule (article)                                                                                                                        | Design consequence                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Regular maintenance and reserve funds are both required, with separate records per building and per owner (42, 43, 45)                      | Two funds per building. Every entry names the fund, the building and, for owner payments, the owner             |
| Fund money is kept apart from the manager's own property (45)                                                                               | The management fee is never mixed into a fund balance                                                           |
| Small repairs to common parts are shared by size of each owner's part (20)                                                                  | Each unit stores its share, with start and end dates                                                            |
| Owners get a statement each month for the previous month, listing each cost, the reserve contribution, the fee and the reserve balance (33) | A monthly charge run creates one statement per owner. Once issued it is locked, and corrections are new entries |
| The reserve fund pays only for planned maintenance and improvements, or urgent work (47)                                                    | Each reserve expense must link to the maintenance plan or give an urgent-work reason                            |
| Unpaid reserve share: written request, then after 30 days court action and notice to the housing inspector (47)                             | Overdue status, reminder letter and a 30-day deadline. The system prepares documents; a person decides          |
| Assembly invitation 15 days before, delivered to mailboxes and the notice board (37)                                                        | Printable invitations with a deadline check, not email alone                                                    |
| Minutes record attendance, signatures, proposals and votes (39)                                                                             | Attendance and vote records produce printable minutes                                                           |
| Owners may decide by signed statement within 15 days (36)                                                                                   | A second decision type beside meetings                                                                          |
| At the end of a contract the manager hands over records and a final report (30)                                                             | A complete export per building                                                                                  |

**Limits of this module**

- The platform **records** money. It never holds or transfers it. Owners pay into the building's bank account.
- Payments are entered by hand or imported from a bank file, then matched by reference number.
- It does not replace accounting software.
- Balances are calculated from entries and are never typed in.

**Still to obtain:** the ministry's rulebook that sets minimum reserve fund amounts (Article 44). I have not read it. Rates must be configurable, not fixed in code.

### 3.5 Design rules

- Every customer-owned table has a required `organization_id`, including child tables.
- **Linked rows must belong to the same organisation.** A foreign key uses both columns, `(organization_id, building_id)`. Without this, a ticket from Company A could point to a building of Company B even with correct RLS on each table.
- Primary keys are UUIDs. People see a short number per organisation, such as `T-1042`.
- Floors, entrances, units and common areas share one `locations` table with a type and a parent.
- Ownership and occupancy have start and end dates, which gives you tenant history without extra work.
- Money is stored as an exact decimal with a currency code. The default is MKD.
- Financial entries are corrected with a new entry, never edited or deleted.
- Times are stored in UTC and shown in the organisation's time zone.
- Important records are archived, not deleted. Personal data also needs a separate erase or anonymise process.
- Use normal columns. Use JSON only for truly variable settings.

---

## 4. Multi-tenant security strategy

### 4.1 Four layers

| Layer                                    | Protects against                           |
| ---------------------------------------- | ------------------------------------------ |
| 1. Interface hides what a user cannot do | Confusion only. **This is not security.**  |
| 2. Server checks input and permission    | Bad requests                               |
| 3. **RLS checks every row**              | Modified API requests and application bugs |
| 4. Same-organisation foreign keys        | Rows linked across companies               |

If someone changes an ID in an API request, layer 3 returns nothing, because the database itself checks membership.

### 4.2 How access is decided

For each row, the database asks:

1. Is this user an **active member** of the row's organisation?
2. Does their role include the **required permission**, such as `tickets.assign`?
3. Is the row inside their **scope**: all buildings, assigned buildings, or assigned work only?

Membership is looked up in the database, not stored in the login token. Removing an employee therefore takes effect on the next database request.

A user can belong to several organisations. The active one appears in the URL, such as `/app/<company>/tickets`. The URL only selects a view and never grants access.

### 4.3 Roles

Permissions are fixed in code. Standard roles are ready-made sets of permissions. Custom roles per organisation can come later without a redesign.

| Role                                   | Type         | Sees                                                         |
| -------------------------------------- | ------------ | ------------------------------------------------------------ |
| Platform Super Admin                   | Platform     | Company accounts; customer data only through a support grant |
| Organization Owner, Organization Admin | Member       | Whole organisation                                           |
| Facility Manager, Maintenance Manager  | Member       | All buildings or assigned buildings                          |
| Property Manager                       | Member       | Assigned buildings                                           |
| Technician                             | Member       | Assigned work                                                |
| Contractor                             | **External** | Only work orders sent to them                                |
| Building Owner                         | **External** | Reports for their own property                               |
| Tenant or occupant                     | **External** | Their own unit and their own tickets                         |

External users are **not** organisation members. If contractors were members, one careless "members can read" policy would expose everything to them.

### 4.4 Super administrators

- Kept in a separate table, never as an organisation role.
- Two-factor authentication is required.
- No permanent access to customer data. Support access needs a reason, expires automatically and is written to the audit log, which the customer can see.

### 4.5 Specific risks and protections

| Risk                                     | Protection                                                                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| New table created without RLS            | An automatic test fails if any exposed table lacks RLS or `organization_id`                                                             |
| New tables exposed to the API by default | Turn off automatic exposure and grant access explicitly per table                                                                       |
| Views that bypass RLS                    | Create them with `security_invoker`                                                                                                     |
| Helper functions with raised rights      | Keep them in a private schema with a fixed `search_path`                                                                                |
| Files of another company                 | Private buckets, paths starting with the organisation ID, storage policies, short-lived links                                           |
| Realtime leaks                           | Private channels only, public access disabled, policies on channel messages                                                             |
| Revoked user still connected to Realtime | Channel permissions are cached until the token renews. Use short token lifetimes and send only "something changed" signals, not content |
| Anonymous users writing to tables        | No anonymous write policy at all; QR goes only through the intake function                                                              |
| Leaked secret key                        | Stored only in Edge Function secrets, rotated, with secret scanning in CI                                                               |
| Slow policies                            | Index every column used in a policy and follow Supabase's caching pattern                                                               |

Use Supabase's new **publishable and secret keys** from the start. The older `anon` and `service_role` keys are being deprecated in early 2027.

### 4.6 Isolation tests

These run on every pull request, against a real local database with two organisations and one user per role.

- Company A cannot read, create, change or delete anything of Company B, for every table.
- A row cannot be moved to another organisation by changing `organization_id`.
- A row cannot be linked to another organisation's building.
- A removed member loses access immediately.
- A technician cannot see unassigned work, and a contractor cannot see another contractor's work.
- Files and Realtime channels follow the same rules.
- An anonymous visitor cannot read or write any table directly.

**No table is merged without its isolation tests.**

### 4.7 Backups

- Supabase Pro keeps daily backups for 7 days. The free plan has none.
- **Database backups do not include uploaded files.** Copy files to a second provider every night.
- Also keep a weekly encrypted database export outside Supabase, because deleting a project deletes its backups.
- Practise a full restore before the first pilot, then every three months.

### 4.8 Legal points to check with a lawyer

These are findings from public sources, not legal advice.

- **Personal data:** the law is closely aligned with GDPR. Your customers are normally the controllers and you are the processor, so you need a data processing agreement.
- **Hosting outside the country:** sources say that transfers to the EU require notifying the Personal Data Protection Agency. They disagree on details, including a 15-day period. Confirm before the pilot.
- **E-invoicing (e-Faktura):** recent sources give 1 April 2027 for VAT-registered businesses, and older ones gave October 2026. I found no official confirmation. This affects invoices you issue and possibly future finance features.

---

## 5. GitHub repository structure

```text
facility-management/
├── apps/
│   └── web/
│       └── src/
│           ├── app/              Routes only, thin files
│           ├── features/         One folder per module
│           │   ├── tickets/
│           │   ├── properties/
│           │   └── ...
│           ├── components/       Shared interface components
│           └── lib/              Supabase client, translations, helpers
├── packages/
│   ├── contracts/                Validation rules, permissions, generated DB types
│   └── config/                   Shared TypeScript and lint settings
├── supabase/
│   ├── migrations/
│   ├── functions/
│   ├── tests/                    Isolation tests
│   └── seed.sql
├── e2e/                          Browser tests
├── docs/
│   ├── architecture/
│   ├── decisions/                One short file per decision
│   ├── database/
│   ├── workflows/
│   └── runbooks/                 Deploy, restore, incident steps
├── .github/
│   ├── workflows/
│   ├── CODEOWNERS
│   └── pull_request_template.md
├── .env.example
└── README.md
```

**Changes from your proposal**

- `shared-types` and `api-contracts` become one package, `contracts`. They would always change together.
- `apps/mobile` is added only when mobile work starts.
- `features/` folders let three people work with few conflicts.
- `docs/decisions/` records why you chose something.
- Use pnpm workspaces. Add Turborepo only if builds become slow.

### Working rules

| Topic                    | Rule                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Branches                 | `main` is always deployable. Short branches such as `feat/ticket-assign`, merged within about three days                   |
| Pull requests            | Small, one approval, all checks green, squash merge                                                                        |
| Database and RLS changes | Developer 1 must be involved; another founder approves if Developer 1 is the author                                        |
| Commits                  | Conventional Commits, such as `feat(tickets): add assignment`                                                              |
| Migrations               | One per pull request, never edited after merging. Rebase and regenerate types before merging                               |
| Unfinished work          | Merge it behind a flag instead of keeping a long branch                                                                    |
| Secrets                  | `.env.example` holds names only. Real values live in GitHub, Vercel and Supabase settings and in a shared password manager |

### GitHub plan

Private repositories on the free organisation plan do not include branch protection, required reviews or CODEOWNERS. **GitHub Team at $4 per person per month** does.

On Team, a manual approval step before production deployment is still unavailable for private repositories. Production releases are therefore started by a version tag that only founders can create.

---

## 6. Three-founder responsibility matrix

A pure database, frontend and infrastructure split means every feature waits for three people. Instead, each founder leads a **platform area** and delivers some **product modules** from database to screen.

|                     | Developer 1                                                       | Developer 2                                                  | Developer 3                                    |
| ------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------- |
| **Platform area**   | Database, RLS, authentication                                     | Design system, user experience, accessibility                | CI/CD, environments, monitoring, backups       |
| **Product modules** | Organisations, owner charges and funds, contracts, responsibility | Properties, people, assemblies, dashboard, employees, portal | QR intake, tickets, work orders, notifications |
| **Backup for**      | Developer 3's area                                                | Developer 1's area                                           | Developer 2's area                             |
| **Business duty**   | Data protection and legal contact                                 | Customer interviews and demos                                | Costs, accounts, support process               |

**R** = does the work, **A** = makes the final decision, **C** = consulted, **I** = informed.

| Work                              | Dev 1 | Dev 2 | Dev 3 |
| --------------------------------- | ----- | ----- | ----- |
| Database design and RLS           | A/R   | C     | C     |
| Isolation tests                   | A/R   | R     | R     |
| Authentication and roles          | A/R   | R     | C     |
| Design system                     | I     | A/R   | C     |
| Properties and people             | C     | A/R   | I     |
| QR intake and tickets             | C     | R     | A/R   |
| Owner charges and funds           | A/R   | R     | C     |
| Owners' assemblies                | C     | A/R   | I     |
| Work orders and maintenance       | C     | C     | A/R   |
| Employees, contractors and portal | R     | A/R   | C     |
| Contracts and finance             | A/R   | C     | C     |
| Notifications                     | C     | I     | A/R   |
| CI/CD and environments            | C     | I     | A/R   |
| Backups and restore practice      | R     | I     | A/R   |
| Pilot customers                   | R     | A/R   | R     |

**Avoid depending on one person.** At least two founders must be able to deploy, restore a backup and access every account. Also agree in writing on ownership shares, intellectual property and what happens if someone leaves.

---

## 7. Development roadmap

### Assumptions

- Each founder works about **15 hours per week**, 45 hours in total. Recalculate if this is wrong; exam periods are not included.
- Times are planning estimates, not commitments. Allow about 30% extra.
- Phase 4 runs alongside Phases 2 and 3.

| Milestone                                             | Planned       | With 30% extra       |
| ----------------------------------------------------- | ------------- | -------------------- |
| Ready for a small QR pilot (Phases 1–6)               | 16 weeks      | about 21 weeks       |
| Owner charges and assemblies ready (through Phase 6b) | 21 weeks      | about 27 weeks       |
| Full web product (Phases 1–11, including 6b)          | 37 weeks      | about 48 weeks       |
| Mobile app (Phase 12)                                 | +6 to 8 weeks | about +8 to 10 weeks |

### Recommended order

```mermaid
flowchart LR
    P1[1 Setup] --> P2[2 Database]
    P2 --> P3[3 Auth]
    P1 --> P4[4 Design]
    P3 --> P5[5 Property]
    P4 --> P5
    P5 --> P6[6 QR tickets]
    P6 --> P13[13 Pilot starts]
    P6 --> P6B[6b Owner charges and assemblies]
    P13 -. real feedback .-> P6B
    P6B --> P7[7 Work orders]
    P7 --> P8[8 Teams]
    P8 --> P9[9 Contracts]
    P9 --> P10[10 Reporting]
    P10 --> P11[11 Hardening]
    P11 --> P12[12 Mobile]
```

### Phases

**Phase 1: Architecture and project setup (2 weeks)**

- **Tasks:** approve this document, set up the repository, CI, staging, coding rules and local environment; interview five local residential management companies; collect sample statements, contracts and minutes
- **Lead:** Developer 3; Developer 2 leads interviews
- **Depends on:** your decisions below
- **Deliverables:** an empty app deployed to staging, a working pull request process, interview notes
- **Testing:** CI blocks a deliberately broken pull request
- **Exit condition:** each founder can run the project locally

**Phase 2: Database and multi-tenant security (3 weeks)**

- **Tasks:** organisations, memberships, roles, permissions, building scope, audit log, RLS, test framework
- **Lead:** Developer 1, with Developer 3 on CI
- **Depends on:** Phase 1
- **Deliverables:** core schema, access functions, isolation tests, schema documentation
- **Testing:** the full isolation list in 4.6
- **Exit condition:** another founder tries to break isolation and fails

**Phase 3: Authentication and organisation management (3 weeks)**

- **Tasks:** sign-up, login, password reset, invitations, organisation switcher, settings, two-factor for admins, flags and plans; raise the login email limit, which starts at 30 per hour with your own email provider
- **Lead:** Developer 1; Developer 2 builds screens
- **Depends on:** Phase 2 and email setup
- **Deliverables:** a company can register, invite staff and assign roles
- **Testing:** expired, reused and wrong-person invitations; removed members

**Phase 4: Design system and dashboard (3 weeks, about 1 extra calendar week)**

- **Tasks:** visual identity, colours, typography, light and dark mode, navigation, tables, forms, empty and error states, three languages
- **Lead:** Developer 2
- **Depends on:** Phase 1
- **Deliverables:** component set, application layout, dashboard frame
- **Testing:** keyboard use, contrast, phone sizes, Cyrillic text and long translations

**Phase 5: Building and property management (3 weeks)**

- **Tasks:** buildings, locations, units with floor area and cost share, assets, owners, occupants, documents, import from Excel or CSV
- **Lead:** Developer 2; Developer 1 on schema
- **Depends on:** Phases 3 and 4
- **Deliverables:** a real building can be entered or imported completely
- **Testing:** isolation, import errors, file access, ownership dates

**Phase 6: QR ticket management (4 weeks)**

- **Tasks:** QR creation and printing, public page, intake function, photos, ticket list and detail, assignment, statuses, messages, tracking link, basic email
- **Lead:** Developer 3; Developer 2 on the public page
- **Depends on:** Phase 5 and the final domain
- **Deliverables:** the complete path from scan to closed ticket
- **Testing:** abuse limits, invalid files, weak mobile connection, older phones, every status change, one restore exercise

**Phase 6b: Owner charges, funds and assemblies (5 weeks)**

- **Tasks:** cost shares, two funds per building, monthly charge runs, owner statements as PDF, payments and bank file import, overdue reminders, basic yearly maintenance plan, assembly invitations, votes and minutes, building handover export
- **Lead:** Developer 1 on charges and funds; Developer 2 on assemblies and screens; Developer 3 on statement delivery, bank import and pilot support
- **Depends on:** Phase 6, the reserve fund rulebook, and sample statements and bank files from pilot companies
- **Deliverables:** a manager issues one correct month of statements for a real building and prints valid assembly documents
- **Testing:** shares add up to 100%, rounding, part payments, overpayments, change of owner mid-month, corrections, no double charge run, funds never mixed, and one month compared with the manager's existing figures
- **Exit condition:** an accountant and a lawyer have checked the statement and assembly documents

**Phase 7: Work orders and maintenance (3 weeks)**

- **Tasks:** work orders, priorities, deadlines, before and after photos, time entries, recurring maintenance plans
- **Lead:** Developer 3; Developer 2 on technician screens
- **Depends on:** Phase 6b
- **Deliverables:** technicians complete work on a phone; plans create work automatically
- **Testing:** no duplicate recurring work, time zones and clock changes, technician scope

**Phase 8: Employees, contractors and portal (4 weeks)**

- **Tasks:** employee profiles, departments, simple schedules, contractor companies, contractor access, service history, **signed-in portal** for occupants (own unit and tickets) and building owners (own reports)
- **Lead:** Developer 2; Developer 1 on external access
- **Depends on:** Phase 7
- **Deliverables:** a contractor completes a work order; an occupant follows their tickets after signing in
- **Testing:** a contractor working for two companies sees each separately; occupants never see another unit. Until this phase, reporters use the private tracking link from Phase 6

**Phase 9: Contracts and responsibility (4 weeks)**

- **Tasks:** contracts, rules, suggestions, approvals, expenses, contractor invoices, cost allocation
- **Lead:** Developer 1
- **Depends on:** Phase 8 and real contracts from pilots
- **Deliverables:** the system suggests who works, who pays and who approves
- **Testing:** conflicting rules, no match, changed contracts, rounding

**Phase 10: Notifications and reporting (3 weeks)**

- **Tasks:** in-app notifications, preferences, reminders, escalations, SLA, dashboards, monthly PDF
- **Lead:** Developer 3; Developer 2 on reports
- **Depends on:** Phases 6 to 9
- **Deliverables:** monthly report and SLA overview
- **Testing:** no duplicates, retry after email failure, reports match source data

**Phase 11: Testing, security and deployment (2 weeks)**

- **Tasks:** load test, outside security review if affordable, accessibility check, legal documents, incident plan
- **Lead:** Developer 3, all participate
- **Depends on:** Phase 10
- **Deliverables:** release `v1.0`, runbooks, signed-off security checklist
- **Testing:** full restore, rollback exercise, load at ten times pilot volume

**Phase 12: Mobile application (6–8 weeks)**

- **Tasks:** confirm the need, choose Expo or Flutter, technician app, camera, push notifications, beta distribution
- **Lead:** chosen at the start of the phase
- **Depends on:** Phase 11, a legal entity and developer accounts
- **Deliverables:** TestFlight and Google Play test versions
- **Testing:** real devices, weak connection, the same isolation tests

**Phase 13: Pilot customers (starts after Phase 6, 4–6 weeks per round)**

- **Tasks:** set up one to three licensed residential managers, first with QR tickets and then with Phase 6b, print codes for a few buildings, weekly calls, measure use
- **Lead:** Developer 2, all participate
- **Depends on:** Phase 6, paid production hosting, backups, data processing agreement
- **Deliverables:** feedback report, a price test, a go or no-go decision
- **Testing:** real usage: how many scans become tickets, time to close, weekly active staff

---

## 8. Estimated infrastructure costs

Prices were read from official pages on **24 December 2026**, in US dollars, before tax. Salaries, printing, legal and accounting costs are not included.

### 8.1 Plan limits that affect you

- **Vercel's free Hobby plan** is limited to personal, non-commercial use and cannot deploy an organisation's private repository. You need Pro.
- **Vercel Pro** is $20 per month including one developer seat, and $20 for each extra developer. People who commit to a private repository can be added as paid seats automatically, so check that setting. Budget **$60 for three**. The $20 figures below apply only if a single founder's commits trigger deployments, which is awkward for a team of three.
- **Supabase Free** pauses projects after a week without activity and has no backups. It suits development, not customers.
- **Resend Free** allows 3,000 emails per month but only **100 per day**.
- **Sentry Free** has one user.

### 8.2 Scenario 1: Development and MVP

| Service                     | Plan                   | Monthly      | Needed?                                |
| --------------------------- | ---------------------- | ------------ | -------------------------------------- |
| GitHub                      | Team, 3 people         | $12          | Yes, for private repository protection |
| Vercel                      | Pro, 1 to 3 developers | $20–60       | Yes, once you want shared staging      |
| Supabase                    | Free, staging only     | $0           | Yes                                    |
| Resend, Sentry, UptimeRobot | Free                   | $0           | Yes                                    |
| **Total**                   |                        | **$32–72**   |                                        |
| **Per year**                |                        | **$384–864** | plus domain                            |

While you work only on your own computers in the first weeks, you can delay Vercel and pay **$12 per month**.

### 8.3 Scenario 2: First 5–10 paying companies

Use this level from the first pilot with real personal data.

| Service                      | Details                                                        | Lean                               | Recommended |
| ---------------------------- | -------------------------------------------------------------- | ---------------------------------- | ----------- |
| Supabase Pro                 | $25 plan + production server + $10 staging server − $10 credit | $35 (Micro)                        | $40 (Small) |
| Vercel Pro                   | 1 or 3 developers (see 8.1)                                    | $20                                | $60         |
| GitHub Team                  | 3 people                                                       | $12                                | $12         |
| Resend Pro                   | 50,000 emails                                                  | $20                                | $20         |
| Sentry                       | Free or Team, billed monthly                                   | $0                                 | $29         |
| UptimeRobot                  | Free                                                           | $0                                 | $0          |
| File backup on Cloudflare R2 | First 10 GB free                                               | about $0                           | about $0    |
| **Total per month**          |                                                                | **$87** ($127 with 3 Vercel seats) | **$161**    |
| **Total per year**           |                                                                | **$1,044** ($1,524 with 3 seats)   | **$1,932**  |

Email check: 10 companies with 800 units each would send about 8,000 monthly statements, well inside the 50,000 included. With 10 customers, the recommended setup costs about **$16 per customer per month**.

### 8.4 Scenario 3: 50–100 companies

**Usage assumptions, to be replaced with real data:** 100 companies, 150 tickets per company per month, two compressed photos of 0.4 MB per ticket, six emails per ticket. That gives 15,000 tickets, about 12 GB of new photos and 90,000 emails each month. The Large database server and 50 GB database are deliberately cautious guesses; you may need less.

| Service                     | Details                                                                                     | Low              | High             |
| --------------------------- | ------------------------------------------------------------------------------------------- | ---------------- | ---------------- |
| Supabase plan and servers   | $25 + $110 Large + $10 staging − $10 credit                                                 | $135             | $135             |
| Point-in-time recovery      | 7 days                                                                                      | $100             | $100             |
| Supabase custom domain      | Optional                                                                                    | $10              | $10              |
| Extra database disk         | About 42 GB above the included 8 GB                                                         | $5               | $5               |
| File storage and traffic    | 100 GB storage and 250 GB traffic included; about 144 GB stored after a year                | about $1         | about $1         |
| Vercel Pro                  | 3 developers; high case includes a $40 usage allowance                                      | $60              | $100             |
| GitHub Team                 | 3 people                                                                                    | $12              | $12              |
| Resend Pro                  | $20 for 50,000 emails, then $0.90 per 1,000; high case adds 80,000 monthly owner statements | $56              | $128             |
| Sentry Team                 | Billed monthly                                                                              | $29              | $29              |
| R2 file and database backup | About 200 GB at the 2027 price                                                              | $4               | $4               |
| **Total per month**         |                                                                                             | **about $412**   | **about $524**   |
| **Total per year**          |                                                                                             | **about $4,940** | **about $6,290** |

At 100 customers this is about **$4–5 per customer per month**. Because residential managers send monthly statements, plan with the **high** column. Infrastructure is not your main cost risk. Your time and support will be.

### 8.5 Other costs

| Item                    | Cost                                                                                            | When                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `.mk` domain            | Reseller prices from about €20 to over €150 per year. **Not verified with the MARnet registry** | Before printing QR codes                                       |
| Apple Developer Program | $99 per year                                                                                    | Phase 12 only                                                  |
| Google Play             | $25 once                                                                                        | Phase 12 only                                                  |
| Supabase Team plan      | From $599 per month                                                                             | Only if an enterprise customer requires its compliance reports |
| iOS builds on GitHub    | $0.062 per minute, about ten times the Linux price                                              | Phase 12 only                                                  |

An Apple organisation account needs a legal entity and a D-U-N-S number. New **personal** Google Play accounts must first run a test with 12 people for 14 days.

### 8.6 What is necessary

- **Necessary before real customers:** Supabase Pro, Vercel Pro, a domain, email, file backups, private repository protection.
- **Useful:** Sentry Team, a larger database server.
- **Later:** point-in-time recovery, custom Supabase domain, app store accounts.

**Not verified:** Resend's higher Pro level (the page also lists $35 for 100,000 emails, which would be cheaper than my estimate), Vercel charges above its included traffic level, Cloudflare's free website plan, and exact registry prices for `.mk`. Set a spending limit in Vercel and keep Supabase's spend cap on at first.

---

## Decisions we need from you

### Decision 1: First customers (decided)

**Decision:** managers of residential buildings come first. Decided on 24 December 2026.

**Why:** the Law on Housing gives them recurring duties. A manager must hold a five-year licence (Article 10), send monthly cost statements (33), keep separate fund records (42) and call an owners' assembly at least once a year (37). The product can therefore solve a monthly need as well as occasional repairs.

**Consequences**

- Phase 6b is added, five weeks. The QR pilot still starts after Phase 6.
- Commercial and industrial buildings stay possible in the data model, but features made only for them wait.
- Owners' associations that manage their own building follow similar rules (Articles 54 to 62). They are a possible second market.

**Still unproven:** I have no market data on demand or price. The five Phase 1 interviews should test both. If they show little interest in owner charges, revisit this before starting Phase 6b.

The law text used is a municipal copy dated May 2025. Check for later amendments with a lawyer.

### Other decisions

| #   | Question                    | My recommendation                                                                                                             |
| --- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 2   | Mobile technology           | Postpone; Expo unless one of you is already strong in Flutter                                                                 |
| 3   | Repository visibility       | Make it private before the first push                                                                                         |
| 4   | GitHub owner                | A GitHub organisation on Team, so the company owns the code                                                                   |
| 5   | Languages                   | Macedonian, Albanian and English from the start                                                                               |
| 6   | Product name and domain     | Decide before Phase 6, because it is printed on every QR code                                                                 |
| 7   | Legal entity                | Ask an accountant now. Contracts, invoices and app stores depend on it                                                        |
| 8   | Charging customers          | Bank transfer and manual invoices at first. Check that any payment provider supports Macedonian companies before choosing one |
| 9   | Weekly hours per founder    | Confirm or correct the 15-hour assumption                                                                                     |
| 10  | Who is Developer 1, 2 and 3 | Decide by strength and interest                                                                                               |

---

## Sources

**Pricing and platform limits, official pages**

- Supabase: [pricing](https://supabase.com/pricing), [billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [backups](https://supabase.com/docs/guides/platform/backups), [regions](https://supabase.com/docs/guides/platform/regions), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [securing the API](https://supabase.com/docs/guides/api/securing-your-api), [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization), [function limits](https://supabase.com/docs/guides/functions/limits), [email limits](https://supabase.com/docs/guides/auth/auth-smtp)
- Vercel: [pricing](https://vercel.com/pricing), [Pro plan](https://vercel.com/docs/plans/pro-plan), [terms](https://vercel.com/legal/terms), [Git deployments](https://vercel.com/docs/git)
- GitHub: [pricing](https://github.com/pricing), [plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments), [runner prices](https://docs.github.com/en/billing/reference/actions-runner-pricing)
- Others: [Resend](https://resend.com/pricing), [Sentry](https://sentry.io/pricing/), [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/), [UptimeRobot](https://uptimerobot.com/pricing/), [Apple enrolment](https://developer.apple.com/support/enrollment/), [Google Play fee](https://support.google.com/googleplay/android-developer/answer/6112435), [Google Play testing](https://support.google.com/googleplay/android-developer/answer/14151465)

**North Macedonia, mostly secondary sources**

- [Law on Housing, consolidated May 2025](https://gazibaba.gov.mk/wp-content/uploads/2025/05/zakon-za-domuvanje-konsolidirana-verzija-maj-2025.pdf), a municipal copy; selected articles read. Check for later amendments.
- Data protection: [DLA Piper](https://www.dlapiperdataprotection.com/?c=MK&t=law), [CEE Legal Matters](https://ceelegalmatters.com/karanovic-partners/29668-new-amendment-eases-data-transfer-rules-from-north-macedonia-to-nato-nations)
- E-invoicing: [Edicom](https://edicomgroup.com/blog/einvoicing-north-macedonia-efaktura), [LookupTax](https://www.lookuptax.com/docs/einvoicing/efaktura-einvoicing-north-macedonia)
- `.mk` reseller prices: [DonDominio](https://www.dondominio.com/en/products/domains/mk/), [EuroDNS](https://www.eurodns.com/domain-extensions/mk-domain-registration)
