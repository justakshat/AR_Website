# AR Scan Web

A standalone Next.js app for Vercel. Clients open the site, allow camera access, scan their printed photograph, and watch its video.

- **Live Production:** https://ar-scan-web.vercel.app
- **Admin Studio:** https://ar-scan-web.vercel.app/admin

The client opens directly in the public scanner at `/`. Photo/video uploads and experience management are available in the password-protected creator studio at `/admin`.

## Stack

- Next.js 16.4.6, React 19.2.6, TypeScript, and Bun.
- MindAR 1.2.5 for recognizing the specific uploaded photograph.
- Supabase (`public.experiences` table + private `ar-assets` Storage bucket) for photos, recognition targets, videos, and experience mappings (with local `.data/` fallback in development).
- Signed admin sessions and short-lived, single-asset media links.

## Run locally

Install Bun and use a standard Node.js 22+ runtime, then run these commands from this repository's root:

```sh
bun install --frozen-lockfile
cp .env.example .env.local
```

Fill in `ADMIN_PASSWORD` and `SESSION_SECRET` in `.env.local`. Use a unique password of at least 12 characters and a random secret of at least 32 characters.

```sh
bun run dev
```

Open [the local studio](http://127.0.0.1:3000/admin), sign in, and create an experience. Upload a sharp JPG/PNG/WebP photograph and an MP4 video. The studio prepares its recognition target and generates a QR link.

Without a Blob token, development uploads and mappings are saved in the ignored `.data/` directory. QR links using localhost work only on that computer. Use a deployed HTTPS origin for testing from a phone.

If a packaged desktop Node runtime on macOS rejects Next.js's native SWC module, run `bun run --bun dev` and `bun run --bun build` instead.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Required studio password; keep it secret. |
| `SESSION_SECRET` | Required random admin-session signing secret; keep it secret. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL for hosted database and storage. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` secret key for server-side database and storage access. |
| `BLOB_READ_WRITE_TOKEN` | Optional fallback for private Vercel Blob storage if Supabase is not configured. |
| `NEXT_PUBLIC_SITE_URL` | Optional stable production origin used when generating QR links. |
| `DEFAULT_EXPERIENCE_ID` | Optional experience ID opened directly at `/`. Individual `/e/<id>` QR links remain independent. |

The repository contains only blank placeholders in `.env.example`. Real credentials and customer uploads are intentionally excluded.

## Deploy on Vercel

1. Push this repository to GitHub, GitLab, or Bitbucket, then import it into Vercel.
2. Select **Next.js** and **Root Directory = `.`**. This is the web app's root; there is no nested `webar` folder.
3. Create a **private** Vercel Blob store and connect it to the project.
4. Configure `ADMIN_PASSWORD` and `SESSION_SECRET` as sensitive production environment variables. Use strong, unique values. Keep preview and production credentials separate if enabling the studio in preview deployments.
5. Deploy and open `/admin` to create experiences and download production QR codes.
6. Set `NEXT_PUBLIC_SITE_URL` to the stable production domain before printing codes. Set `DEFAULT_EXPERIENCE_ID` if `/` should open a particular scanner automatically.

Alternatively, deploy with the CLI from the repository root:

```sh
bunx vercel login
bunx vercel link
bunx vercel --prod
```

To keep the existing deployment and customer data, link this repository to the existing `ar-scan-memories` Vercel project and retain its environment variables and private Blob store. When connecting the new Git repository to that project, set its Root Directory to `.`. A fresh project/store starts with an empty collection; media and mappings live in Blob rather than in Git.

Phone visitors need access to the production URL without a Vercel account. Check production Deployment Protection before distributing QR codes.

## How it works

1. An administrator uploads a photograph and its video in `/admin`.
2. The browser compiles the photograph into a MindAR recognition target.
3. Supabase (or local `.data/` in development) persists the files in private storage (`ar-assets`) and saves the mapping in `public.experiences` under a random experience ID.
4. Opening `/e/<id>` (or `/` when `DEFAULT_EXPERIENCE_ID` is set) requests camera access automatically.
5. When the photograph matches, camera processing stops and the video plays across the viewport (with a blurred photo backdrop on desktop). Removing the photograph does not stop playback.
6. The client can enable sound or scan again. In `/admin`, creators can edit, pause/activate, or delete experiences.

This recognizes the exact uploaded photograph, not any photograph of the same person. Browser permission and media-playback policies can require a tap or retry, and sound starts muted until enabled.

MP4 uploads use authenticated direct multipart uploads, bypassing Vercel Function request-body limits. Photos, targets, and mappings stay private. Anyone holding an active experience's unguessable QR link can view it. Individual read URLs expire after 15 minutes; already issued URLs remain usable until expiry after pausing an experience.

## Project layout

```text
app/                  Next.js routes and API handlers
components/           Scanner, fullscreen player controls, and creator studio
lib/                  Authentication, storage, asset validation, and image compiler
public/vendor/        Pinned MindAR runtime, required chunks, and license
tests/                Camera lifecycle and security regression tests
.env.example          Environment variable names, without credentials
bun.lock              Reproducible dependency versions
vercel.json           Next.js hosting and Mumbai function region
```

No separate database is required for this version: immutable JSON revisions in private Blob hold the mappings. Large collections should use an indexed database, and production operations should clean up abandoned uploads.

## Checks

```sh
bun run lint
bun run typecheck
bun test
bun run build
```

Tests cover automatic camera startup, duplicate-start prevention, recognition-to-video switching, late permission grants, permission denial/retry, backgrounding, browser-page-cache restoration, session tampering, cross-origin writes, and asset URL/path validation. Tests mock camera and recognition hardware. Verify real recognition and playback on physical iPhone Safari and Android Chrome before client rollout.

## Push this repository

The exported folder is an independent Git repository on `codex/standalone-web`, with an initial commit and no remote. Create an empty remote repository, then run:

```sh
git remote add origin YOUR_REPOSITORY_URL
git push -u origin HEAD
```

Dependencies, build output, deployment bindings, credentials, and customer media are ignored. Uploaded files remain in the connected private Blob store.

## Licenses

The original project's MIT license is preserved in `LICENSE`. Vendored dependencies retain their license notices; MindAR's license is in `public/vendor/MindAR-LICENSE.txt`.
