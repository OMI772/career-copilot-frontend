# Career Copilot API contract

This is the contract between the React front end and the FastAPI + Google ADK backend.
The TypeScript source of truth is [`src/api/types.ts`](src/api/types.ts). If the two disagree, fix whichever one is wrong, but keep them in sync.

- Base URL: `VITE_API_BASE_URL` (for example `https://api.example.com`). No version prefix is assumed; add one to the base URL if you want `/v1`.
- Content type: JSON (`application/json`), except `POST /uploads` (multipart) and the message stream (`text/event-stream`).
- Field names are `snake_case`. Timestamps are ISO 8601 strings in UTC.
- Auth: **Amazon Cognito** user pool (Essentials or Lite tier: free up to 10,000 monthly active users). Every request carries `Authorization: Bearer <Cognito ID/access token>`; the backend verifies the JWT against the pool's JWKS and uses its `sub` claim as `user_id`. v1 has one user with self sign-up disabled; enabling sign-up is all multi-user needs, because every row is already keyed by `user_id`. The front end passes the token through `getToken` in `createHttpClient` (login UI not built yet).
- CORS: allow the front-end origin (CloudFront domain, and `http://localhost:5173` in dev) for `GET, POST` with headers `Content-Type, Authorization, Accept`.

## Changes in v0.2

| Change | Why |
|---|---|
| `SendMessageRequest.agent` (optional) | Quick actions name their agent, so the orchestrator skips the routing call |
| `ApprovalRecord.execution` and `ApprovalDecisionResponse.execution` | Separates your decision from what happened next (e.g. approved, but LinkedIn publish failed) |
| `POST /approvals/{id}/retry` | Re-runs a failed execution of an approved action |
| Application status `ready_to_submit`, `PATCH /applications/{id}`, `ApplyPreview.application_id` | Assisted apply: you submit on the job site yourself, then mark it submitted |
| Auth via Cognito | One user now, multi-user later without a data migration |

## Endpoints

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/sessions` | `CreateSessionRequest` | `201 Session` |
| `GET` | `/sessions` | | `200 Session[]` (newest `updated_at` first) |
| `GET` | `/sessions/{session_id}` | | `200 SessionDetail` |
| `POST` | `/sessions/{session_id}/messages` | `SendMessageRequest` | `200 text/event-stream` of `StreamEvent` |
| `POST` | `/approvals/{approval_id}` | `ApprovalDecisionRequest` | `200 ApprovalDecisionResponse` |
| `POST` | `/approvals/{approval_id}/retry` | | `200 ApprovalDecisionResponse` |
| `POST` | `/uploads` | multipart: `file`, `kind`, `session_id?` | `201 UploadedFile` |
| `GET` | `/applications` | | `200 Application[]` |
| `PATCH` | `/applications/{application_id}` | `UpdateApplicationRequest` | `200 Application` |
| `GET` | `/interview/sessions` | | `200 InterviewSession[]` |

### Errors

Use FastAPI's default error shape. The client shows `detail` when it is a string.

```json
{ "detail": "Session not found" }
```

| Status | When |
|---|---|
| `400` / `422` | Invalid body (FastAPI validation) or an unsupported file type |
| `401` | Missing, expired or invalid Cognito token |
| `404` | Unknown session, approval or upload id |
| `409` | Approval already decided; retry of an approval whose execution didn't fail; an invalid application status transition; or a message sent while a turn is still running for that session |
| `413` | Upload too large (resume max 10 MB, JD max 5 MB) |
| `5xx` | Anything else; the client shows a generic error |

## Schemas

### Agents

```ts
type SubAgentId = 'resume' | 'apply' | 'interview' | 'linkedin'
type AgentId = 'orchestrator' | SubAgentId
```

These ids are also the ADK agent `name`s, so `Event.author` maps over directly.

### Session

```ts
interface Session {
  id: string
  title: string                 // backend may auto-title from the first message
  created_at: string
  updated_at: string
  last_agent?: SubAgentId | null
}

interface CreateSessionRequest { title?: string }

