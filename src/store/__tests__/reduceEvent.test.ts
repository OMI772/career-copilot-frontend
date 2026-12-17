import { describe, expect, it } from 'vitest'
import type { StreamEvent } from '@/api/types'
import { reduceEvent, type ChatMessage } from '../reduceEvent'

const base = { id: 'e', invocation_id: 'i', timestamp: 't' }
const empty: ChatMessage = { id: 'm', role: 'assistant', content: '', created_at: 't', status: 'streaming', tool_calls: [] }

describe('reduceEvent', () => {
  it('builds a message from a stream', () => {
    const events: StreamEvent[] = [
      { ...base, author: 'orchestrator', type: 'agent_routed', agent: 'apply', reason: 'r' },
      { ...base, author: 'apply', type: 'tool_call', tool_call_id: 't1', name: 'save_application', args: {}, status: 'running' },
      { ...base, author: 'apply', type: 'token', text: 'Hello ' },
      { ...base, author: 'apply', type: 'tool_call', tool_call_id: 't1', name: 'save_application', args: {}, status: 'success', result: 'ok' },
      { ...base, author: 'apply', type: 'token', text: 'world' },
      { ...base, author: 'apply', type: 'done', message_id: 'srv' },
    ]
    const msg = events.reduce(reduceEvent, empty)
    expect(msg.agent).toBe('apply')
    expect(msg.content).toBe('Hello world')
    expect(msg.tool_calls).toEqual([{ id: 't1', name: 'save_application', args: {}, status: 'success', result: 'ok', author: 'apply' }])
    expect(msg.status).toBe('done')
  })

  it('records errors', () => {
    const msg = reduceEvent(empty, { ...base, author: 'orchestrator', type: 'error', message: 'boom' })
    expect(msg).toMatchObject({ status: 'error', error: 'boom' })
  })
})
