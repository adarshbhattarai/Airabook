# Self Update Workflow

Use this workflow to refresh frontend context after meaningful changes.

## What To Refresh
Run:

```bash
scripts/refresh_frontend_context.sh
```

This updates:
- `generated/frontend-context-report.md`, a local report ignored by Git. Its frontend paths are relative to the repository root.
- `$HOME/.codex/memories/airabook-frontend.md`, a local memory file. Override its path with `CODEX_FE_MEMORY_FILE`.

The script looks for the Spring checkout at `../Agent` by default. Set `AIRA_BACKEND_ROOT` if yours lives elsewhere. A relative override is resolved from the frontend repository root.

## When To Run It
Run the refresh after changes to:
- routes or screens
- browser service/API contracts
- runtime config or environment behavior
- Firebase Functions
- Genkit/AI or streaming behavior
- cross-repo frontend/backend integration
- major docs or package structure

## What It Captures
- current branch and HEAD
- current working tree status
- recent commits
- frontend repo identity
- backend repo location
- stable files to read first

## Cross-Repo Rule
If a change depends on the Spring backend, update the relevant frontend docs with the backend files or API routes involved.