interface SessionDetail extends Session { messages: Message[] }
```

### Message

Persisted, fully assembled messages (what the stream builds, after the fact). `GET /sessions/{id}` must return enough to re-render a conversation, including the trace and any approval card.

```ts
interface Message {
  id: string
  role: 'user' | 'assistant'
  agent?: SubAgentId | null         // null/absent: orchestrator answered itself
  content: string                   // markdown
  created_at: string
  attachments?: UploadedFile[]      // user messages
  routing?: { agent: SubAgentId; reason?: string } | null
  tool_calls?: ToolCall[]
  approval?: ApprovalRecord | null  // with its current status
}

interface ToolCall {
  id: string                        // ADK function_call.id
  name: string
  args: Record<string, unknown>
  status: 'running' | 'success' | 'error'
  result?: string                   // short human-readable summary, not the raw payload
  author: AgentId
}

interface SendMessageRequest {
  text: string
  attachment_ids?: string[]         // ids from POST /uploads
  agent?: SubAgentId                // optional routing hint (quick actions)
}
```

When `agent` is set, the orchestrator does not make its routing model call: it transfers straight to that agent and still emits `agent_routed` (with a reason such as "Requested directly"), so the trace looks the same. Typed messages leave it out and are routed by the model. During an active multi-turn flow (e.g. a mock interview), the backend keeps routing to that flow's agent until it ends.

```ts
```

### Uploads

`POST /uploads` is `multipart/form-data` with fields:

- `file`: the file
- `kind`: `"resume"` (PDF) or `"jd"` (PDF, TXT or MD). Pasted JD text arrives as `job-description.txt`.
- `session_id` (optional)

```ts
interface UploadedFile {
  id: string
  filename: string
  kind: 'resume' | 'jd'
  content_type: string
  size: number            // bytes
  storage_key: string     // e.g. uploads/{user_id}/{id}/{filename} in S3
  url?: string | null     // optional pre-signed GET URL
  created_at: string
}
```

### Approvals

```ts
type ApprovalKind = 'apply' | 'linkedin_post'
type ApprovalStatus = 'pending' | 'approved' | 'rejected'

interface ApplyPreview {
  application_id: string      // the tracked application (status pending_approval)
  company: string
  role: string
  platform: string            // "Greenhouse", "Lever", "LinkedIn Easy Apply", ...
  job_url: string
  location?: string
  match_score: number         // 0-100
  resume_filename: string
  cover_letter: string
  answers: { question: string; answer: string }[]
}

interface GuardrailResult {
  check: 'confidential_info' | 'unbacked_claims' | 'tone'
  status: 'pass' | 'warn' | 'fail'
  detail: string
}

interface LinkedInPostPreview {
  post_text: string
  hashtags: string[]
  pdf_title: string
  pdf_url: string             // pre-signed S3 URL
  pdf_pages: number
  guardrails: GuardrailResult[]
}

type ExecutionStatus = 'pending' | 'succeeded' | 'failed' | 'not_applicable'

interface ApprovalExecution {
  status: ExecutionStatus
  external_ref?: string | null   // e.g. LinkedIn post URN
  external_url?: string | null   // e.g. link to the published post
  error?: string | null          // user-facing reason when failed
}

type ApprovalRecord =
  | { approval_id: string; status: ApprovalStatus; execution?: ApprovalExecution | null; kind: 'apply'; preview: ApplyPreview }
  | { approval_id: string; status: ApprovalStatus; execution?: ApprovalExecution | null; kind: 'linkedin_post'; preview: LinkedInPostPreview }

interface ApprovalDecisionRequest {
  decision: 'approve' | 'reject'
  edits?: ApplyEdits | LinkedInPostEdits   // only with "approve"
}
interface ApplyEdits { cover_letter?: string; answers?: { question: string; answer: string }[] }
interface LinkedInPostEdits { post_text?: string; hashtags?: string[] }

