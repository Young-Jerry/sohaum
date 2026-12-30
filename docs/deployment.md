# Setup and deployment

## 1. Create the Supabase project

Create a project in Supabase. In **Project Settings → API**, copy the project URL and publishable key. Put them in `.env.local` as shown in `.env.example`. A legacy anon key can also be used as the public key. Keep the service-role and secret keys on the server.

For a fresh project, apply `supabase/migrations/202612270001_archive.sql` once using the SQL editor, or link the Supabase CLI and run `supabase db push`. The migration creates tables, RLS policies, the two buckets and the private draft. Review existing policies before applying it to an existing project. Do not rerun it on a database where it has already been applied.

Then run [202612270002_personal_library.sql](../supabase/migrations/202612270002_personal_library.sql) once in the SQL editor. This additive migration creates the private library tables, owner-scoped RLS policies, progress functions and the private `personal-library` bucket. It requires the archive migration first. For a database with the archive migration already applied, run only the new migration. When using the CLI, ensure the migration history matches the database before running `supabase db push`.

In **Storage → Settings**, check the project-wide file upload limit and your plan's storage and transfer quotas. Set an appropriate limit for your largest PDFs. The library has no application-level file size cap, and uploads use resumable TUS chunks. Supabase's project and plan limits still apply. Keep `personal-library` private and its MIME type restricted to PDF. The existing archive buckets and policies remain unchanged.

The original migration also includes legacy membership functions restricted to the service role. The current app does not call them. No Edge Function is required for deployment, and existing tables and policies can remain in place.

## 2. Provision the single administrator

In **Authentication → Users**, create the intended user with a strong password and confirm the email using the dashboard. Disable public user sign-ups in **Authentication → Providers → Email** or the corresponding Auth configuration. Keep email/password sign-in enabled and disable anonymous sign-ins.

In the SQL editor, replace the email below with the exact confirmed account email and run the statement once.

```sql
insert into public.profiles (id, email, account_created_at)
select id, email, created_at
from auth.users
where lower(email) = lower('REPLACE_WITH_ADMIN_EMAIL')
  and email_confirmed_at is not null
on conflict (id) do nothing;
```

Confirm that exactly the intended account is listed with `select id, email, created_at from public.profiles;`. Profile rows grant administrator access under the existing RLS policies. If migrating from a multi-administrator deployment, review all existing profile rows and revoke any unintended access through the privileged SQL editor after verifying the account IDs. The app does not enforce a one-row limit in the database.

If the old `admin-management` Edge Function was previously deployed, remove that deployment in the Supabase dashboard so its privileged invitation endpoint is no longer available. Removing the local source does not undeploy it. No function deployment is needed for this version.

To recover access, use the Auth dashboard and the same controlled profile provisioning procedure after verifying the account. Never expose profile provisioning through the browser.

## 3. Configure Auth email and redirects

In **Authentication → URL Configuration**, set the Site URL to the deployed frontend base URL. Add the exact password recovery redirect URLs used by the app to the allow list. For example

- `http://localhost:5173/?recover=1` for local testing.
- `https://YOUR_USER.github.io/YOUR_REPO/?recover=1` for GitHub Pages.
- `https://sohaum.com.np/?recover=1` for the custom domain.

If using an allow-list glob, restrict it to your own origins and paths. Keep the default recovery email template using the Supabase confirmation URL. Configure a reliable SMTP provider for production and check email rate limits. The login page provides password recovery.

## 4. Deploy to GitHub Pages

Create a GitHub repository and push this project, including `package-lock.json`. In **Settings → Pages**, choose **GitHub Actions** as the source. In **Settings → Secrets and variables → Actions → Variables**, add

- `VITE_SUPABASE_URL` with the project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` with the publishable key.
- Optional `PAGES_BASE` with the deployment base path.

The workflow defaults to `/REPOSITORY_NAME/` for a project site. For a user site or custom domain, set `PAGES_BASE` to `/`. Push to `main` or run the workflow manually. Vite embeds these public settings at build time, so redeploy after changing them. The built site is static and calls Supabase directly.

If the site is blank and the served HTML references `/src/main.tsx`, check the Pages source first. Publishing from a branch serves the uncompiled source. Select **GitHub Actions** in Settings → Pages, then run **Deploy SOHAUM to GitHub Pages** from the Actions tab. Confirm both the build and deploy jobs succeed and open the deployment URL shown by the deploy job. The workflow now checks the built entry and renders the homepage in headless Chrome before publishing.

## 5. Connect sohaum.com.np

Verify domain ownership in GitHub first. Add `sohaum.com.np` under **Settings → Pages → Custom domain**, then configure DNS at your registrar. For an apex domain, GitHub documents these A records

```text
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

Check [GitHub's current domain instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) before changing DNS. If using `www`, add a CNAME to `YOUR_USER.github.io` and configure the corresponding domain settings. Remove conflicting records only after checking their purpose. Wait for DNS verification and enable **Enforce HTTPS**. Set `PAGES_BASE=/`, update Auth redirects, then redeploy. GitHub may redirect the original project URL to the custom domain after domain configuration.

## 6. Verify the deployment

- Open the home page, each navigation route and a refreshed hash URL on desktop and mobile.
- Sign in as the administrator. Create a private draft, publish a public test entry, and verify visibility in a signed-out browser.
- Upload a private PDF and a public image. Confirm private files are inaccessible without administrator access and the public image is available.
- Check that a signed-out client cannot read drafts or private files, write content, or change profile membership.
- Confirm public sign-ups are disabled in Supabase Auth and password recovery returns to the app.
- Sign in, add a PDF in Library, refresh, and open it from another signed-in device. Check page navigation, zoom, search, text mode on a selectable PDF, bookmarks and notes. Navigate to a page, close the reader and confirm it resumes there.
- Test multiple uploads, duplicate detection and a network interruption. Retry the interrupted upload with the same file in the same browser. The TUS client reuses its saved upload location when available.
- In a signed-out browser and with an authenticated account without a profile, verify that library tables and private Storage objects cannot be read or written and that signed URLs cannot be generated. Verify that another administrator cannot read an owner's library.
- Check narrow screens and the GitHub Pages project URL. PDF.js worker, font, character map and decoder resources are included in the static build.

The included automated tests cover model behavior and database policies using a local PostgreSQL test environment. Live checks require your Supabase project and email delivery. Back up the database and storage separately. Deleting a library document permanently removes its progress, bookmarks and linked notes. If storage cleanup fails after metadata deletion, remove the reported orphan in Supabase Storage. The separate archive file manager retains its existing reference checks.
