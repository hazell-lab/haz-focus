# Sign in and sync

HazFocus works fully without an account. Sync is an extra on top: tasks, finished focus time, name and timer settings can be saved in an account and show up on other devices. Nothing leaves the browser before signing in.

The steps below are for running a copy with its own project. While the values in `js/cloud-config.js` are empty, the account section in settings stays hidden.

## Setup

1. **Create a project** at [supabase.com](https://supabase.com/dashboard) on the free plan. Pick a region close to you and keep the database password somewhere safe, the app does not need it.
2. **Create the table and its rules.** In the project open **SQL Editor**, paste all of [`supabase/schema.sql`](../supabase/schema.sql) and run it.
3. **Register the app with GitHub.** In GitHub open **Settings > Developer settings > OAuth Apps > New OAuth App**.
   - Homepage URL: `https://hazell-lab.github.io/haz-focus/`
   - Authorization callback URL: `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
4. **Turn on GitHub in Supabase.** Under **Authentication > Sign In / Providers > GitHub**, enter the client ID and client secret from step 3. The secret only belongs there, never in this repository.
5. **Allow the app's addresses.** Under **Authentication > URL Configuration** set the site URL to `https://hazell-lab.github.io/haz-focus/` and add `http://127.0.0.1:4173/` as a redirect URL for local work.
6. **Connect the app.** Put the project URL (without a slash at the end) and the **publishable** key (`sb_publishable_...`, under **Settings > API Keys**) in [`js/cloud-config.js`](../js/cloud-config.js). Both are made to be public. Never use the secret key here.

If signing in fails with `bad_oauth_state`, the GitHub page was open for too long. Start again from the app.

## How it works

- **Saved here first.** Every change goes to the browser straight away, as before. Sync compares that with what was last sent and sends only the difference, so it also works after being offline.
- **The newest change wins**, per task. The database decides this, so two devices always end up the same. A device whose clock runs ahead does not win forever.
- **Deleting** a task empties its record in the account and keeps only a marker, so other devices know to remove it.
- **Sample tasks** are not sent until they are changed.
- **Not synced:** the theme, filters, a running timer and the notification setting, because these belong to one device.

## Safety

- Row level security lets people read and change only their own records. The rules are tested against a real Postgres in `tests/sync.spec.js`.
- Sign in uses GitHub with PKCE, so the app never sees a password.
- A person can have 20,000 records of at most 20 kB each.
- **Delete account** in settings removes the account and everything in it.
- The sign in is kept in `localStorage`, which all sites on the same `github.io` address share. Only publish pages there that you trust.

## Limits of the free plan

Checked in December 2026 on the [Supabase billing page](https://supabase.com/docs/guides/platform/billing-on-supabase): two active projects, 500 MB of database per project and 50,000 people a month. A project is paused after a week without use and can be started again in the dashboard. The app keeps working while it is paused and syncs once it is back.

Email sign in is left out because the [built-in email service](https://supabase.com/docs/guides/auth/auth-smtp) only sends to members of the project's team.
