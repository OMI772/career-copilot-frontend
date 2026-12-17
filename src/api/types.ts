/**
 * Career Copilot API contract.
 *
 * This file is the single source of truth for the front end. API_CONTRACT.md
 * documents the same shapes for the FastAPI implementation. Field names are
 * snake_case because that is what the Python side will emit.
 *
 * Stream events are deliberately close to Google ADK's `Event`:
 *   ADK Event.author                 -> StreamEvent.author
 *   ADK Event.invocation_id          -> StreamEvent.invocation_id
 *   ADK actions.transfer_to_agent    -> `agent_routed`
 *   ADK content.parts[].text         -> `token` (partial=true chunks)
 *   ADK content.parts[].function_call / function_response -> `tool_call`
 *   ADK long-running / confirmation tool call             -> `approval_required`
 *   ADK turn_complete                -> `done`
 */

// ---------------------------------------------------------------------------
// Agents
// ---------------------------------------------------------------------------

export type SubAgentId = 'resume' | 'apply' | 'interview' | 'linkedin'
export type AgentId = 'orchestrator' | SubAgentId

// ---------------------------------------------------------------------------
// Sessions and messages
// ---------------------------------------------------------------------------

export interface Session {
  id: string
  title: string
  created_at: string // ISO 8601
  updated_at: string // ISO 8601
  /** Sub-agent that handled the most recent turn, if any. */
  last_agent?: SubAgentId | null
}

export interface CreateSessionRequest {
  title?: string
}

export type ToolCallStatus = 'running' | 'success' | 'error'

export interface ToolCall {
  /** Stable id: the `running` and the final event for one call share it (ADK function_call.id). */
  id: string
  name: string
  args: Record<string, unknown>
  status: ToolCallStatus
  /** Short, human-readable result summary (from ADK function_response). */
  result?: string
  /** Agent that issued the call. */
  author: AgentId
}

export interface RoutingDecision {
  agent: SubAgentId
  /** One-line explanation from the orchestrator. Optional. */
  reason?: string
}

export type UploadKind = 'resume' | 'jd'

export interface UploadedFile {
  id: string
  filename: string
  kind: UploadKind
  content_type: string
  size: number // bytes
  /** Storage key, e.g. `uploads/{user}/{id}/resume.pdf` in S3. */
  storage_key: string
  /** Pre-signed download URL, if the backend issues one. */
  url?: string | null
  created_at: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  /** Sub-agent that produced this assistant message. Absent for user messages. */
  agent?: SubAgentId | null
  /** Markdown text. */
  content: string
  created_at: string
  attachments?: UploadedFile[]
  routing?: RoutingDecision | null
  tool_calls?: ToolCall[]
  approval?: ApprovalRecord | null
}

export interface SessionDetail extends Session {
  messages: Message[]
}

export interface SendMessageRequest {
  text: string
  /** Ids returned by POST /uploads. */
  attachment_ids?: string[]
  /**
   * Optional routing hint (e.g. from a quick action). When set, the orchestrator
   * skips its routing call and hands the turn straight to this agent.
   */
  agent?: SubAgentId
}

// ---------------------------------------------------------------------------
// Human-in-the-loop approvals
// ---------------------------------------------------------------------------

export type ApprovalKind = 'apply' | 'linkedin_post'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface ApplyPreview {
  /** The tracked application this packet belongs to. */
  application_id: string
  company: string
  role: string
  platform: string // e.g. "LinkedIn Easy Apply", "Greenhouse", "Lever"
  job_url: string
  location?: string
  match_score: number // 0-100
  resume_filename: string
  cover_letter: string
  /** Answers the agent pre-filled for screening questions. */
  answers: { question: string; answer: string }[]
}

export type GuardrailCheck = 'confidential_info' | 'unbacked_claims' | 'tone'
export type GuardrailStatus = 'pass' | 'warn' | 'fail'

export interface GuardrailResult {
  check: GuardrailCheck
  status: GuardrailStatus
  detail: string
}

export interface LinkedInPostPreview {
  post_text: string
  hashtags: string[]
  pdf_title: string
  pdf_url: string
  pdf_pages: number
  guardrails: GuardrailResult[]
}

/**
 * What happened after the decision. Kept apart from `status` because an approved
 * action can still fail (e.g. an expired LinkedIn token).
 * - not_applicable: nothing to execute (rejections; assisted apply, where you submit yourself)
 */
export type ExecutionStatus = 'pending' | 'succeeded' | 'failed' | 'not_applicable'

export interface ApprovalExecution {
  status: ExecutionStatus
  /** External id on success, e.g. a LinkedIn post URN. */
  external_ref?: string | null
  /** Link to the result on success, e.g. the LinkedIn post. */
  external_url?: string | null
  /** User-facing reason on failure. */
  error?: string | null
}

interface ApprovalBase {
  approval_id: string
  status: ApprovalStatus
  /** Null while the approval is pending. */
  execution?: ApprovalExecution | null
}

