# Feature status

**Date:** 27 December 2026. Update this file whenever a feature changes.

- **COMPLETE**: works end to end on the hosted development project.
- **PARTIALLY COMPLETE**: real code connected to the database, but parts or hosted checks are missing.
- **UI ONLY**: screens without a backend.
- **NOT IMPLEMENTED**: no code.
- **BROKEN**: exists and fails.
- **NEEDS SECURITY REVIEW**: added to another label when access rules need a second look.

Nothing is currently known to be broken.

## Company web app

| Feature                                                                                | Status                                    | Notes                                                                                                                                                      |
| -------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in, sign-out, company creation                                                    | COMPLETE                                  | Used by a founder on the hosted project                                                                                                                    |
| Password reset                                                                         | PARTIALLY COMPLETE                        | Not repeated with a real email                                                                                                                             |
| Properties, buildings, floors, units                                                   | PARTIALLY COMPLETE                        | Adding, changing, archiving and deleting work on the hosted project. Contacts and owners are missing                                                       |
| Property contacts, owners, documents, finance                                          | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Overview                                                                               | PARTIALLY COMPLETE                        | Real numbers for properties and work orders. No costs, contractors or charts                                                                               |
| Work orders: list, filters, details, edit                                              | PARTIALLY COMPLETE                        | Full flow passed through the screens on the hosted project. No costs                                                                                       |
| Work order steps, approval, assigning, history                                         | COMPLETE                                  | Same flow                                                                                                                                                  |
| Messages: colleagues only, or also the resident                                        | COMPLETE                                  | Same flow                                                                                                                                                  |
| Work order response targets                                                            | NOT IMPLEMENTED                           |                                                                                                                                                            |
| QR codes: add, print, download, switch off, replace, report counts                     | PARTIALLY COMPLETE, NEEDS SECURITY REVIEW | Hosted screens passed. No codes for assets. Not scanned with a real phone                                                                                  |
| Employees and departments                                                              | COMPLETE                                  | Works on the hosted project                                                                                                                                |
| Employee invitations and accounts                                                      | PARTIALLY COMPLETE                        | Works on the hosted development project. The manager sends the link; the confirmation email needs an email service                                         |
| Assignment by department, lead and helpers                                             | PARTIALLY COMPLETE                        | Works on the hosted development project                                                                                                                    |
| My tasks                                                                               | PARTIALLY COMPLETE                        | Same. Photos yes, documents such as PDFs no                                                                                                                |
| Schedules                                                                              | NOT IMPLEMENTED                           | Only planned absences (first and last day)                                                                                                                 |
| Contracts and responsibility                                                           | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Contractors: records, contract dates, documents, work orders, costs, activity          | PARTIALLY COMPLETE                        | Works on the hosted development project. Contractors have no login: a manager takes the steps for them                                                     |
| Equipment: details, warranty, documents and photos, history, work order from equipment | PARTIALLY COMPLETE                        | Works on the hosted development project. No QR codes for equipment                                                                                         |
| Regular maintenance: plans, upcoming and overdue, automatic work orders                | PARTIALLY COMPLETE                        | Works on the hosted development project. The hourly timer is active on Supabase; its first run there was not seen yet. No checklists                       |
| Costs of work orders and contractors, in denars                                        | PARTIALLY COMPLETE                        | Works on the hosted development project. A cost is cancelled with a reason, never deleted                                                                  |
| Invoices, budgets, owner charges, reports, exports                                     | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Notifications                                                                          | PARTIALLY COMPLETE                        | In the app: works on the hosted development project. Email and push are prepared in the database, but nothing sends them                                   |
| Super Admin, plans, company settings                                                   | NOT IMPLEMENTED                           | Only one setting exists: reports without an account                                                                                                        |
| Staff screens in Macedonian and English                                                | PARTIALLY COMPLETE                        | Macedonian by default, with a switch. A native speaker still has to read the texts. The new company and new password screens were not opened in Macedonian |
| TED logo, colours and fonts from the Canva kit                                         | COMPLETE                                  | Checked at 1440 and 360 pixels                                                                                                                             |
| Design preview at `/preview`                                                           | UI ONLY                                   | Sample data on purpose. Does not exist in production                                                                                                       |

## Residents

| Feature                                               | Status                                    | Notes                                                                                                         |
| ----------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Report a problem with a QR code, without an account   | PARTIALLY COMPLETE, NEEDS SECURITY REVIEW | Macedonian and English. Passed through the screens on the hosted project. No limit per visitor and no CAPTCHA |
| Follow a report with a private link, answer questions | PARTIALLY COMPLETE, NEEDS SECURITY REVIEW | Same                                                                                                          |
| Photos and video                                      | PARTIALLY COMPLETE                        | Photos work on the hosted project for staff and residents. No video                                           |
| Resident accounts, linked units, announcements        | NOT IMPLEMENTED                           |                                                                                                               |

