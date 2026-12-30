# Airabook Frontend — CLAUDE.md

## Project Identity
React 18 + Vite frontend for Airabook. Owns browser UI, Firebase Hosting config, Firestore/Storage rules, and Firebase Cloud Functions. The Spring Boot + Spring AI Alibaba backend lives in the sibling repo `Agent/Agent/`.

When a feature crosses both repos, inspect both before changing behavior.

## Product Vision — What We're Building
**Voice-first, AI-controlled book creation:**
1. **Voice control** — mic button triggers WebSocket to Spring backend (`/ws/voice`); user speaks commands to navigate, create, and edit book content
2. **Voice-to-Manim** — user describes a visualization; AI generates Manim code, renders it server-side, embeds video in the book page
3. UI role: capture audio (PCM), stream to backend, receive TTS audio back + structured page/event updates, render HITL approval prompts for destructive actions

**Active branch: `dev-video-flow`** (checkout before touching any video/movies work)
Video/movies files: `src/pages/Movies.jsx`, `src/services/videoJobsService.js`, changes in `src/App.jsx`, `src/components/PageEditor/index.jsx`, `src/config/serviceEndpoints.js`, `src/layouts/frame/Sidebar.jsx`

**Future idea (not yet started):** Backend-driven UI execution by voice — user speaks and the backend literally drives the frontend UI actions (browser automation / event replay from voice commands). Needs design/verification pass before implementation.

## Commands

```bash
# Local dev (emulators + frontend)
npm run emulators:local        # Terminal 1: Firebase emulators + Stripe listener
npm run local                  # Terminal 2: Vite on http://localhost:5173

# Real dev environment (no emulators)
npm run dev

# Build for environments
npm run build:dev | build:qa | build:go | build:prod

# Deploy
npm run deploy:dev | deploy:qa | deploy:go | deploy:prod

# Auth sanity check
npm run test:auth

# Stripe webhook local setup
npm run stripe:setup

# Seed emulator data
npm run seed:data
```

## Architecture

```
src/
  App.jsx                    # Route tree + auth shell
  main.jsx                   # React entrypoint
  config/
    runtimeConfig.js         # Env-driven runtime config
    serviceEndpoints.js      # Spring endpoint mapping
  services/
    ApiService.js            # Authenticated browser → backend calls
  components/                # Shared UI widgets, chat, planner, editor, nav
  pages/                     # Route screens (books, dashboard, media, notes, admin)
  context/                   # Auth + theme providers
  lib/                       # Firebase init, streaming helpers, validation

functions/
  index.js                   # All exported Firebase functions
  airabookaiStream.js        # AI streaming function path
  agents/agentServices.js    # Server-side agent helper layer
  flows/                     # Genkit flow definitions
  payments/                  # Stripe billing, credit wallet, webhooks
  services/                  # Server-side domain helpers
  tools/                     # Function-side tool modules

plugins/
  visual-editor/             # Vite plugins for inline visual editing
  vite-plugin-iframe-route-restoration.js
```

## Cross-Repo Boundary
- **This repo**: React UI, Firebase client SDK, Firebase Functions, Genkit flows, Stripe
- **Agent/Agent**: Spring Boot REST/WebSocket, Spring AI planner/chat/voice, Java tools

Frontend Spring integration points: `src/config/serviceEndpoints.js` + `src/services/ApiService.js`

## Firebase Security Rules
- `books` root doc creation is **server-authoritative** (via Admin SDK in functions). Only `isPublic` toggle is client-writable by owner.
- `albums` docs are server-authoritative for create/update/delete; client reads follow access rules.
- `storage.rules` gates raw file writes separately from Firestore. Always trace both when touching uploads.

## Secrets Needed to Run Locally (Linux)