export type ApprovalRecord =
  | (ApprovalBase & { kind: 'apply'; preview: ApplyPreview })
  | (ApprovalBase & { kind: 'linkedin_post'; preview: LinkedInPostPreview })

export type ApprovalRequest = Omit<ApprovalRecord, 'status' | 'execution'>

/** Fields the user may change before approving. */
export interface ApplyEdits {
  cover_letter?: string
  answers?: { question: string; answer: string }[]
}
export interface LinkedInPostEdits {
  post_text?: string
  hashtags?: string[]
}

export interface ApprovalDecisionRequest {
  decision: 'approve' | 'reject'
  edits?: ApplyEdits | LinkedInPostEdits
}

export interface ApprovalDecisionResponse {
  approval_id: string
  status: Exclude<ApprovalStatus, 'pending'>
  execution: ApprovalExecution
  /** Follow-up assistant message (e.g. "Submitted to Acme via Greenhouse"). */
  message: Message
}

// ---------------------------------------------------------------------------
// Streaming events: POST /sessions/{id}/messages (text/event-stream)
// ---------------------------------------------------------------------------

interface StreamEventBase {
  /** Unique event id (ADK Event.id). */
  id: string
  /** One user turn = one invocation (ADK Event.invocation_id). */
  invocation_id: string
  /** Which agent emitted the event (ADK Event.author). */
  author: AgentId
  timestamp: string
}

export interface AgentRoutedEvent extends StreamEventBase {
  type: 'agent_routed'
  agent: SubAgentId
  reason?: string
}

export interface TokenEvent extends StreamEventBase {
  type: 'token'
  text: string
}

export interface ToolCallEvent extends StreamEventBase {
  type: 'tool_call'
  tool_call_id: string
  name: string
  args: Record<string, unknown>
  status: ToolCallStatus
  result?: string
}

export interface ApprovalRequiredEvent extends StreamEventBase {
  type: 'approval_required'
  approval_id: string
  kind: ApprovalKind
  preview: ApplyPreview | LinkedInPostPreview
}

export interface DoneEvent extends StreamEventBase {
  type: 'done'
  /** Id under which the assembled assistant message is persisted. */
  message_id: string
}

/** Extension beyond the five core events: a recoverable error for this turn. */
export interface ErrorEvent extends StreamEventBase {
  type: 'error'
  message: string
}

export type StreamEvent = AgentRoutedEvent | TokenEvent | ToolCallEvent | ApprovalRequiredEvent | DoneEvent | ErrorEvent

export type StreamEventType = StreamEvent['type']

// ---------------------------------------------------------------------------
// Tracking views
// ---------------------------------------------------------------------------

/**
 * Assisted apply: after you approve the packet the application is `ready_to_submit`;
 * you submit it yourself on the job site, then mark it `submitted`.
 */
export type ApplicationStatus = 'draft' | 'pending_approval' | 'ready_to_submit' | 'submitted' | 'interviewing' | 'offer' | 'rejected'

/** PATCH /applications/{id}. The backend validates the transition. */
export interface UpdateApplicationRequest {
  status: Extract<ApplicationStatus, 'submitted' | 'interviewing' | 'offer' | 'rejected' | 'draft'>
}

export interface Application {
  id: string
  company: string
  role: string
  platform: string
  status: ApplicationStatus
  /** Submission date; null until submitted. */
  applied_at: string | null
  updated_at: string
  match_score: number // 0-100
  job_url?: string
}

export interface TopicScore {
  topic: string
  score: number // 0-100
  questions: number
}

export interface InterviewSession {
  id: string
  title: string
  role: string
  date: string
  overall_score: number // 0-100
  topics: TopicScore[]
  weak_spots: string[]
}

// ---------------------------------------------------------------------------
// Client interface: every component goes through this, never fetch().
// ---------------------------------------------------------------------------

export interface StreamOptions {
  signal?: AbortSignal
}

export interface ApiClient {
  readonly kind: 'mock' | 'http'
  createSession(req?: CreateSessionRequest): Promise<Session>
  listSessions(): Promise<Session[]>
  getSession(id: string): Promise<SessionDetail>
  sendMessage(sessionId: string, req: SendMessageRequest, opts?: StreamOptions): AsyncIterable<StreamEvent>
  decideApproval(approvalId: string, req: ApprovalDecisionRequest): Promise<ApprovalDecisionResponse>
  /** Re-run a failed execution of an approved action. */
  retryApproval(approvalId: string): Promise<ApprovalDecisionResponse>
  uploadFile(file: File, kind: UploadKind, sessionId?: string): Promise<UploadedFile>
  listApplications(): Promise<Application[]>
  updateApplication(id: string, req: UpdateApplicationRequest): Promise<Application>
  listInterviewSessions(): Promise<InterviewSession[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown
  constructor(message: string, status: number, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}
