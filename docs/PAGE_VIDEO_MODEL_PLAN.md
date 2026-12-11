# Page video models and backend rollout

The page video modal loads its model choices from Spring and submits the selected renderer, an optional planning model, and an editable instruction. Spring owns provider selection, permission checks, billing, and job state. The existing clip list and player keep reading the completed preview from `books/{bookId}/movieJobs/{jobId}`.

The renderer picker shows Google Veo as unavailable when the connected Spring server omits `veo` from `GET /api/v1/videos/models`. To make it selectable, use a Spring environment with `AIRABOOK_VIDEO_MODELS=manim,veo`, Veo and Cloud Tasks settings, and Google credentials. See the Spring repository's `docs/PAGE_VIDEO_ROLLOUT.md` for the full configuration.

The current backend already has `GET /api/v1/videos/models`, the `model` field on `POST /api/v1/videos/page-clips`, and a Firestore job field for the model. The catalog currently accepts only `manim` and the draft and render workflow dispatches through an in-process future. The steps below extend that flow to external providers and durable background work.

## Model catalog and credentials

- Bind ordered, comma-separated aliases with Spring configuration, starting with `app.video.available-models=${AIRABOOK_VIDEO_MODELS:manim}` and `app.video.available-planning-models=${AIRABOOK_VIDEO_PLANNING_MODELS:}`. A rollout could use `AIRABOOK_VIDEO_MODELS=manim,veo` and `AIRABOOK_VIDEO_PLANNING_MODELS=gpt-6-luna,claude-sonnet`.
- Register each alias in Spring with its label, kind, adapter, provider model ID, preset support, and supported options. Keep provider model IDs configurable independently of the public aliases. Validate unknown aliases at startup. Expose an alias only once its adapter is installed and the deployment has the required credential and configuration. Report missing provider configuration in server logs without logging credentials.
- Reuse deployment secrets and Spring provider configuration. Use the existing OpenAI credential binding for Luna, a server-side Anthropic credential for the configured Claude model, and Google application default credentials with the configured project and region for Veo. Keep credentials out of browser configuration, Firestore, and queue payloads.
- Veo renders video. GPT‑6 Luna and Claude can summarize the source, make a storyboard, and produce a renderer prompt. Manim renders programmatic diagrams and movement using the existing runner. The **Summarize as a video** preset prefers a configured video provider such as Veo and falls back to Manim when that is the only compatible choice. **Animate shapes** selects Manim. [Google Veo](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text) · [GPT‑6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) · [Claude models](https://platform.claude.com/docs/en/models/overview)

## Public API

Keep the authenticated `GET /api/v1/videos/models` response as a string list for existing clients. With `?details=true`, return model definitions in the same response envelope. The modal also understands the current string list during rollout. The response below illustrates a deployment with all four aliases configured.

```json
{
  "status": true,
  "data": [
    { "id": "manim", "label": "Manim", "kind": "video", "presets": ["summarize", "animated_shapes"], "supportsRenderQuality": true },
    { "id": "veo", "label": "Google Veo", "kind": "video", "presets": ["summarize"], "supportsRenderQuality": false },
    { "id": "gpt-6-luna", "label": "GPT-6 Luna", "kind": "planning" },
    { "id": "claude-sonnet", "label": "Claude Sonnet", "kind": "planning" }
  ]
}
```

Extend `POST /api/v1/videos/page-clips` with optional `preset` and `planningModel` fields. Preserve the Manim default for older clients that omit `model`. Only send `quality` when the selected renderer exposes render quality. The page editor saves its draft first. Spring loads the saved page and verifies access, the model and preset combination, applicable options, and credit availability before it creates a job. Use a server-side preset template when the instruction is empty and include the supplied instruction when the user edits it.

```json
{
  "bookId": "book-123",
  "chapterId": "chapter-2",
  "pageId": "page-9",
  "threadId": "movies-book-123-chapter-2-page-9",
  "model": "veo",
  "planningModel": "gpt-6-luna",
  "preset": "summarize",
  "instruction": "Focus on the three examples and keep each shot short."
}
```

Use the existing response envelope for the accepted job. Add model and preset information to create, get, list, and stream responses. Return HTTP `202` for the new direct video path and preserve the existing Manim draft response during rollout. An unknown alias or invalid combination returns `400` with a stable code such as `UNSUPPORTED_VIDEO_MODEL` or `INCOMPATIBLE_VIDEO_PRESET`. Continue to apply the existing authorization and credit errors. Add an `Idempotency-Key` header to the create contract before enabling paid providers. Scope it to the authenticated account and operation, and reject reuse with a different request.

```json
{
  "status": true,
  "data": {
    "jobId": "clip-job-123",
    "bookId": "book-123",
    "chapterId": "chapter-2",
    "pageId": "page-9",
    "model": "veo",
    "planningModel": "gpt-6-luna",
    "preset": "summarize",
    "status": "QUEUED",
    "previewUrl": null
  }
}
```

Keep the current job GET and SSE routes. For direct video jobs, expose `QUEUED`, `GENERATING`, `COMPLETED`, and `FAILED`. Manim keeps `DRAFTING`, `READY_RENDER`, `RENDERING`, `COMPLETED`, and `FAILED`. After uploading the video, return the stored preview through the existing playback contract. For failures, return a stable error code and user-facing message. Before adding a direct provider to the catalog, teach Movies to subscribe to direct jobs and render their progress and preview. Show the Manim code editor, revise, and render controls only for Manim jobs.

## Firestore structure

| Location | Fields and purpose |
| --- | --- |
| `books/{bookId}/movieJobs/{jobId}` | Existing page, owner, creator, thread, status, revision, preview, storage, and usage fields. Record `model`, `planningModel`, `preset`, `engineRunId`, and timestamps. Keep `previewUrl` from the last successful output while a retry is pending. |
| `movieJobs/{jobId}/revisions/{revisionId}` under the book | User instruction, preset version, source page version and existing source snapshot, storyboard or renderer prompt, render options, and resolved provider model versions. Keep these for reproducible revisions. Treat older jobs with no model as Manim. |
| `movieJobs/{jobId}/runs/{runId}` under the book | Internal stage, state, lease expiry, attempt count, provider operation ID, next poll time, sanitized error code, and usage settlement reference. Expose only the fields required by the public job API. |
| `videoDispatch/{dispatchId}` | Server-only outbox entry with job and run references, step, enqueue state, and timestamps. Use a server-only idempotency record keyed by account and request key to return the original job on repeated creation. |

Write the job, revision, run, and initial outbox entry in a Firestore transaction. Spring publishes the outbox item after commit and a reconciler retries unsent entries. Use a deterministic Cloud Task name for each run, step, and scheduled poll. Use the existing job as the page header’s source of status. Completed output and billing must both be idempotent across retries.

## Cloud Tasks and provider execution

Use an authenticated internal `POST /internal/video-tasks`. Validate the Cloud Tasks service identity and token audience. The handler reads the immutable job inputs from Firestore using these references.

```json
{
  "version": 1,
  "bookId": "book-123",
  "jobId": "clip-job-123",
  "revisionId": "revision-1",
  "runId": "run-1",
  "step": "START",
  "sequence": 0
}
```

1. Claim the run in a transaction. Acknowledge duplicate or superseded work with `204`. Check `engineRunId` again before committing a provider result so an older attempt cannot overwrite a newer clip.
2. For Veo, optionally plan the clip, start the provider operation, persist its operation ID, and enqueue `POLL`. Each poll checks that operation and either schedules the next poll or persists the result. Reuse provider idempotency where supported. If submission times out after dispatch and the result cannot be reconciled, record an uncertain outcome for review before any new paid submission. [Google Veo long-running operations](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text)
3. For Manim, use the existing workflow and runner. Keep draft and render as distinct stages. Move long renders to a worker with persistent status and have Cloud Tasks start or poll that work in bounded requests. Preserve the current local runner path for development.
4. Store the output in the existing clip storage layout, publish the preview, and settle credits once using the job or run billing reference. Return `204` after a durable transition or a recorded terminal failure. Return `503` for a retryable dispatch failure that has not been durably recorded. Reconcile runs that exceed their deadline so the UI can leave the in-progress state. [Authenticated Cloud Tasks handlers](https://docs.cloud.google.com/tasks/docs/creating-http-target-tasks)

Cloud Tasks receives an empty acknowledgement. The renderer adapter returns the actual progress or artifact to Spring in a normalized internal shape. A start or poll in progress returns `{"state":"RUNNING","operationId":"provider-operation-1"}` and a terminal error returns `{"state":"FAILED","errorCode":"RENDER_FAILED","retryable":false}`. A successful poll returns the stored artifact reference and usage for settlement.

```json
{
  "state": "COMPLETED",
  "operationId": "provider-operation-1",
  "artifact": { "storagePath": "renders/book-123/chapter-2/page-9/clip-job-123/video.mp4", "contentType": "video/mp4" },
  "usage": { "videoSeconds": 8 }
}
```

## Aira Assistant integration

Extend the existing page-video tool and its ADK bridge to accept optional `model`, `planningModel`, and `preset`. Resolve account and page identity from `ToolContext`. Reuse the same catalog, validation, billing, and submission service as the REST endpoint. In the assistant tool prompt, route requests for moving shapes to Manim and requests for a general video summary to the configured direct renderer, with the catalog’s compatible default when only one renderer is available. Honor an explicitly requested available model. Return the accepted job ID, current status, and Movies link, and describe draft versus render accurately.

Scope `planningModel` to this video task. A separate assistant chat model picker could reuse the same credentials and provider registry, with its own allowlist for chat and tool-calling capability. Selecting a video renderer should never change which model handles ordinary assistant chat.

## Rollout checks

1. Ship the modal against the existing Manim catalog and verify both presets, custom instructions, and Manim quality choices.
2. Add the detailed catalog, strict validation, job response fields, and shared Aira Assistant submission service. Cover legacy requests, missing credentials, and invalid model and preset pairs.
3. Add durable dispatch, provider stubs, and direct job tracking in Movies. Cover duplicate tasks, stale runs, polling, terminal failures, artifact access, and single billing settlement.
4. Enable Veo for a test deployment only after the full clip completes and plays from storage. Enable GPT‑6 Luna and Claude planning aliases independently after a provider test verifies the configured credentials and intended model.