**Frontend Vite env** — create `.env.local` (gitignored):
```bash
# Firebase project config (get from Firebase console → Project settings)
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=airabook-dev
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...

# Spring backend URL (local dev)
VITE_SPRING_API_URL=http://localhost:8080

# Stripe publishable key (for payment UI)
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

**Firebase Functions env** — create `functions/.env` (gitignored):
```bash
# For non-emulator dev only — emulator mode needs none of these
GOOGLE_APPLICATION_CREDENTIALS=/home/adarshbhattarai/.firebase-keys/airabook-dev-key.json
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
OPENAI_API_KEY=sk-...
```

**Emulator-only dev** — no secrets needed. `npm run emulators:local && npm run local` works offline.
Stripe CLI required for `emulators:local`: `stripe listen --forward-to localhost:5001/...`

## Key Environment Files
- `.env.local` / `.env.development` / `.env.production` — Vite env files (never commit)
- `functions/.env` — Firebase Functions env (never commit)
- Firebase projects: `local`, `dev`, `dev2`, `qa`, `go`, `prod`

## Testing

**Always write tests alongside new features. Never mark a feature complete without tests.**

E2E tests use Playwright. All test files live in `e2e/` with `.spec.mjs` extension.

```bash
# Run all e2e tests (needs PLAYWRIGHT_EMAIL + PLAYWRIGHT_PASSWORD)
PLAYWRIGHT_EMAIL=claude@airabook.dev PLAYWRIGHT_PASSWORD=ClaudeAirabook2024 npx playwright test

# Run a single test file
npx playwright test e2e/manim-video-dialog.spec.mjs