## Workers

| Feature                                                  | Status             | Notes                                                             |
| -------------------------------------------------------- | ------------------ | ----------------------------------------------------------------- |
| Technicians see and update their own work in the web app | PARTIALLY COMPLETE | Passed through the screens on the hosted project at phone size    |
| Worker app for Android and iOS                           | NOT IMPLEMENTED    | See [mobile architecture](../architecture/MOBILE_ARCHITECTURE.md) |
| Offline work, time, materials, asset scanning            | NOT IMPLEMENTED    |                                                                   |

## The 15 test scenarios

"Local" means the real migrations on an in-process Postgres and a stand-in for the Supabase API. It is not proof for the hosted project. "Hosted database" means the same steps ran on Supabase itself in a transaction that was undone, without the app screens.

| #   | Scenario                                | Result                                                                   |
| --- | --------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Companies are separated                 | Hosted: passed in screens and with direct API calls, 16 tables and views |
| 2   | Residents see only their own request    | Hosted screens: passed, by private link. Accounts do not exist           |
| 3   | A worker cannot open unassigned tickets | Hosted screens: passed                                                   |
| 4   | Contractors see only their work         | Not run: contractors have no login                                       |
| 5   | QR request                              | Hosted screens: passed                                                   |
| 6   | Manager reviews and assigns             | Hosted screens: passed                                                   |
| 7   | Worker update from mobile               | Not run: no mobile app                                                   |
| 8   | Resident sees updates                   | Hosted screens: passed                                                   |
| 9   | Manager closes                          | Hosted screens: passed                                                   |
| 10  | History is kept                         | Hosted screens: passed                                                   |
| 11  | Attachments                             | Hosted screens: passed for photos                                        |
| 12  | Notifications                           | Hosted screens: passed in the app. Email and push: not connected         |
| 13  | Finance                                 | Not run: does not exist                                                  |
| 14  | Preventive maintenance                  | Local: passed. Hosted: not run                                           |
| 15  | Password recovery and session expiry    | Hosted: passed for reset links and closed pages. Real email not tested   |

## Test runs on 27 December 2026

Contractors, equipment and regular maintenance. `20261228134603_contractors_and_equipment.sql` and `20261228134703_maintenance_plans.sql` are applied to the hosted development project since 28 December 2026, not to production. There, all existing rows stayed the same, 13 of 13 browser steps and 9 of 9 role and company separation checks passed with real file storage. The older flows were repeated: 21 steps from QR report to closure, 19 for teams, 5 for photos, 5 for roles, 13 for separation. Four further steps failed only because they look for a test building that an earlier test had deleted. The table shows the checks on the development computer:

| Check                                                                                | Result                                                                        |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Database tests, all twelve files                                                     | 700 of 700, of which 105 for contractors and equipment and 60 for maintenance |
| Upgrade of a filled database, rollback, upgrade again                                | Passed; earlier rows unchanged                                                |
| Browser flow of the three modules, in English and Macedonian, desktop and phone size | 29 of 29 steps                                                                |
| Earlier browser flows: work orders, employees, teams, resident reports               | 17, 21, 27 and 15 steps passed                                                |
| Unit tests, ESLint, TypeScript, Prettier, production build                           | 48 of 48, all others passed                                                   |

Not tested: a real phone.

## Test runs on 26 December 2026

Accounts, teams, My tasks and notifications: `20261226200626_department_assignment.sql` and `20261226200724_invitations_and_notifications.sql` are applied to the hosted development project, not to production. First the checks on the development computer, on 26 December 2026:

| Check                                                                                      | Result                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Database tests, all ten files                                                              | 535 of 535, of which 80 for assignment and 73 for invitations and notifications |
| Upgrade of a filled database with both migrations                                          | Passed; earlier work order rows unchanged, present assignments carried over     |
| Browser flow: invitation, account, team, each kind of notification, My tasks, deactivation | 27 of 27 steps                                                                  |
| Earlier browser flows: work orders, employees, resident reports, photos, Macedonian        | 17, 21, 15, 11 and 6 steps passed                                               |
| Unit tests, ESLint, TypeScript, production build                                           | 43 of 43, passed, passed, passed                                                |

Then on the hosted development project, through the screens and with direct API calls, only in the two test companies:

