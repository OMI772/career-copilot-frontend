import type { ApprovalRecord, Message, StreamEvent, ToolCall } from '@/api/types'

export type ChatMessageStatus = 'streaming' | 'done' | 'stopped' | 'error'

export interface ChatMessage extends Message {
  status: ChatMessageStatus
  error?: string
}

/** Pure reducer: folds one stream event into the assistant message being built. */
export function reduceEvent(msg: ChatMessage, ev: StreamEvent): ChatMessage {
  switch (ev.type) {
    case 'agent_routed':
      return { ...msg, agent: ev.agent, routing: { agent: ev.agent, reason: ev.reason } }
    case 'token':
      return { ...msg, content: msg.content + ev.text }
    case 'tool_call': {
      const calls = msg.tool_calls ?? []
      const next: ToolCall = { id: ev.tool_call_id, name: ev.name, args: ev.args, status: ev.status, result: ev.result, author: ev.author }
      const idx = calls.findIndex((c) => c.id === ev.tool_call_id)
      return { ...msg, tool_calls: idx === -1 ? [...calls, next] : calls.map((c, i) => (i === idx ? { ...c, ...next } : c)) }
    }
    case 'approval_required':
      return {
        ...msg,
        approval: { approval_id: ev.approval_id, kind: ev.kind, preview: ev.preview, status: 'pending' } as ApprovalRecord,
      }
    case 'done':
      return { ...msg, status: 'done' }
    case 'error':
      return { ...msg, status: 'error', error: ev.message }
    default:
      return msg
  }
}
