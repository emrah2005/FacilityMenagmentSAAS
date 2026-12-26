# Accounts and staging setup

These steps need a founder's own login, so they cannot be done from the code. Give at least two founders access to every account and turn on two-factor authentication.

## 1. GitHub

- [ ] Create an organisation on the Team plan and move the repository there.
- [ ] Make the repository **private** before the first push.
- [ ] Add all founders, then fill in `.github/CODEOWNERS`.
- [ ] Push `main`, then protect it: pull request required, one approval, code owner review, no force push.
- [ ] Require the checks **Web checks**, **Database checks** and **Secret scan**.
- [ ] Allow only founders to create `v*` tags.
- [ ] Open a pull request with a deliberate type error and confirm that it cannot be merged.

## 2. Supabase staging

- [ ] Create an organisation and one project named for staging.
- [ ] Choose **Central EU (Frankfurt)**. The region cannot be changed later.
- [ ] Turn off automatic exposure of new tables in the API settings.
- [ ] Use publishable and secret keys, not the older `anon` and `service_role` keys.
- [ ] Do not create production until the first pilot. Production needs the Pro plan and backups.

## 3. Vercel

- [ ] Create a Pro team. The free plan does not allow commercial use.
- [ ] Check the setting that automatically adds committers as paid seats.
- [ ] Import the repository with `apps/web` as the root directory.
- [ ] Set the two variables from `apps/web/.env.example` for preview and staging.
- [ ] Confirm how to hold production until a `v*` tag is created and migrations have finished. Then write the deployment workflow.

## 4. Done when

- [ ] `pnpm db:start`, `pnpm db:lint` and `pnpm db:test` pass once on Supabase's own database image. On 24 December 2026 the security tests passed only on an embedded PostgreSQL, because Docker was not working.
- [ ] The CI workflow has run successfully once on GitHub.
- [ ] The staging address shows the setup page and `/api/health` returns `ok`.
- [ ] Each founder has started the project on their own computer.
