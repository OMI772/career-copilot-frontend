import { memo } from 'react'
import { CircleAlert, FileText, Square } from 'lucide-react'
import { AgentAvatar, AgentBadge } from '@/components/AgentBadge'
import type { ChatMessage } from '@/store/chatStore'
import { AGENTS } from '@/lib/agents'
import { cn } from '@/lib/utils'
import { AgentTrace } from './AgentTrace'
import { ApprovalCard } from './ApprovalCard'
import { Markdown } from './Markdown'

function Attachments({ message }: { message: ChatMessage }) {
  if (!message.attachments?.length) return null
  return (
    <ul className="flex flex-wrap justify-end gap-1.5" aria-label="Attachments">
      {message.attachments.map((a) => (
        <li key={a.id} className="bg-background/60 text-foreground inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs">
          <FileText className="size-3" aria-hidden />
          <span className="max-w-40 truncate">{a.filename}</span>
          <span className="text-muted-foreground uppercase">{a.kind}</span>
        </li>
      ))}
    </ul>
  )
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1" aria-hidden>
      {[0, 150, 300].map((d) => (
        <span key={d} className="bg-muted-foreground/60 size-1.5 animate-bounce rounded-full" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  )
}

export const MessageItem = memo(function MessageItem({ message, sessionId }: { message: ChatMessage; sessionId: string }) {
  if (message.role === 'user') {
    return (
      <li className="flex justify-end">
        <div className="flex max-w-[88%] flex-col items-end gap-1.5 sm:max-w-[75%]">
          <span className="sr-only">You said:</span>
          {message.content && <div className="bg-primary text-primary-foreground rounded-2xl rounded-br-md px-4 py-2.5 text-sm whitespace-pre-wrap">{message.content}</div>}
          <Attachments message={message} />
        </div>
      </li>
    )
  }

  const agent = message.agent ?? (message.status === 'streaming' ? null : 'orchestrator')
  const streaming = message.status === 'streaming'
  const label = agent ? AGENTS[agent].name : 'Orchestrator'

  return (
    <li className="flex gap-3">
      {agent ? <AgentAvatar agent={agent} className="mt-0.5 hidden sm:inline-flex" /> : <AgentAvatar agent="orchestrator" className="mt-0.5 hidden opacity-60 sm:inline-flex" />}
      <article className="min-w-0 flex-1 space-y-2.5" aria-label={`${label} reply`} aria-busy={streaming}>
        <div className="flex flex-wrap items-center gap-2">
          {agent ? <AgentBadge agent={agent} /> : <AgentBadge agent="orchestrator" label="Routing…" />}
          {message.routing && <span className="text-muted-foreground text-xs">routed by orchestrator</span>}
        </div>

        <AgentTrace message={message} />

        {message.content ? (
          <div className={cn(streaming && "[&_.prose-chat>*:last-child]:after:ml-0.5 [&_.prose-chat>*:last-child]:after:inline-block [&_.prose-chat>*:last-child]:after:h-4 [&_.prose-chat>*:last-child]:after:w-1.5 [&_.prose-chat>*:last-child]:after:animate-pulse [&_.prose-chat>*:last-child]:after:bg-current [&_.prose-chat>*:last-child]:after:align-text-bottom [&_.prose-chat>*:last-child]:after:content-['']")}>
            <Markdown>{message.content}</Markdown>
          </div>
        ) : streaming ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <TypingDots />
            {message.tool_calls?.length ? 'Working…' : 'Thinking…'}
          </p>
        ) : null}

        {message.approval && <ApprovalCard sessionId={sessionId} messageId={message.id} approval={message.approval} />}

        {message.status === 'stopped' && (
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Square className="size-3" aria-hidden /> Stopped
          </p>
        )}
        {message.status === 'error' && (
          <p role="alert" className="text-destructive flex items-center gap-1.5 text-sm">
            <CircleAlert className="size-4" aria-hidden /> {message.error ?? 'Something went wrong.'}
          </p>
        )}
      </article>
    </li>
  )
})