# Run with UI
npx playwright test --ui
```

**Test conventions:**
- Use `data-testid` attributes on all interactive elements (dialogs, buttons, inputs)
- Use `test.skip(!email || !password, ...)` guard for any test requiring auth
- Use `test.skip(!(await element.count()), ...)` for smoke tests that need data
- All dialog components must have `data-testid` on: dialog root, key inputs, confirm/cancel buttons

**Existing test files:**
- `e2e/home.spec.mjs` — home page chat box, links, tour, themes and phone layout; the signed-in part needs the emulators
- `e2e/movies.spec.mjs` — Movies workspace smoke tests
- `e2e/manim-video-dialog.spec.mjs` — Manim video prompt dialog
- `e2e/book-to-video.spec.mjs` — Create video dialog, plan approval, timeline, editing single parts, sound, kept versions and finished video, with the Spring movies API mocked
- `e2e/movie-from-idea.spec.mjs` — a movie made from an idea without a book: the dialog, where it is listed, and its deletion (emulators and Functions required)
- `e2e/clip-generation.spec.mjs` — Full stack Manim render pipeline (requires Spring + Manim Docker running)
- `e2e/publish.spec.mjs` — publish, the public tabs of Books and Movies, public page, security rules and removal on the emulators (Functions required)
- `e2e/admin-usage.spec.mjs` — admin usage and cost page with its API mocked (`npx playwright test --config playwright.operations.config.mjs`)
- `e2e/ui-parts.spec.mjs` — shared buttons, inputs, tabs, badge and checkbox, with a contrast check in all three themes (operations config, no server data needed)
- `e2e/library-pagination.spec.mjs` — paged Books and Movies libraries and their public tabs, through the real Firestore rules (emulators required)
- `e2e/search-palette.spec.mjs` — Ctrl/Cmd+K search, its pages, actions and books (emulators required)
- `e2e/book-delete-undo.spec.mjs` — hiding a book, Undo and the seven seconds before it is deleted (emulators required)
- `e2e/focus-mode.spec.mjs` — focus mode in the editor on normal, A4 and scrapbook pages (emulators required)
- `e2e/book-delete-cleanup.spec.mjs` / `e2e/book-delete-preview.spec.mjs` — book deletion cleanup on the emulators (Functions required) and the delete dialog

**E2E gotchas:**
- Auth emulator user is **volatile** — recreate after every emulator restart: `node functions/create_emulator_user.mjs` (UID: `DBSLzo0d4xSO6BC1aVC7X9bywEbr`, email: `claude@airabook.dev`, password: `ClaudeAirabook2024`)
- Avoid `!` in `PLAYWRIGHT_PASSWORD` — bash backslash-escapes it even in single quotes, causing `auth/wrong-password`
- Run tests from `Airabook/Airabook/` directory

## Code Conventions
- Use `@/` path alias instead of deep relative imports
- Keep privileged logic and secrets in `functions/`, never in `src/`
- After meaningful changes, run `scripts/refresh_frontend_context.sh`
- **UI button consistency**: Never add inline color/background overrides (e.g. `bg-white`, `border-gray-100`) to buttons. Rely on the shadcn `variant` prop (`outline`, `secondary`, `appSuccess`, etc.) so buttons respect the app's dark theme. If a button looks wrong, fix the variant — don't patch it with Tailwind background classes.

## Media and File Lifecycle (read before touching uploads, media, imports or deletion)
Media and files are written and deleted from several places, so a change in one place can leave orphans or double-count storage:
- Writers: client uploads to `{uid}/{bookId}/{chapterId}/{pageId}/media/...` and `{uid}/{bookId}/_album_/...`; `onMediaUpload` files them into `albums/{bookId}` and charges `quotaCounters.storageBytesUsed` to the book owner; `generateImage`; Spring video clips (`{uid}/{bookId}/.../media/video/` and `renders/{bookId}/`); Spring page narration and music (`{uid}/books/{bookId}/...`); Spring My files (`account-files/...`, Postgres `account_file`, pgvector) and PDF imports (`file_import_receipts`, `account_file_execution`).
- Deleters: `onMediaDelete`, `deleteMediaAsset`, `deleteAlbumAssets`, and book deletion: `onBookDeleted` -> `functions/services/bookDeletionCleanup.js` (album, Storage prefixes, published copies, storage refund recorded on `bookDeletions/{bookId}.storageRelease`, leftover subcollections) -> Spring `BookDeletionCleanupWorker` (imports, references, My files source, pgvector, receipts).
- Everything under `renders/{bookId}/` (clips, movie narration, finished movies) is charged to the book owner's `quotaCounters.storageBytesUsed` by `onRenderFileSaved` and given back by `onRenderFileDeleted` (`functions/services/renderStorage.js`). `renderFiles/{hash}` remembers what each file was charged, so do not refund these files anywhere else.
- A movie made from an idea has no book for the user, but a hidden one: `books/movie_{id}` with `kind: 'MOVIE'` and `movieId`, written by Spring (`docs/BOOK_TO_VIDEO.md`, "Without a book"). Only the Movie library lists it; leave it out of any new list of books. It is not in `accessibleBookIds` and never counted towards the plan's books, so `onBookDeleted` does not lower that counter. Deleting the movie deletes this book, through the same cleanup.
- Publishing: `functions/services/publicationService.js` is the only writer of `publications/{book|movie}_{bookId}` (a public copy, with pages or clips under `versions/{versionId}/parts`) and of `books/{id}.published`. Media is linked, not copied, so it goes with the book. Never publish by setting `isPublic`: that opens the live private book to every signed-in user.
- Rule (Adarsh): deleting a book deletes everything made for it. A My files file is deleted only when it was created for that book and nothing else uses it; otherwise only its links go.
- When you add a new place that writes media or files for a book, add it to the book-deletion cleanup and to `e2e/book-delete-cleanup.spec.mjs` in the same change.

## Important Non-Obvious Things
- `npm run local` = `npm run start` = Vite in `localemulator` mode (points to Firebase emulators at localhost:4000)
- `npm run emulators:local` wraps `scripts/start-emulators-with-stripe.sh` which also starts a Stripe CLI webhook listener — you need Stripe CLI installed
- Emulator UI: http://localhost:4000 — no service account key needed for emulator-only dev
- Firebase Function exports must be registered in `functions/index.js`; unused/deprecated Genkit edges are commented out there
- `src/config/runtimeConfig.js` is the single source of truth for which backend endpoints are active per environment

## Request Flow Patterns

**Firebase-native**: UI event → Firebase SDK/function call → Firestore update → UI refresh via hooks

**Spring-backed**: UI event → `serviceEndpoints.js` → `ApiService.js` → Spring Boot → response/stream → UI

**Cross-repo AI**: UI prompt → Firebase Function or direct Spring call → Spring planner/chat/voice → stream → UI renders cards
