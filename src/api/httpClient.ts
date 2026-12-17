import { parseSSE } from './sse'
import {
  ApiError,
  type ApiClient,
  type ApprovalDecisionRequest,
  type ApprovalDecisionResponse,
  type Application,
  type CreateSessionRequest,
  type InterviewSession,
  type SendMessageRequest,
  type Session,
  type SessionDetail,
  type StreamEvent,
  type StreamOptions,
  type UpdateApplicationRequest,
  type UploadKind,
  type UploadedFile,
} from './types'

const STREAM_EVENT_TYPES = new Set(['agent_routed', 'token', 'tool_call', 'approval_required', 'done', 'error'])

export interface HttpClientOptions {
  baseUrl: string
  /** Returns a bearer token, if auth is enabled. Called per request. */
  getToken?: () => string | null | Promise<string | null>
}

export function createHttpClient({ baseUrl, getToken }: HttpClientOptions): ApiClient {
  const root = baseUrl.replace(/\/+$/, '')

  async function headers(extra?: Record<string, string>): Promise<Record<string, string>> {
    const h: Record<string, string> = { ...extra }
    const token = await getToken?.()
    if (token) h.Authorization = `Bearer ${token}`
    return h
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const isForm = init.body instanceof FormData
    const res = await fetch(`${root}${path}`, {
      ...init,
      headers: await headers({
        Accept: 'application/json',
        ...(init.body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      }),
    })
    if (!res.ok) throw await toApiError(res)
    if (res.status === 204) return undefined as T
    return (await res.json()) as T
  }

  return {
    kind: 'http',

    createSession: (req: CreateSessionRequest = {}) =>
      request<Session>('/sessions', { method: 'POST', body: JSON.stringify(req) }),

    listSessions: () => request<Session[]>('/sessions'),

    getSession: (id: string) => request<SessionDetail>(`/sessions/${encodeURIComponent(id)}`),

    async *sendMessage(sessionId: string, req: SendMessageRequest, opts: StreamOptions = {}): AsyncGenerator<StreamEvent> {
      const res = await fetch(`${root}/sessions/${encodeURIComponent(sessionId)}/messages`, {
        method: 'POST',
        body: JSON.stringify(req),
        signal: opts.signal,
        headers: await headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' }),
      })
      if (!res.ok) throw await toApiError(res)
      if (!res.body) throw new ApiError('Empty response stream', res.status)

      for await (const msg of parseSSE(res.body, opts.signal)) {
        if (!STREAM_EVENT_TYPES.has(msg.event)) continue // ignore unknown events (forward-compatible)
        let payload: Record<string, unknown>
        try {
          payload = JSON.parse(msg.data)
        } catch {
          continue
        }
        const event = { ...payload, type: msg.event } as StreamEvent
        yield event
        if (event.type === 'done') return
      }
    },

    decideApproval: (approvalId: string, req: ApprovalDecisionRequest) =>
      request<ApprovalDecisionResponse>(`/approvals/${encodeURIComponent(approvalId)}`, {
        method: 'POST',
        body: JSON.stringify(req),
      }),

    retryApproval: (approvalId: string) =>
      request<ApprovalDecisionResponse>(`/approvals/${encodeURIComponent(approvalId)}/retry`, { method: 'POST' }),

    uploadFile(file: File, kind: UploadKind, sessionId?: string) {
      const form = new FormData()
      form.append('file', file)
      form.append('kind', kind)
      if (sessionId) form.append('session_id', sessionId)
      return request<UploadedFile>('/uploads', { method: 'POST', body: form })
    },

    listApplications: () => request<Application[]>('/applications'),

    updateApplication: (id: string, req: UpdateApplicationRequest) =>
      request<Application>(`/applications/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(req) }),

    listInterviewSessions: () => request<InterviewSession[]>('/interview/sessions'),
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    /* non-JSON error body */
  }
  const detail =
    body && typeof body === 'object' && 'detail' in body && typeof (body as { detail: unknown }).detail === 'string'
      ? (body as { detail: string }).detail
      : res.statusText || 'Request failed'
  return new ApiError(detail, res.status, body)
}
