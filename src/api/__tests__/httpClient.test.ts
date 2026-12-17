import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHttpClient } from '../httpClient'
import type { StreamEvent } from '../types'

afterEach(() => vi.restoreAllMocks())

describe('http client', () => {
  it('POSTs the message and maps SSE events to StreamEvents', async () => {
    const body = [
      'event: agent_routed\ndata: {"id":"e1","invocation_id":"i1","author":"orchestrator","timestamp":"t","agent":"resume"}\n\n',
      'event: token\ndata: {"id":"e2","invocation_id":"i1","author":"resume","timestamp":"t","text":"Hello"}\n\n',
      'event: unknown_future_event\ndata: {}\n\n',
      'event: done\ndata: {"id":"e3","invocation_id":"i1","author":"resume","timestamp":"t","message_id":"m1"}\n\n',
    ].join('')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    )

    const api = createHttpClient({ baseUrl: 'https://api.example.com/' })
    const events: StreamEvent[] = []
    for await (const e of api.sendMessage('s1', { text: 'hi', attachment_ids: ['u1'] })) events.push(e)

    expect(fetchMock).toHaveBeenCalledWith('https://api.example.com/sessions/s1/messages', expect.objectContaining({ method: 'POST', body: JSON.stringify({ text: 'hi', attachment_ids: ['u1'] }) }))
    expect(events.map((e) => e.type)).toEqual(['agent_routed', 'token', 'done'])
    expect(events[1]).toMatchObject({ type: 'token', text: 'Hello', author: 'resume' })
  })

  it('surfaces FastAPI error details', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ detail: 'Session not found' }), { status: 404 }))
    const api = createHttpClient({ baseUrl: 'https://api.example.com' })
    await expect(api.getSession('nope')).rejects.toMatchObject({ name: 'ApiError', status: 404, message: 'Session not found' })
  })
})
