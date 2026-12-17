import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ChatMessage } from '@/store/chatStore'
import { AGENTS } from '@/lib/agents'
import { MessageItem } from './MessageItem'

/** Announces turn milestones to screen readers without reading every token. */
function announcementFor(messages: ChatMessage[]) {
  const last = messages.at(-1)
  if (!last || last.role !== 'assistant') return ''
  const name = last.agent ? AGENTS[last.agent].name : 'Orchestrator'
  if (last.status === 'streaming') return last.agent ? `${name} is responding.` : 'Routing your request.'
  if (last.status === 'done') return last.approval?.status === 'pending' ? `${name} needs your approval.` : `${name} finished responding.`
  if (last.status === 'error') return 'The response failed.'
  if (last.status === 'stopped') return 'Response stopped.'
  return ''
}

export function MessageList({ messages, sessionId }: { messages: ChatMessage[]; sessionId: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const [showJump, setShowJump] = useState(false)
  const announcement = announcementFor(messages)

  const last = messages.at(-1)
  const contentKey = `${messages.length}:${last?.content.length}:${last?.tool_calls?.length}:${last?.approval?.status}`

  useLayoutEffect(() => {
    const el = scroller.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [contentKey])

  // Jump to the bottom when switching sessions.
  useLayoutEffect(() => {
    pinned.current = true
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [sessionId])

  function onScroll() {
    const el = scroller.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    pinned.current = nearBottom
    setShowJump(!nearBottom)
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain" tabIndex={0} aria-label="Conversation">
        <ol className="mx-auto flex max-w-3xl flex-col gap-6 px-3 py-6 sm:px-6">
          {messages.map((m) => (
            <MessageItem key={m.id} message={m} sessionId={sessionId} />
          ))}
        </ol>
      </div>
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
      {showJump && (
        <Button
          size="icon-sm"
          variant="outline"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-md"
          aria-label="Scroll to latest message"
          onClick={() => {
            const el = scroller.current
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
          }}
        >
          <ArrowDown />
        </Button>
      )}
    </div>
  )
}
