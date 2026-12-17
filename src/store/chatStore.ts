import { create } from 'zustand'
import type { ApprovalRecord, ApprovalStatus, Message, StreamEvent } from '@/api/types'
import { reduceEvent, type ChatMessage } from './reduceEvent'

export type { ChatMessage } from './reduceEvent'

interface ChatState {
  /** Messages per session id. A key exists once the session is hydrated or used. */
  messages: Record<string, ChatMessage[]>
  /** Abort controllers for sessions with an in-flight stream. */
  streams: Record<string, AbortController>
  /** Text queued for the composer (quick actions that need more input). */
  draft: string | null

  hydrate: (sessionId: string, messages: Message[]) => void
  addMessage: (sessionId: string, message: ChatMessage) => void
  applyEvent: (sessionId: string, messageId: string, ev: StreamEvent) => void
  patchMessage: (sessionId: string, messageId: string, patch: Partial<ChatMessage>) => void
  setApproval: (sessionId: string, messageId: string, status: ApprovalStatus, preview?: ApprovalRecord['preview']) => void
  setStream: (sessionId: string, ctrl: AbortController | null) => void
  stop: (sessionId: string) => void
  setDraft: (text: string | null) => void
}

const update = (list: ChatMessage[] | undefined, id: string, fn: (m: ChatMessage) => ChatMessage) =>
  (list ?? []).map((m) => (m.id === id ? fn(m) : m))

export const useChatStore = create<ChatState>()((set, get) => ({
  messages: {},
  streams: {},
  draft: null,

  hydrate: (sessionId, messages) =>
    set((s) => (s.messages[sessionId] ? s : { messages: { ...s.messages, [sessionId]: messages.map((m) => ({ ...m, status: 'done' as const })) } })),

  addMessage: (sessionId, message) =>
    set((s) => ({ messages: { ...s.messages, [sessionId]: [...(s.messages[sessionId] ?? []), message] } })),

  applyEvent: (sessionId, messageId, ev) =>
    set((s) => ({ messages: { ...s.messages, [sessionId]: update(s.messages[sessionId], messageId, (m) => reduceEvent(m, ev)) } })),

  patchMessage: (sessionId, messageId, patch) =>
    set((s) => ({ messages: { ...s.messages, [sessionId]: update(s.messages[sessionId], messageId, (m) => ({ ...m, ...patch })) } })),

  setApproval: (sessionId, messageId, status, preview) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [sessionId]: update(s.messages[sessionId], messageId, (m) =>
          m.approval ? { ...m, approval: { ...m.approval, status, preview: preview ?? m.approval.preview } as ApprovalRecord } : m,
        ),
      },
    })),

  setStream: (sessionId, ctrl) =>
    set((s) => {
      const streams = { ...s.streams }
      if (ctrl) streams[sessionId] = ctrl
      else delete streams[sessionId]
      return { streams }
    }),

  stop: (sessionId) => get().streams[sessionId]?.abort(),

  setDraft: (draft) => set({ draft }),
}))
