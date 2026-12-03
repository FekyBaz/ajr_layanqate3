# أجر لا ينقطع — Ajr La Yanqati

Arabic-first community project for submitting and reviewing **dhikr, dua, ayah, and hadith** content.

The application deploys to **Vercel Functions + Supabase**. Netlify configuration remains temporarily available as a rollback path until the Vercel production deployment is validated; both runtimes use the same canonical handlers.

> **Open-source note:** The source code is licensed under the MIT License. Third-party content and assets may have separate licenses; see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

## Features

- RTL Arabic-first interface
- Public content submission flow
- Admin review workflow
- Duplicate detection using SHA-256 hashes
- Input sanitization and validation
- Rate limiting
- Admin API-key protection
- CORS and security headers
- Health-check endpoint
- Privacy-conscious custom analytics
- Optional Google Analytics 4 integration
- Ongoing-charity/memory pages with crawler-specific Open Graph metadata

## Architecture

```
Browser
  |
  +-- Static HTML/CSS/JS
  |
  +-- /api/*
        |
        v
    Vercel Node.js Functions
        |
        v
      Supabase
```

Main application areas:

- `api/` — Vercel entry points; `api/migrations/` holds SQL migrations that are never published
- `server/functions/` — platform-neutral handler logic shared by the Vercel and Netlify adapters
- `server/vercel-adapter.js` — maps Node.js requests to the existing handler contract; also secures scheduled invocations
- `server/vercel-router.js` — dispatches all `/api/*` paths from one function
- `vercel.json` — build output, function layout, clean-page rewrites, security/cache headers, and cron schedules
- `scripts/build-public.cjs` — explicit public-file allowlist that produces `dist/`
- `lib/`, `components/`, `pages/` — browser-side utilities and UI code
- `netlify.toml` and `netlify/functions/` — temporary fallback during migration; to be removed after Vercel is verified and the domain cutover is complete

## Local development

### Requirements

- Node.js 22 (see `.nvmrc` and `package.json#engines`)
- npm
- A Supabase project

Install dependencies:

```bash
npm install
```

Create a local environment file from the example:

```powershell
Copy-Item api/.env.example .env
```

Fill in your own Supabase credentials and a locally generated admin secret. Do not use production secret keys for a local or preview environment unless you intentionally accept the risk. Apply the required SQL migrations to a development/staging database, then run:

```bash
npm run dev
```

The Vercel CLI runs the project at its local development URL. Use `npm run dev:netlify` to exercise the Netlify fallback instead.

Run the project checks before opening a pull request:

```bash
npm test
npm run lint
npm run lint:css
npm run build
npm run guard:migrations
npm run guard:routes
npm run guard:vercel
```

## Environment variables

Never commit real values. `RUNTIME_DEPLOYMENT_ORIGINS` accepts comma-separated exact deployment origins when your runtime does not supply deployment URLs automatically. Vercel's `VERCEL_URL`, `VERCEL_BRANCH_URL`, and `VERCEL_PROJECT_PRODUCTION_URL` are normalized at the configuration boundary when present; CORS never uses a wildcard for every `vercel.app` site.

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Current low-privilege Supabase key for RLS-scoped reads |
| `SUPABASE_SECRET_KEY` | Current server-only Supabase key; bypasses RLS and must never reach the browser |
| `ADMIN_API_KEY` | Protects admin API endpoints |
| `FRONTEND_URL` | Primary frontend origin |
| `ALLOWED_ORIGINS` | Optional comma-separated extra browser origins |
| `RUNTIME_DEPLOYMENT_ORIGINS` | Exact deployment origins for runtimes without automatic deployment URL variables |
| `CRON_SECRET` | Required to authenticate Vercel scheduled routes |
| `RATE_LIMIT_*` | Rate-limit configuration |
| `MEMORY_RATE_LIMIT_*` | Memory/submission rate limits |
| `IP_SALT` | Salt used for IP-derived identifiers |
| `GA_MEASUREMENT_ID` | Optional GA4 measurement ID |
| `GA4_PROPERTY_ID`, Google credentials | Optional server-side GA4 dashboard |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Optional admin notifications |

The backend accepts only the new `sb_publishable_...` and `sb_secret_...` key formats; it does not fall back to the retired legacy environment variables.

See [api/.env.example](./api/.env.example) for placeholders.

## Database

The repository contains SQL migrations used by the application. Review them before applying them to a production Supabase project. Do not copy credentials, project URLs, or private data into migration files.

## Deployment

Import the repository into Vercel and connect the `main` branch. `vercel.json` builds the allowlisted `dist/` output and deploys three functions. Configure the required environment variables for Preview and Production, preferably validating against a staging Supabase project first. Verify the public and administrative flows before assigning the production domain or removing the temporary Netlify fallback.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the project-specific deployment checklist, Cron configuration, and rollback path.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/submit` | Submit content |
| GET | `/api/admin/pending` | List pending submissions |
| POST | `/api/admin/approve` | Approve a submission |
| POST | `/api/admin/reject` | Reject a submission |
| GET | `/api/admin/stats` | Submission statistics |
| GET | `/api/health` | Health check |
| GET | `/api/community/submissions` | Public community submissions |
| GET | `/api/public/submissions` | Open read-only JSON export for external platforms & extensions |
| POST | `/api/public/views` | Batched extension view counter |
| POST | `/api/analytics` | Privacy-conscious analytics ingestion |

Admin endpoints require the configured admin authorization mechanism. See [docs/PUBLIC_API.md](./docs/PUBLIC_API.md) for the public API contract and [docs/CONTENT_PROVENANCE_AND_REVIEW.md](./docs/CONTENT_PROVENANCE_AND_REVIEW.md) for content provenance, moderation workflow, and redistribution terms.

## Privacy and analytics

Before deploying a public instance, review the data actually collected by the current version, configure analytics according to applicable privacy requirements, avoid collecting unnecessary personal data, keep production credentials outside the repository, and review retention and cleanup jobs.

## Security

Security-sensitive material is intentionally excluded from the example configuration. If you discover a vulnerability, **do not open a public issue**. Follow [SECURITY.md](./SECURITY.md).

## Roadmap and contributing

See [ROADMAP.md](./ROADMAP.md) for planned work. Read [CONTRIBUTING.md](./CONTRIBUTING.md) before contributing.

## License

The original source code is available under the [MIT License](./LICENSE). The MIT license does **not** automatically grant permission to redistribute third-party content, media, fonts, datasets, or religious source material that may be included in or referenced by the project.

---

**أجر لا ينقطع • Open Source**