interface ApprovalDecisionResponse {
  approval_id: string
  status: 'approved' | 'rejected'   // your decision
  execution: ApprovalExecution      // what happened after it
  message: Message                  // follow-up assistant message, appended to the session
}
```

`execution.status` by case:

| Kind | Decision | `execution.status` |
|---|---|---|
| any | reject | `not_applicable` |
| `apply` | approve | `not_applicable` (assisted apply: you submit yourself; the application becomes `ready_to_submit`) |
| `linkedin_post` | approve | `succeeded` with `external_ref`/`external_url`, or `failed` with `error` (e.g. expired LinkedIn token). Return `pending` only if publishing is moved to a background job. |

`POST /approvals/{id}/retry` is allowed only when `status` is `approved` and `execution.status` is `failed`; otherwise `409`. It re-runs the same stored payload.

Rules the backend must enforce, not just the UI:

1. **Side effects are not agent tools.** The agent can only call `request_approval`. Publishing to LinkedIn is done by backend code inside `POST /approvals/{id}` (and `/retry`), using the **stored** payload plus validated edits, never anything the model sends later.
2. A decided approval returns `409` on a second decision. Move `pending → approved` with a conditional update so a double-click can't publish twice.
3. If a LinkedIn approval has edits, **re-run the guardrails** on the edited text before posting. The UI blocks Approve while a guardrail is `fail` unless the user has edited the post. If the re-check still fails, do not post: return `status: "approved"` with `execution: {status: "failed", error: "<which check failed>"}`; the user edits and approves again in a new turn.
4. **Assisted apply.** Approving an `apply` packet sets the application to `ready_to_submit`; nothing is submitted for you (job boards have no candidate-side submit API, and automating LinkedIn Easy Apply breaks its terms). The user submits on the job site and calls `PATCH /applications/{id}` with `{"status": "submitted"}`. Rejecting leaves it as a `draft`.

### Tracking

Application lifecycle (the backend enforces these transitions; others return `409`):

| From | To | Who |
|---|---|---|
| (new) | `pending_approval` | Apply agent, when it requests approval |
| `pending_approval` | `ready_to_submit` / `draft` | Approve / reject |
| `ready_to_submit`, `draft` | `submitted` | You, via `PATCH` ("I've submitted") |
| `ready_to_submit` | `draft` | You, via `PATCH` |
| `submitted` | `interviewing` / `rejected` | You, via `PATCH` |
| `interviewing` | `offer` / `rejected` | You, via `PATCH` |

```ts
type ApplicationStatus = 'draft' | 'pending_approval' | 'ready_to_submit' | 'submitted' | 'interviewing' | 'offer' | 'rejected'

interface Application {
  id: string
  company: string
  role: string
  platform: string
  status: ApplicationStatus
  applied_at: string | null    // null until submitted
  updated_at: string
  match_score: number          // 0-100
  job_url?: string
}

interface UpdateApplicationRequest {
  status: 'submitted' | 'interviewing' | 'offer' | 'rejected' | 'draft'
}

interface InterviewSession {
  id: string
  title: string
  role: string
  date: string
  overall_score: number        // 0-100
  topics: { topic: string; score: number; questions: number }[]
  weak_spots: string[]
}
```

## Message stream (SSE)

`POST /sessions/{id}/messages` responds with `Content-Type: text/event-stream`. The front end reads it with `fetch` and a stream reader; it does not use `EventSource`, because `EventSource` cannot POST.

### Framing

Each event is a named SSE event with a single-line JSON `data` payload:

```
event: token
data: {"id":"evt_9","invocation_id":"inv_1","author":"resume","timestamp":"2026-12-17T10:00:03Z","text":"Done. "}

