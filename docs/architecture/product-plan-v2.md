# Product plan v2

**Status:** Approved on 26 December 2026 with all recommendations.
**Purpose:** answers the first task of the new brief. It builds on the [approved architecture](architecture-proposal.md), as changed below.
**Database and security:** see the [schema proposal](../database/schema-proposal.md).

## 1. Current state of the project

| Part                                                   | State                                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Web app                                                | One setup page and a health check. No product features                                    |
| Database                                               | One migration that closes the API by default. No product tables                           |
| Security guard tests                                   | 16 pass on an embedded PostgreSQL; **never run on Supabase's own image**                  |
| Login, companies, roles, work orders, QR, file storage | Not started                                                                               |
| shadcn/ui, React Hook Form, Lucide                     | Not installed yet                                                                         |
| CI                                                     | Written, never run                                                                        |
| Docker on the development computer                     | Not working; drive C: is nearly full. **Blocks Phase 2**                                  |
| GitHub                                                 | `main` and four stacked branches were pushed on 24 December. The repository is **public** |

**Before the first pull request:** the pushed `ci.yml` pins the pnpm action to a tag ID instead of a commit. The local copy is corrected. `README.md` and the accounts runbook are also newer locally, and the interview guides exist only locally.

## 2. What the Figma screens show

Only four screenshots were available: **01 Overview, 04 Buildings, 07 Contracts & responsibility, 10 Reports & analytics**. The numbering suggests at least six more. The file itself has not been opened, so exact colours, sizes and spacing are not known.

**Good base:** clear navigation, consistent cards and status labels, and "Demo data" is marked openly.

### Things to correct while building

| Screen    | Finding                                                                                 | Proposal                                                                      |
| --------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| All       | Logo and name "Facilio, Property Operations"                                            | Change the name, see decision 1                                               |
| Buildings | Cards such as "3 buildings · 186 units" are **properties**, but the page says Buildings | Name the page Properties; open a property to see its buildings                |
| Contracts | The fourth table row runs over the edge of its card                                     | Card grows with its content                                                   |
| Contracts | Management and service contracts share one table                                        | Add a type column and filter                                                  |
| Reports   | Cost bars are about twice as long as their percentages: 44% fills nearly the whole bar  | Draw bars to the real value                                                   |
| Overview  | SLA, spend and "on budget" need SLA, expense and budget data                            | Show each card once its module exists, never an invented number               |
| All       | No visible place for expenses, approvals, maintenance plans, or owner charges           | Add **Finance** and **Maintenance** to the menu; put approvals in Work orders |

### Not seen yet

These may exist in Figma. If not, they will be designed in the same style.

- Sign-in, password reset, invitation, company switcher
- Work order list, detail, assignment and status change
- **Phone screens for the QR form, confirmation and tracking.** The brief calls this the most important feature
- Technician phone view and contractor portal
- Property detail with buildings, floors and units; QR creation and printing
- Assets, maintenance plans, expenses, invoices, approvals
- Notifications, settings, platform administration
- Loading, empty and error states; tablet and phone layouts

## 3. Where the new brief differs from the approved plan

| #   | Topic                   | Approved plan                                   | New brief or Figma                                  | Recommendation                                                                                                         |
| --- | ----------------------- | ----------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | First customers         | Residential managers; owner charges after QR    | All building types; **owner charges not mentioned** | **Keep residential first.** Statements and funds are a monthly legal duty; general work orders have strong competitors |
| 2   | Property level          | Company → building                              | Company → property → building → floor → unit        | **Take the new brief.** One-building properties are created in one step                                                |
| 3   | Tickets and work orders | Separate; a ticket may have several work orders | One list with `WO-` numbers                         | **Take the new brief.** A QR report creates a work order at once; several reports can share one                        |
| 4   | Status list             | Nine statuses                                   | Adds Approved, Cancelled, Reopened                  | **Take the new brief**, with an emergency route that does not wait for approval                                        |
| 5   | Contractors and tenants | External users, not company members             | Listed as roles                                     | **Keep the approved plan.** The screens look the same; a policy mistake then exposes far less                          |
| 6   | Permissions             | Custom roles later                              | Configurable now                                    | **Take the new brief.** Each company gets its own copy of the standard roles                                           |
| 7   | Secret key              | Edge Functions only                             | Edge Functions or Next.js server routes             | **Keep the approved plan**                                                                                             |
| 8   | Currency                | MKD by default                                  | MKD and EUR; Figma shows EUR                        | Both, with MKD as default. No total mixes them                                                                         |
| 9   | Mobile                  | Technology chosen later                         | Flutter later                                       | **Keep the choice open.** Nothing in this plan prevents Flutter                                                        |
| 10  | Packages                | One `contracts` package                         | `shared-types` and `api-contracts`                  | **Keep one**; they always change together                                                                              |
| 11  | Dark mode               | Light and dark                                  | Light only                                          | **Light only** at first; the setup page must stop following the dark setting                                           |
| 12  | Order of work           | Contracts before responsibility                 | Responsibility in Phase 4, contracts in Phase 5     | **Move contracts to Phase 4.** Responsibility cannot be decided without them                                           |

