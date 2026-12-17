export interface SSEMessage {
  event: string
  data: string
  id?: string
}

/**
 * Parse a `text/event-stream` body into messages (WHATWG SSE framing).
 * Used instead of EventSource because EventSource cannot POST.
 */
export async function* parseSSE(stream: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncGenerator<SSEMessage> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event = ''
  let data: string[] = []
  let id: string | undefined

  const flush = (): SSEMessage | null => {
    if (data.length === 0) {
      event = ''
      return null
    }
    const msg: SSEMessage = { event: event || 'message', data: data.join('\n'), id }
    event = ''
    data = []
    return msg
  }

  try {
    while (true) {
      if (signal?.aborted) return
      const { value, done } = await reader.read()
      if (done) {
        buffer += decoder.decode()
        break
      }
      buffer += decoder.decode(value, { stream: true })
      let nl: number
      while ((nl = buffer.search(/\r\n|\r|\n/)) >= 0) {
        // A lone trailing CR may be the first half of a CRLF split across chunks.
        if (buffer[nl] === '\r' && nl === buffer.length - 1) break
        const line = buffer.slice(0, nl)
        buffer = buffer.slice(nl + (buffer[nl] === '\r' && buffer[nl + 1] === '\n' ? 2 : 1))
        if (line === '') {
          const msg = flush()
          if (msg) yield msg
          continue
        }
        if (line.startsWith(':')) continue // comment / keep-alive
        const colon = line.indexOf(':')
        const field = colon === -1 ? line : line.slice(0, colon)
        let val = colon === -1 ? '' : line.slice(colon + 1)
        if (val.startsWith(' ')) val = val.slice(1)
        if (field === 'event') event = val
        else if (field === 'data') data.push(val)
        else if (field === 'id') id = val
      }
    }
    if (buffer.length > 0) {
      // Trailing line without newline: treat as a final data line if it is one.
      if (buffer.startsWith('data:')) data.push(buffer.slice(5).replace(/^ /, ''))
    }
    const last = flush()
    if (last) yield last
  } finally {
    reader.releaseLock()
  }
}
