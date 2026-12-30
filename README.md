# SOHAUM

SOHAUM is a personal research workspace with a public archive and a private PDF library. It uses React, TypeScript, Vite, PDF.js and Supabase. Hash routing supports static GitHub Pages hosting.

## Getting started

1. Install Node.js 22.13 or newer. If PowerShell cannot find `node`, install Node.js from its official distribution and reopen PowerShell, then check `node --version` and `npm --version`.
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key.
4. Follow the [Supabase setup and deployment guide](docs/deployment.md), including both SQL migrations.
5. Run `npm run dev` and open the URL printed by Vite.

## Using the workspace

Sign in with the manually provisioned administrator account. The Library accepts individual or multiple PDFs through file selection or drag and drop. Uploads show progress, detect duplicates by file hash and can resume after a network interruption. Edit document metadata, assign collections and change reading status from the document list.

Open a document to read it in PDF.js. Page navigation, zoom, fit controls, full screen, search, themes, bookmarks and notes are available in the reader. Text mode reflows selectable text and retains the original page reference. Scanned pages remain readable in PDF mode. OCR is not included.

Progress, bookmarks, notes and metadata are stored in Supabase. A pending progress update is retained locally and retried when the reader reconnects. The original PDF stays in private Storage. Research and Writing retain the public archive and show private or ongoing entries to the administrator.

## Commands

- `npm run dev` starts Vite.
- `npm run build` type-checks and builds `dist`.
- `npm run preview` serves the production build.
- `npm test` runs model and PostgreSQL security regression tests.
- `npm run test:preview` opens a loopback-only integration preview with an isolated mock backend and a test PDF. It uses a temporary local directory and never connects to your Supabase project.

## Project structure

- `src/library/` contains the private library, reader, notes and upload logic.
- `src/` also contains the public archive and administrator content manager.
- `supabase/migrations/` contains the exact SQL for the archive and additive library setup.
- `.github/workflows/deploy.yml` builds and deploys GitHub Pages.
- `docs/deployment.md` covers provisioning, storage limits and verification.

Public research and essays require published status and public visibility. Public media is accessible to anyone with its URL. Library PDFs are always private and are opened using short-lived signed URLs. The existing public archive and its storage remain separate from the library.

Public registration must remain disabled. Administrator access comes from a protected `profiles` row provisioned in Supabase. The frontend uses only the publishable key and the signed-in user's session. No Edge Function or service-role key is needed in the frontend.
