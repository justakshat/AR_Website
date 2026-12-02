# AR Scan Web

This is a standalone Next.js App Router web application, using TypeScript and Bun. It has no Expo or React Native dependency.

- Keep the client flow minimal: QR opens the photo scanner, then recognized photos play their mapped videos.
- Keep creator management at `/admin`; do not add creator navigation to client pages.
- Keep camera capture on the device and stop camera tracks when scanning ends or the page is hidden.
- Store hosted uploads and mappings in private Vercel Blob storage. Authorize admin writes and issue scoped, expiring asset reads.
- Never commit real environment values, `.vercel/`, `.data/`, customer media, or generated QR exports.
- Use Bun with the committed `bun.lock`. Run `bun run lint`, `bun run typecheck`, `bun test`, and `bun run build` before completing code changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
