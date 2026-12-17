# Career Copilot backend architecture

Status: **agreed design, not built yet.** The API surface is in [`../API_CONTRACT.md`](../API_CONTRACT.md); this document covers how the backend implements it. It lives in the front-end repo until a backend repo exists.

## Decisions

| # | Decision | Notes |
|---|---|---|
| 1 | **One user in v1, multi-user ready** | Every row carries `user_id`. Cognito user pool (Essentials or Lite tier, free up to 10,000 MAU, no expiry) with self sign-up disabled. Going multi-user = enable sign-up. |
| 2 | **Assisted apply** | The Apply agent drafts the packet. Approving finalises it (`ready_to_submit`); you submit on the job site and mark it `submitted`. No auto-submission. |
| 3 | **Neon Postgres** | Free plan: 1 GB storage and 100 CU-hours/month per project, scales to zero after 5 minutes idle. ADK's built-in SQL session service works on it. `pgvector` is available if RAG is ever needed. |
| 4 | **Contract v0.2** | Routing hint, approval `execution`, retry endpoint, `ready_to_submit`, `PATCH /applications/{id}`. Done in the front end and mock. |
| 5 | **No RAG in v1** | One user's data (resume, a few JDs, learnings, interview answers) fits in the model context. Revisit if a large corpus appears. |
| 6 | **Side effects are code, not agent tools** | Agents call `request_approval`; backend code performs the action after approval. |

## Principle: who does what

| Kind of work | Done by | Examples |
|---|---|---|
| Judgment and writing | LLM agents | tailoring bullets, cover letters, post drafts, scoring answers |
| Reads and safe computation | Tools agents may call | load resume, parse JD, list applications, render PDF |
| Irreversible side effects | Backend code, only after approval | publish to LinkedIn |
| Plain CRUD | REST endpoints, no LLM | `GET /applications`, `PATCH /applications/{id}` |

## Agents

```
root_agent (orchestrator): routing only, small fast model
├── resume_agent        LlmAgent
├── interview_agent     LlmAgent, multi-turn (active_flow kept in session state)
├── apply_agent         LlmAgent: drafting only
└── linkedin_agent      SequentialAgent
      ├── drafter       LlmAgent: post text + PDF/diagram outline
      └── guardrail     LlmAgent judge (separate call) + code checks
```

- The orchestrator skips its routing call when the request carries an `agent` hint (quick actions).
- While a multi-turn flow is active (a mock interview), follow-up messages go to that agent without re-routing.
- The guardrail is a separate model call, so the writer doesn't grade its own draft.

## Flows

### Resume tailoring
- **Tools:** `get_master_resume`, `get_job` / `parse_jd`, `save_tailored_resume`.
- **Code:** text extraction (pdfplumber; Textract only for scanned PDFs), resume rendering, S3 I/O.
- **No-invention guarantee:**
  1. Your resume is parsed once into a *master resume* with stable bullet ids, which you confirm.
  2. Tailoring returns structured output in which every bullet cites `source_bullet_ids`.
  3. A validator rejects bullets with no source, with numbers not in the source, or with skills absent from the master resume.
  4. Rejected items become "gaps".

### Interview prep
- **Tools:** `start_interview`, `get_weak_spots`, `next_question`, `record_answer_score`.
- **Scoring:** a judge call at temperature 0 with a rubric, returning structured per-criterion scores and feedback.
- **Weak spots:** plain code. A topic below the threshold opens a weak spot; two passing scores in a row resolve it.

### Apply (assisted)
- **Tools:** `fetch_job_posting` (public Greenhouse/Lever/Ashby read APIs, or a generic URL fetch with an SSRF guard), `compute_match_score`, `draft_application`, `request_approval`.
- **On approve:** application → `ready_to_submit`. Nothing is executed.
- **"I've submitted":** `PATCH /applications/{id}` → `submitted`.

### LinkedIn post
- **Tools:** `get_learnings`, `generate_learning_pdf` / `render_diagram`, `run_guardrails`, `request_approval`.
- **Media:** the agent writes a diagram spec or an HTML outline. Code renders the PNG or PDF (headless browser), stores it in S3 and serves it by presigned URL.
- **Guardrails:**
  - Code checks: emails, URLs, phone numbers, and your `confidential_terms` list.
  - LLM judge: unbacked claims (every number or superlative must trace to a learning or resume entry) and tone.
- **On approve:** the executor re-runs the code checks on any edits, then publishes with your stored OAuth token. The result is recorded in `approvals.execution_*`.
- **Retry:** allowed after a failed execution.
- **Verify early:** that a self-serve "Share on LinkedIn" app (`w_member_social`) can upload a PDF document post. LinkedIn's Documents API docs list that scope, but test it before relying on it. The fallback is image + text, or a link to the PDF.
- **Tokens:** LinkedIn access tokens last about 60 days and self-serve apps get no refresh token, so the UI needs a "Reconnect LinkedIn" flow.