```

- `event:` is the event `type`. The client also accepts `type` inside the JSON, but the `event:` line wins.
- Comment lines (`: keep-alive`) are ignored. Send one every 15 s or so to keep proxies and load balancers from closing an idle connection.
- Unknown event names are ignored, so new event types can be added without breaking older clients.
- Close the stream after `done` (or after `error`).
- Disable proxy buffering for this route (for example `X-Accel-Buffering: no`, `Cache-Control: no-cache`).

### Event envelope

Every event carries:

```ts
interface StreamEventBase {
  id: string             // ADK Event.id
  invocation_id: string  // ADK Event.invocation_id: one per user turn
  author: AgentId        // ADK Event.author
  timestamp: string
}
```

### Event types

| `event` | Extra fields | Meaning |
|---|---|---|
| `agent_routed` | `agent: SubAgentId`, `reason?: string` | The orchestrator handed the turn to a sub-agent. `author` is `"orchestrator"`. |
| `token` | `text: string` | A chunk of assistant markdown. Concatenate in order. |
| `tool_call` | `tool_call_id`, `name`, `args`, `status`, `result?` | A tool started (`running`) or finished (`success` / `error`). Both events for one call share `tool_call_id`. |
| `approval_required` | `approval_id`, `kind`, `preview` | The agent paused for a human decision. The front end renders an approval card. |
| `done` | `message_id: string` | The turn finished; `message_id` is the persisted assistant message id. |
| `error` *(extension)* | `message: string` | The turn failed. Sent instead of `done`. |

Typical order for one turn:

```
agent_routed → tool_call(running) → tool_call(success) → … → token × N → [approval_required] → done
```

Tokens may interleave with tool calls. A turn without routing (the orchestrator answers directly, for example to a greeting) omits `agent_routed`.

### Mapping from Google ADK events

The envelope deliberately mirrors ADK's `Event`, so the FastAPI side is a thin translation of `runner.run_async(...)`:

| ADK event | Stream event |
|---|---|
| `event.actions.transfer_to_agent == "<agent>"` | `agent_routed {agent}` |
| `event.content.parts[i].text` where `event.partial` is true | `token {text}` |
| `event.get_function_calls()` | `tool_call {status: "running", tool_call_id: fc.id, name: fc.name, args: fc.args}` |
| `event.get_function_responses()` | `tool_call {status: "success" or "error", tool_call_id: fr.id, result: <summary>}` |
| The agent's call to the long-running `request_approval` tool (`LongRunningFunctionTool`) | `approval_required {approval_id, kind, preview}` |
| `event.turn_complete` / final response | `done {message_id}` |

Notes:

- Use `RunConfig(streaming_mode=StreamingMode.SSE)` so ADK yields partial text events.
- When ADK emits a final non-partial event that repeats the full text already streamed as partials, do not send it again as tokens.
- `result` in `tool_call` should be a short summary (for example "Parsed 2 pages, 14 bullets"), not the raw tool output, which may contain resume text.
- `approval_id` must resolve the paused call. A simple approach: use the ADK function-call id, and store `{approval_id → session_id, invocation_id, kind, payload, status}` in the `approvals` table (Postgres). `POST /approvals/{id}` records the decision, runs the side effect in backend code if there is one, then sends the matching `FunctionResponse` (decision, edits, execution result) back into the runner so the agent can write the follow-up message.

### FastAPI sketch

```python
@app.post("/sessions/{session_id}/messages")
async def send_message(session_id: str, body: SendMessageRequest):
    async def stream():
        message_id = new_id("msg")
        async for ev in runner.run_async(user_id=user.id, session_id=session_id,
                                         new_message=to_content(body), run_config=sse_config):
            for out in translate(ev):          # -> list of (event_name, payload dict)
                yield f"event: {out.type}\ndata: {json.dumps(out.payload)}\n\n"
        yield f"event: done\ndata: {json.dumps(envelope(author=..., message_id=message_id))}\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
```

## Behaviour the mock implements

`src/api/mockClient.ts` follows this contract and is a useful reference:

- keyword routing to agents (`resume`, `interview`, `linkedin`, `apply`, plus "show my applications"), or the `agent` hint when given;
- tool-call events with `running` then `success`;
- word-sized `token` chunks;
- `approval_required` for Apply and LinkedIn via a `request_approval` tool call;
- assisted apply: approve → `ready_to_submit`, then `PATCH /applications/{id}` → `submitted`, with the transition table enforced;
- LinkedIn approve → `execution.succeeded` with a post URL; `createMockClient({ linkedinPublishFails: true })` simulates an expired token so `execution.failed` and `/retry` can be exercised;
- `409` on a second decision, invalid retries and invalid transitions; `404` for unknown ids.
