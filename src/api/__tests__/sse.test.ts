import { describe, expect, it } from 'vitest'
import { parseSSE, type SSEMessage } from '../sse'

function streamOf(...chunks: string[]) {
  const enc = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((ch) => c.enqueue(enc.encode(ch)))
      c.close()
    },
  })
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const out: SSEMessage[] = []
  for await (const m of parseSSE(stream)) out.push(m)
  return out
}

describe('parseSSE', () => {
  it('parses named events and ignores comments', async () => {
    const msgs = await collect(streamOf(': keep-alive\n\nevent: token\ndata: {"text":"Hi"}\n\nevent: done\ndata: {}\n\n'))
    expect(msgs).toEqual([
      { event: 'token', data: '{"text":"Hi"}', id: undefined },
      { event: 'done', data: '{}', id: undefined },
    ])
  })

  it('handles events split across chunks and CRLF line endings', async () => {
    const msgs = await collect(streamOf('event: tok', 'en\r', '\ndata: {"text":', '"a"}\r\n\r\n'))
    expect(msgs).toHaveLength(1)
    expect(msgs[0]).toMatchObject({ event: 'token', data: '{"text":"a"}' })
  })

  it('joins multi-line data and defaults the event name', async () => {
    const msgs = await collect(streamOf('data: line1\ndata: line2\n\n'))
    expect(msgs[0]).toMatchObject({ event: 'message', data: 'line1\nline2' })
  })
})