### Approval mechanism
```
agent → request_approval(kind, payload)       LongRunningFunctionTool, returns "pending"
      → INSERT approvals (status pending, payload, payload_sha256)
      → SSE approval_required; the invocation ends
POST /approvals/{id} {decision, edits}
      → UPDATE approvals SET status = … WHERE id = … AND status = 'pending' RETURNING *   (0 rows → 409)
      → executor: side effect on stored payload + validated edits (LinkedIn only)
      → record execution_status / external_ref / error
      → FunctionResponse back into the ADK runner → follow-up message
```

## Database (Neon Postgres)

ADK's `DatabaseSessionService` creates and owns its own tables (sessions, events, app and user state). We don't modify them. `chat_sessions` below holds UI metadata, and its `id` is the ADK session id. That keeps our schema independent of ADK's internal tables, which may change between ADK versions.

```sql
-- gen_random_uuid() is built into Postgres 13+; no extension needed.

-- Users and connections ------------------------------------------------------

CREATE TABLE users (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cognito_sub        text UNIQUE NOT NULL,
  email              text NOT NULL,
  name               text,
  target_roles       text[] NOT NULL DEFAULT '{}',
  confidential_terms text[] NOT NULL DEFAULT '{}',   -- used by LinkedIn guardrails
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE oauth_connections (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider         text NOT NULL CHECK (provider IN ('linkedin')),
  member_urn       text NOT NULL,
  scopes           text[] NOT NULL,
  access_token_enc bytea NOT NULL,          -- envelope-encrypted with a KMS key; never returned by the API
  expires_at       timestamptz NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

-- Files, resumes, jobs ---------------------------------------------------------

CREATE TABLE uploads (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('resume', 'jd')),
  filename     text NOT NULL,
  content_type text NOT NULL,
  size_bytes   integer NOT NULL CHECK (size_bytes > 0),
  storage_key  text NOT NULL,                -- S3 key
  sha256       text NOT NULL,
  session_id   text,                         -- chat session it was attached in, if any
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE master_resumes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_id    uuid REFERENCES uploads(id) ON DELETE SET NULL,
  parsed       jsonb NOT NULL,               -- {experiences:[{id, title, org, bullets:[{id, text}]}], skills:[...]}
  is_primary   boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,                  -- you reviewed the parse
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_primary_resume ON master_resumes (user_id) WHERE is_primary;

CREATE TABLE jobs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company      text NOT NULL,
  role         text NOT NULL,
  location     text,
  url          text,
  platform     text,                         -- greenhouse, lever, ashby, linkedin, other
  description  text,                         -- raw JD text
  requirements jsonb NOT NULL DEFAULT '[]',  -- parsed [{text, must_have}]
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tailored_resumes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id           uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  master_resume_id uuid NOT NULL REFERENCES master_resumes(id),
  bullets          jsonb NOT NULL,           -- [{text, source_bullet_ids:[...]}]
  gaps             jsonb NOT NULL DEFAULT '[]',
  match_score      smallint NOT NULL CHECK (match_score BETWEEN 0 AND 100),
  pdf_key          text,                     -- S3 key of the rendered resume
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Applications ---------------------------------------------------------------------

CREATE TYPE application_status AS ENUM
  ('draft', 'pending_approval', 'ready_to_submit', 'submitted', 'interviewing', 'offer', 'rejected');

CREATE TABLE applications (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id             uuid NOT NULL REFERENCES jobs(id),
  tailored_resume_id uuid REFERENCES tailored_resumes(id),
  status             application_status NOT NULL DEFAULT 'pending_approval',
  cover_letter       text,
  answers            jsonb NOT NULL DEFAULT '[]',   -- [{question, answer}]
  match_score        smallint CHECK (match_score BETWEEN 0 AND 100),
  applied_at         timestamptz,                   -- set when you mark it submitted
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX applications_by_user ON applications (user_id, updated_at DESC);

CREATE TABLE application_events (            -- status history (audit trail)
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_status    application_status,
  to_status      application_status NOT NULL,
  actor          text NOT NULL CHECK (actor IN ('user', 'agent', 'system')),
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Chat (UI metadata; ADK keeps its own session/event tables) -------------------------

CREATE TABLE chat_sessions (
  id          text PRIMARY KEY,               -- = ADK session id
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       text NOT NULL DEFAULT 'New chat',
  last_agent  text CHECK (last_agent IN ('resume', 'apply', 'interview', 'linkedin')),
  active_flow text,                           -- e.g. 'interview' while a mock interview runs
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_sessions_by_user ON chat_sessions (user_id, updated_at DESC);

CREATE TABLE messages (                       -- assembled messages, as the contract's Message
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  text NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('user', 'assistant')),
  agent       text,
  content     text NOT NULL DEFAULT '',
  routing     jsonb,
  tool_calls  jsonb NOT NULL DEFAULT '[]',    -- summaries only, no raw tool output
  approval_id uuid,                           -- FK added after approvals
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_by_session ON messages (session_id, created_at);

CREATE TABLE message_attachments (
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  upload_id  uuid NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
  PRIMARY KEY (message_id, upload_id)
);

-- Approvals ----------------------------------------------------------------------------

CREATE TABLE approvals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id       text NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  invocation_id    text NOT NULL,             -- ADK invocation to resume
  function_call_id text NOT NULL,             -- ADK request_approval call id
  kind             text NOT NULL CHECK (kind IN ('apply', 'linkedin_post')),
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  payload          jsonb NOT NULL,            -- exactly what was previewed
  payload_sha256   text NOT NULL,
  edits            jsonb,
  execution_status text CHECK (execution_status IN ('pending', 'succeeded', 'failed', 'not_applicable')),
  execution_error  text,
  external_ref     text,                      -- e.g. LinkedIn post URN
  external_url     text,
  application_id   uuid REFERENCES applications(id),
  decided_at       timestamptz,
  executed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE messages ADD CONSTRAINT messages_approval_fk FOREIGN KEY (approval_id) REFERENCES approvals(id);

-- Interview prep -------------------------------------------------------------------------

CREATE TABLE interview_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id        uuid REFERENCES jobs(id),
  title         text NOT NULL,
  role          text NOT NULL,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  overall_score smallint CHECK (overall_score BETWEEN 0 AND 100),
  started_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz
);

CREATE TABLE interview_answers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id uuid NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  position     smallint NOT NULL,
  topic        text NOT NULL,
  question     text NOT NULL,
  answer       text,
  rubric       jsonb,                         -- {structure: 7, depth: 5, ...}
  score        smallint CHECK (score BETWEEN 0 AND 10),
  feedback     text,
  asked_at     timestamptz NOT NULL DEFAULT now(),
  answered_at  timestamptz,
  UNIQUE (interview_id, position)
);

CREATE TABLE weak_spots (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic       text NOT NULL,
  label       text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  occurrences integer NOT NULL DEFAULT 1,
  last_score  smallint,
  first_seen  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, label)
);

-- LinkedIn -------------------------------------------------------------------------------

CREATE TABLE learnings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       text NOT NULL,
  source     text NOT NULL CHECK (source IN ('chat', 'interview', 'manual')),
  source_ref text,                             -- e.g. interview_answers.id
  tags       text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
  -- later, for RAG: embedding vector(…) with the pgvector extension
);

CREATE TABLE linkedin_posts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text         text NOT NULL,
  hashtags     text[] NOT NULL DEFAULT '{}',
  media_kind   text NOT NULL DEFAULT 'none' CHECK (media_kind IN ('none', 'image', 'pdf')),
  media_key    text,                           -- S3 key
  guardrails   jsonb NOT NULL DEFAULT '[]',
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'published', 'rejected', 'failed')),
  approval_id  uuid REFERENCES approvals(id),
  linkedin_urn text,
  published_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE post_learnings (
  post_id     uuid NOT NULL REFERENCES linkedin_posts(id) ON DELETE CASCADE,
  learning_id uuid NOT NULL REFERENCES learnings(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, learning_id)
);
```

