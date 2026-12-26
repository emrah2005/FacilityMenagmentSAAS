# System architecture

**Date:** 26 December 2026. This describes what is built. Reasons and later plans are in the [architecture proposal](architecture-proposal.md) and [decisions](../decisions/README.md).

```mermaid
flowchart LR
  staff["Staff in a browser"] --> web["Next.js web app"]
  resident["Resident scans a QR code"] --> web
  web -->|"signed-in user, or no account"| api["Supabase API and Auth"]
  api --> db[("Postgres with access rules")]
  worker["Worker app, planned"] -.-> api
```

There is one backend: Supabase. The web app has no own database and no secret key.

## Web app

| Folder in `apps/web/src` | Content                                                       |
| ------------------------ | ------------------------------------------------------------- |
| `app/(app)`              | Pages for staff. The layout needs a session and a company     |
| `app/(auth)`             | Sign-in, password reset, company creation                     |
| `app/(resident)`         | `/report/<code>` and `/track/<key>`, without an account       |
| `components`             | Screens and shared controls                                   |
| `lib/<module>`           | `schemas` check input, `queries` read, `actions` write        |
| `lib/i18n`               | Texts by language. A missing translation stops the type check |
| `proxy.ts`               | Refreshes the session and sends visitors to sign-in           |

## Path of a change

1. A form checks its input in the browser with a Zod schema.
2. A server action checks it again with the same schema.
3. The action calls Supabase as the signed-in user.
4. Postgres decides: access rules for rows, functions for steps such as approving.
5. Triggers write the history and the audit log. The app cannot write either.

Hidden buttons are only for convenience. The database refuses a forbidden change by itself.

## From a report to a closed work order

1. A manager adds a QR code for a place. Its address holds 64 random characters.
2. The resident scans it and sees the company, property and place names, nothing else.
3. The browser makes a private 64-character key for the report. Sending the same report again uses the same key, so it is stored once.
4. The database creates the report and one work order together, with the status Submitted.
5. Staff review, approve, assign and work on it. The resident sees simple steps and public messages through the private link. The database stores only a hash of that key.
6. A question to the resident becomes a public message. The answer appears in the work order.

## Protection of the public pages

| Risk                  | Measure                                                                               |
| --------------------- | ------------------------------------------------------------------------------------- |
| Guessing addresses    | 64 random hexadecimal characters                                                      |
| Spam                  | 10 reports per hour and code, 200 per day and company, 10 answers per hour and report |
| Lost or abused code   | Switch it off or replace it. The owner can stop all reports                           |
| Leaking internal data | Four database functions return fixed fields. Visitors cannot read any table           |
| Harmful files         | Uploads do not exist yet                                                              |

**Known gaps:** there is no limit per visitor address and no CAPTCHA, so someone with a code can use up its hourly limit. Anyone who has the private link can read that report.

## Known limits

- Staff screens are in English only.
- Lists do not update by themselves when someone else changes something.
- There are no background jobs, so nothing is sent or escalated automatically.