## 4. Final architecture

The approved architecture stays: one Next.js app on Vercel, one shared Supabase database per environment, security enforced in PostgreSQL, and Edge Functions for QR intake and email. Added for this brief:

- **Interface:** shadcn/ui components restyled to the Figma, Lucide icons, React Hook Form with the same Zod rules on the server.
- **Changes that follow rules** (status, responsibility, approval, role changes) run in database functions. Web, future mobile app and contractor portal then obey the same rules.
- **Platform administration** is a separate area with its own access check, not a hidden page in the company app.
- **Dedicated customer installations** remain possible, because every environment is built only from migrations and settings.

## 5. Phases

Security tests are part of every phase, not only the last one. A phase is finished only when its flow works from screen to database.

| Phase                              | Contents                                                                                                                        | Needs first                                     | Finished when                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------- |
| **1. Audit**                       | This document                                                                                                                   |                                                 | You approve the decisions below                                        |
| **2. Foundation**                  | Design system and app frame, sign-in, password reset, companies, invitations, roles, property scope, audit log, isolation tests | Decisions, working Docker, Figma access         | Two test companies cannot reach each other's data, and a founder tried |
| **3. Core**                        | Properties, buildings, units, people, basic assets, work orders, first dashboard, Excel import                                  | Phase 2                                         | A manager enters a real building and completes a work order            |
| **4a. QR reporting**               | QR creation and printing, phone form, photos, abuse protection, tracking link, email and in-app notifications                   | Phase 3, **final name and domain**              | A stranger's phone creates a work order and follows it to Closed       |
| **Pilot starts**                   | One to three managers, a few buildings                                                                                          | Paid hosting, backups, data agreement           | Real scans become work orders                                          |
| **4b. Charges, funds, assemblies** | Monthly statements, two funds per building, payments, reminders, assembly documents                                             | Phase 4a, interviews, the reserve fund rulebook | One correct month for a real building, checked by an accountant        |
| **4c. Contracts and contractors**  | Contracts, rules, responsibility decisions, approvals, contractor directory and portal                                          | Phase 3, real contracts                         | A job goes through suggestion, approval, contractor and closing        |
| **5. Advanced**                    | Preventive maintenance, checklists, expenses, invoices, budgets, SLA, reports, CSV and PDF, schedules                           | Phase 4c                                        | Report totals match the source records                                 |
| **6. SaaS**                        | Branding, modules, plans and limits, platform administration                                                                    | Phase 2                                         | A new company can be set up without a developer                        |
| **7. Hardening**                   | Accessibility, load, restore exercise, outside security review, documentation                                                   | All                                             | Checklist signed by the founders                                       |

### Time

The approved plan's 37 weeks assumed three founders writing the code for 45 hours a week in total. That does not apply if Claude Code writes most of it: each phase would then take roughly one to a few hours of its working time, which is a rough guess until Phase 2 gives a real figure.

The calendar then depends on people: your reviews, testing on real phones, interviews, the lawyer and accountant, and the pilot. **Do not skip review to go faster.** You must be able to explain and repair everything that holds customer data.

## 6. Main risks

| Risk                                                                | Response                                                            |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| The scope covers a mature product, but no customer has confirmed it | Pilot after 4a; let the interviews decide the order of 4b, 4c and 5 |
| "Facilio" already belongs to a competitor                           | Choose a new name before any domain, logo or QR print               |
| Data leak between companies                                         | Rules in the database and tests on every change                     |
| Security tests have not run on real Supabase                        | Repair Docker before Phase 2                                        |
| Public repository shows the business plan                           | Make it private now; copies already taken cannot be recalled        |
| Code is written faster than founders understand it                  | One module per pull request, reviewed by a founder                  |
| Responsibility suggestion treated as a legal decision               | A person always confirms; the reason and rule are stored            |

## 7. Decisions needed

### Before Phase 2

| #   | Decision                                                                                                                                                      | Recommendation                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1   | **Name.** [Facilio](https://facilio.com/) is an established company selling facility management software, and also describes its field as property operations | Choose another name; ask a lawyer before registering it |
| 2   | **Residential charges:** keep Phase 4b?                                                                                                                       | Yes, confirmed or dropped after the interviews          |
| 3   | **Database changes** in rows 2, 3, 4 and 6 of section 3                                                                                                       | Accept                                                  |
| 4   | **External contractors and tenants**, and the secret key only in Edge Functions                                                                               | Keep as approved                                        |

### Needed from you

| #   | Item                                                   | Why                                        |
| --- | ------------------------------------------------------ | ------------------------------------------ |
| 5   | Figma link with view access, or exports of all screens | "As closely as possible" needs real values |
| 6   | About 15 GB free on C:, then Docker repaired           | Database tests                             |
| 7   | Repository made private                                | It contains your business plan             |
| 8   | Which founder reviews database changes                 | Nobody should approve their own            |

### Later

Domain (before 4a), legal entity (before the first customer contract), subscription prices and limits (before Phase 6), how long photos and contact details are kept (before the pilot, with a lawyer).