Notes:
- **Scoping.** Every query filters by the `user_id` from the Cognito token. Row-level security can be added later, if it's ever needed for multi-tenant safety.
- **The `/interview` page** comes from `interview_sessions`, plus `interview_answers` grouped by topic for per-topic scores, plus open `weak_spots`.
- **Migrations:** Alembic. ADK's own tables are created by ADK and are not in our migrations.

## S3

`s3://<bucket>/users/{user_id}/`, with `uploads/{upload_id}/{filename}`, `tailored/{id}.pdf` and `media/{post_id}.{png|pdf}` underneath.

Block all public access and use SSE-KMS. The browser only ever gets presigned URLs that expire within minutes.

## Cost and free tier

| Piece | Free? |
|---|---|
| Cognito (Lite/Essentials, ≤10,000 MAU) | Yes, no expiry |
| Neon Postgres (free plan) | Yes, within the limits above |
| S3, CloudWatch, Secrets Manager | Small amounts; Secrets Manager costs about $0.40 per secret per month |
| **ECS Fargate + load balancer** | **No.** Roughly $10–20/month each when always on. A NAT gateway adds about $30/month, so use public subnets instead. |
| Models | Gemini has a rate-limited free tier; Claude on Bedrock is paid per token |

**Open decision:** compute hosting. Fargate matches the original plan but isn't free. Alternatives to evaluate at deploy time include Lambda with response streaming and App Runner. These are not decided here.

## Build order

1. Resume agent: master resume, tailoring validator, S3.
2. Interview prep: scoring, weak spots.
3. Orchestrator: routing, agent hint, `active_flow`.
4. Apply (assisted) + LinkedIn: approvals, executor, OAuth, guardrails.
5. Deploy: Cognito, hosting, Neon, secrets.
