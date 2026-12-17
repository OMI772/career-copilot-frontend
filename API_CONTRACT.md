# Career Copilot API contract

This is the contract between the React front end and the FastAPI + Google ADK backend.
The TypeScript source of truth is [`src/api/types.ts`](src/api/types.ts). If the two disagree, fix whichever one is wrong, but keep them in sync.

- Base URL: `VITE_API_BASE_URL` (for example `https://api.example.com`). No version prefix is assumed; add one to the base URL if you want `/v1`.
- Content type: JSON (`application/json`), except `POST /uploads` (multipart) and the message stream (`text/event-stream`).
- Field names are `snake_case`. Timestamps are ISO 8601 strings in UTC.
- Auth (not implemented in the front end yet): the HTTP client sends `Authorization: Bearer <token>` if `getToken` is provided to `createHttpClient`.
- CORS: allow the front-end origin (CloudFront domain, and `http://localhost:5173` in dev) for `GET, POST` with headers `Content-Type, Authorization, Accept`.

## Endpoints

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/sessions` | `CreateSessionRequest` | `201 Session` |
| `GET` | `/sessions` | | `200 Session[]` (newest `updated_at` first) |
| `GET` | `/sessions/{session_id}` | | `200 SessionDetail` |
| `POST` | `/sessions/{session_id}/messages` | `SendMessageRequest` | `200 text/event-stream` of `StreamEvent` |
| `POST` | `/approvals/{approval_id}` | `ApprovalDecisionRequest` | `200 ApprovalDecisionResponse` |
| `POST` | `/uploads` | multipart: `file`, `kind`, `session_id?` | `201 UploadedFile` |
| `GET` | `/applications` | | `200 Application[]` |
| `GET` | `/interview/sessions` | | `200 InterviewSession[]` |

### Errors

Use FastAPI's default error shape. The client shows `detail` when it is a string.

```json
{ "detail": "Session not found" }
```

| Status | When |
|---|---|
| `400` / `422` | Invalid body (FastAPI validation) or an unsupported file type |
| `404` | Unknown session, approval or upload id |
| `409` | Approval already decided; or a message sent while a turn is still running for that session |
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
}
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

type ApprovalRecord =
  | { approval_id: string; status: ApprovalStatus; kind: 'apply'; preview: ApplyPreview }
  | { approval_id: string; status: ApprovalStatus; kind: 'linkedin_post'; preview: LinkedInPostPreview }

interface ApprovalDecisionRequest {
  decision: 'approve' | 'reject'
  edits?: ApplyEdits | LinkedInPostEdits   // only with "approve"
}
interface ApplyEdits { cover_letter?: string; answers?: { question: string; answer: string }[] }
interface LinkedInPostEdits { post_text?: string; hashtags?: string[] }

interface ApprovalDecisionResponse {
  approval_id: string
  status: 'approved' | 'rejected'
  message: Message      // follow-up assistant message, appended to the session
}
```

Rules the backend must enforce, not just the UI:

1. **Nothing is submitted or posted without `decision: "approve"`.** `submit_application` and `publish_linkedin_post` must only run after this call.
2. A decided approval returns `409` on a second decision.
3. If a LinkedIn approval has edits, **re-run the guardrails** on the edited text before posting. The UI blocks Approve while a guardrail is `fail` unless the user has edited the post. If the re-check still fails, do not post: return `status: "rejected"` with a message explaining why.
4. Rejecting an application leaves it as a `draft` in `/applications`.

### Tracking

```ts
type ApplicationStatus = 'draft' | 'pending_approval' | 'submitted' | 'interviewing' | 'offer' | 'rejected'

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
| A long-running / confirmation tool call (`LongRunningFunctionTool`, or ADK's tool-confirmation request) for `submit_application` or `publish_linkedin_post` | `approval_required {approval_id, kind, preview}` |
| `event.turn_complete` / final response | `done {message_id}` |

Notes:

- Use `RunConfig(streaming_mode=StreamingMode.SSE)` so ADK yields partial text events.
- When ADK emits a final non-partial event that repeats the full text already streamed as partials, do not send it again as tokens.
- `result` in `tool_call` should be a short summary (for example "Parsed 2 pages, 14 bullets"), not the raw tool output, which may contain resume text.
- `approval_id` must resolve the paused call. A simple approach: use the ADK function-call id, and store `{approval_id → session_id, invocation_id, kind, preview, status}` in DynamoDB. `POST /approvals/{id}` sends the matching `FunctionResponse` (approved / rejected plus edits) back into the runner to resume the agent.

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

- keyword routing to agents (`resume`, `interview`, `linkedin`, `apply`, plus "show my applications");
- tool-call events with `running` then `success`;
- word-sized `token` chunks;
- `approval_required` for Apply and LinkedIn, with `POST /approvals/{id}` updating the application list and appending a follow-up message;
- `409` on a second decision; `404` for unknown ids.