| Check                                                                                        | Result                                                                 |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Existing data before and after both migrations                                               | Identical, 28 of 28 comparisons; the real company also after all tests |
| Rollback script, on the development computer                                                 | Passed: the earlier structure and rows came back                       |
| Invitation, registration, sign-in, password reset, deactivation, with an imitated email      | Passed                                                                 |
| Administrator and Facility manager                                                           | 7 of 7 steps                                                           |
| Lead and helpers, My tasks, every notification with exact unread counts, three saves at once | 18 of 18 steps                                                         |
| Separation of the two companies for assignments, notifications and invitations               | 8 of 8 steps                                                           |
| QR report to closed work order; the same with the earlier app version                        | 25 of 25 steps each                                                    |
| Photos                                                                                       | 14 of 14 steps                                                         |
| Employees and departments: screens, direct API calls                                         | 19 of 20 and 8 of 8 steps                                              |

The one failed employee step: a deleted property stayed in the list shown directly after the deletion. On the next opening it was gone.

**Not tested: a real invitation or password email.** The built-in sender of Supabase reaches only members of the Supabase project, about two emails an hour. The test codes were written into the hosted database instead, so everything after the click was real, and the sending was not. The temporary phone address is also not among the allowed return addresses, so a link asked for there would lead to `localhost:3000`. Also not tested: push and email notifications, which have no sender, and a real phone.

These tests found two faults, now corrected: "Forgot password" answered differently for an address with an account when the email failed, and the page promised that other devices are signed out at once. Supabase does that within an hour. A deactivated person does lose access at once.

A copy of the data from before the migrations is in the schema `backup_20261226_before_teams` of the same project. The app cannot read it. It contains personal data and must be removed when it is no longer needed. The way back is `supabase/rollbacks/20261226_teams_and_notifications.sql`.

Results of the earlier steps:

| Check                                                                    | Result                                                |
| ------------------------------------------------------------------------ | ----------------------------------------------------- |
| ESLint, TypeScript, Prettier                                             | No errors                                             |
| Unit tests                                                               | 34 of 34                                              |
| Database tests, hosted: work orders and QR reporting, always undone      | 139 of 139, plus the full flow from report to closure |
| Database tests, local                                                    | 229 of 229                                            |
| Production build                                                         | Passed                                                |
| Browser suite on desktop and phone sizes                                 | 14 of 14                                              |
| Browser flows, local: sign-in, properties, work orders, resident reports | 12, 22, 17 and 15 steps passed                        |
| Browser flow, hosted: from QR code to closed work order                  | 23 of 23                                              |
| Roles and company separation, hosted: screens and direct API calls       | 14 of 14                                              |
| All staff screens in Macedonian, hosted, at 1440 and 360 pixels          | Passed, no sideways scrolling                         |

### Later the same day: report limits, edit protection, account deletion

The migration `report_limits_and_account_deletion` was applied to the hosted development project on 26 December 2026. Account deletion was checked there in a transaction that was undone. The new report limits were tested only on the development computer.

Photos: `20261226180148_work_order_photos.sql` and the fix `20261226183953_visitors_open_photos.sql` are applied to the hosted development project. On 26 December 2026 all 14 steps there passed with real storage: residents send and open photos, staff add, share and remove them, and these were refused: internal photos, another resident's report link, an invented link, company B, a technician without the job, listing, and direct uploads or deletions without a login. A shared photo can be opened by anybody who knows its long random name, which only the report page gives out. Not tested: a real phone camera. Documents such as PDFs are not built.

Employees and departments: `20261226183955_employees.sql` is applied to the hosted development project. All 17 existing tables had the same content before and after, apart from the new company setting and new audit log entries. There, on 26 December 2026, 8 direct API checks of roles and company isolation passed, and so did 19 screen steps; two of those first failed because the test looked before the page had loaded, and passed when repeated. A deactivated person who was still signed in lost all data at once. Three saves at the same moment: one was stored, two were refused. The full QR report to closed work order flow passed again (25 steps). The fault seen there, a deactivated person being sent to the "Create your company" page, is corrected locally: they are now told that their access is off. Not tested: invitations, and two people changing the same person's access at the same moment. Local database tests: 381 of 381.

| Check                                                                    | Result                                                      |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| ESLint, TypeScript, Prettier, production build                           | Passed                                                      |
| Unit tests                                                               | 34 of 34                                                    |
| Database tests, local                                                    | 261 of 261                                                  |
| Browser suite on desktop and phone sizes                                 | 14 of 14                                                    |
| Browser flows, local: sign-in, properties, work orders, resident reports | 12, 22, 17 and 15 steps passed                              |
| Two people edit the same property, building, unit and work order, local  | 8 of 8: the second save is refused and keeps the typed text |

Not tested: deleting a login through Supabase's own dashboard.

The hosted flows used two test companies, "TEST E2E Company A" and "TEST E2E Company B". They stay on the development project for the next run. Their QR codes are switched off. Work orders cannot be deleted by design.

Not tested: adding employees through a screen (no such screen; test members were added in the database), scanning with a real phone, the password reset email, the report limits through the screens (they pass in the database tests), and the Administrator and Facility manager roles through the screens
