# How we work

## Daily flow

1. Update `main` and create a short branch, such as `feat/ticket-assign`.
2. Make a small change. Hide unfinished work behind a feature flag.
3. Open a pull request. All checks must pass and one other founder approves.
4. Squash merge and delete the branch. Aim to merge within about three days.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), such as `feat(tickets): add assignment` or `fix(auth): handle expired invitation`.

## Screens

- Colours, font and corner sizes live only in `apps/web/src/app/globals.css`. They are estimates from screenshots until the Figma file is available.
- A page under `src/app/(app)` shows only database data. Sample data belongs in `src/app/preview`, which returns 404 in production.
- Add a menu item in `src/app/(app)/layout.tsx` only when its page works from screen to database.
- New pages need a signed-in user unless they are listed in `publicPaths` in `src/proxy.ts`.

## Database changes

- Create a migration with `pnpm exec supabase migration new <name>`.
- Never edit a migration after it is merged. Fix mistakes with a new one.
- The previous app version must work with the new schema. Remove old columns in a later release.
- Developer 1 reviews every database change. If Developer 1 wrote it, another founder approves.

`pnpm db:test` fails when a table lacks Row Level Security, lacks a required `organization_id`, is open to anonymous users, or can link to another organisation's row. If a table truly has no organisation, add it to `shared_tables` in `supabase/tests/security_guards.test.sql` and explain why in the pull request.

A new permission goes into the `permissions` table, the role templates **and** the roles of existing companies, all in one migration.

These guards check structure only. Every new table also needs tests that two organisations cannot see or change each other's rows.

## Secrets

- Copy `apps/web/.env.example` to `apps/web/.env.local`. Git ignores the copy.
- Share secrets through a password manager, never by chat, email or Git.
- If a secret is ever committed, replace it at once. Deleting the commit is not enough.
