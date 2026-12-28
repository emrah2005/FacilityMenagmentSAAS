# Project audit

**Date:** 28 December 2026. This describes the code on the branch `feat/company-foundation`. [Feature status](FEATURE_STATUS.md) lists every feature; [remaining work](REMAINING_WORK.md) gives the order.

## Summary

The foundation is real: sign-in, companies, roles, properties and units work against a hosted Supabase project. Work orders, QR reporting and resident tracking are built. They passed a full run through the screens on the hosted development project, with separate test companies. Photos, employees and departments work there too. Employee invitations, assignment by department with helpers, My tasks and in-app notifications passed there too, except that no real invitation email was sent. Contractors, equipment, regular maintenance and costs of repairs work there since 28 December 2026. Everything else in the brief is missing, including owner charges, invoices, reports, email and push notifications, resident accounts and the worker app.

## What exists

| Area        | Found                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Repository  | pnpm workspace with one app, `apps/web`. Database code in `supabase`, documents in `docs`               |
| Web app     | Next.js 16 with the App Router, React 19, TypeScript, Tailwind 4, Zod, React Hook Form                  |
| Server code | Server actions that act as the signed-in user, and a health check at `/api/health`. No separate backend |
| Database    | Supabase Postgres 17. Thirteen migrations. All are on the hosted development project                    |
| Sign-in     | Supabase Auth with email and password, password reset, and a company creation step                      |
| Mobile      | No mobile app. The web pages adapt to phones                                                            |
| Languages   | Resident pages in Macedonian and English. Staff screens in both, Macedonian by default                  |
| Tests       | Unit (Vitest), browser (Playwright), database (pgTAP)                                                   |
| Automation  | One GitHub Actions workflow for checks. Its result has not been confirmed                               |
| Deployment  | None                                                                                                    |

## Environment

- `apps/web/.env.example` lists every variable. No secret key is used by the app, and a secret key in a public variable stops the build.
- `apps/web/.env.local` exists on the development computer and is ignored by Git.
- Docker does not work on that computer. Migrations are tested on PGlite, an in-process Postgres, before they go to the hosted development project. PGlite cannot prove that Supabase's own API behaves the same.

## Problems found in this audit

| Problem                                                                              | State                                                                                                                      |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Forms showed "No connection" after a successful save that stayed on the same page    | Fixed, with a browser check                                                                                                |
| Updates with the same time could appear to residents in the wrong order              | The database test compared an order that nothing guarantees within one transaction. The test now compares the content only |
| Technicians could open every work order of a property                                | Fixed: they see only work assigned to them or added by them                                                                |
| A wrong area or due date showed a technical English message                          | Fixed, with a unit test                                                                                                    |
| One misused QR code could stop the reports of the whole company                      | Fixed, migration applied to the hosted development project                                                                 |
| The second of two people who edited one record overwrote the first without a warning | Fixed in the app                                                                                                           |
| A login could not be deleted                                                         | Fixed, migration applied to the hosted development project                                                                 |
| The GitHub repository is public                                                      | Open: founders' decision                                                                                                   |
| Password reset has not been repeated with a real email                               | Open                                                                                                                       |
| No error monitoring and no tested backup                                             | Open                                                                                                                       |
| Leaked password protection is off in Supabase                                        | Open: a setting in the dashboard                                                                                           |
| Staff texts are written directly in components                                       | Open: first item of the remaining work                                                                                     |

## Design

- The **Figma file was not inspected**, because the plan's tool limit was reached. Screens follow four screenshots. Exact colours, spacing, text sizes and phone layouts still need a comparison.
- A **Canva brand kit** named "TED Facility Management" was read on 26 December 2026: pages 1 to 3, 5 and 6. It sets a wordmark, Montserrat Bold for headings, Inter for text, and the colours `#07172B`, `#111827`, `#28C5F5`, `#FFFFFF` and `#F3F6F9`. It is not applied, because the founders have not said whether TED is the product name. White text on the cyan would be hard to read, so buttons need navy text or a darker blue.
