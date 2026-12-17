import { useEffect, useRef, useState } from 'react'
import { ChevronRight, CircleCheck, CircleX, LoaderCircle, ShieldAlert, Wrench } from 'lucide-react'
import type { ToolCall } from '@/api/types'
import { AgentBadge } from '@/components/AgentBadge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { ChatMessage } from '@/store/chatStore'
import { cn } from '@/lib/utils'

function StatusIcon({ status }: { status: ToolCall['status'] | 'pending' }) {
  if (status === 'running') return <LoaderCircle className="text-muted-foreground size-3.5 animate-spin" aria-label="Running" />
  if (status === 'success') return <CircleCheck className="text-success size-3.5" aria-label="Succeeded" />
  if (status === 'error') return <CircleX className="text-destructive size-3.5" aria-label="Failed" />
  return <ShieldAlert className="text-warning size-3.5" aria-label="Waiting" />
}

function formatArgs(args: Record<string, unknown>) {
  return Object.entries(args)
    .map(([k, v]) => `${k}=${typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v)}`)
    .join(', ')
}

export function AgentTrace({ message }: { message: ChatMessage }) {
  const streaming = message.status === 'streaming'
  const [open, setOpen] = useState(streaming)
  const touched = useRef(false)

  // Open while streaming, fold away when done, unless the user toggled it.
  useEffect(() => {
    if (!touched.current) setOpen(streaming)
  }, [streaming])

  const calls = message.tool_calls ?? []
  if (!message.routing && calls.length === 0) return null
  const running = calls.filter((c) => c.status === 'running').length
  const summary = [
    message.routing ? `Routed to ${message.routing.agent === 'interview' ? 'interview prep' : message.routing.agent}` : null,
    calls.length ? `${calls.length} tool call${calls.length === 1 ? '' : 's'}` : null,
    running ? `${running} running` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Collapsible
      open={open}
      onOpenChange={(o) => {
        touched.current = true
        setOpen(o)
      }}
      className="bg-muted/40 rounded-lg border text-xs"
    >
      <CollapsibleTrigger className="hover:bg-muted/60 focus-visible:ring-ring/50 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-[3px]">
        <ChevronRight className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')} aria-hidden />
        <span className="font-medium">Agent trace</span>
        <span className="text-muted-foreground truncate">{summary}</span>
        {streaming && <LoaderCircle className="text-muted-foreground ml-auto size-3.5 shrink-0 animate-spin" aria-hidden />}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="border-t px-3 py-2" aria-label="Agent trace steps">
          {message.routing && (
            <li className="relative flex gap-2 pb-3 pl-5">
              <span className="bg-border absolute top-4 bottom-0 left-[6px] w-px" aria-hidden />
              <span className="absolute top-0.5 left-0">
                <StatusIcon status="success" />
              </span>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <AgentBadge agent="orchestrator" />
                  <span className="text-muted-foreground">routed to</span>
                  <AgentBadge agent={message.routing.agent} />
                </div>
                {message.routing.reason && <p className="text-muted-foreground">{message.routing.reason}</p>}
              </div>
            </li>
          )}
          {calls.map((c, i) => {
            const last = i === calls.length - 1 && !message.approval
            return (
              <li key={c.id} className="relative flex gap-2 pb-3 pl-5 last:pb-1">
                {!last && <span className="bg-border absolute top-4 bottom-0 left-[6px] w-px" aria-hidden />}
                <span className="absolute top-0.5 left-0">
                  <StatusIcon status={c.status} />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Wrench className="text-muted-foreground size-3" aria-hidden />
                    <code className="font-mono font-medium">{c.name}</code>
                    <span className="text-muted-foreground">({c.status})</span>
                  </div>
                  {Object.keys(c.args).length > 0 && <p className="text-muted-foreground font-mono break-all">{formatArgs(c.args)}</p>}
                  {c.result && <p>→ {c.result}</p>}
                </div>
              </li>
            )
          })}
          {message.approval && (
            <li className="relative flex gap-2 pb-1 pl-5">
              <span className="absolute top-0.5 left-0">
                <StatusIcon status={message.approval.status === 'pending' ? 'pending' : message.approval.status === 'approved' ? 'success' : 'error'} />
              </span>
              <span>
                Human approval:{' '}
                <strong>{message.approval.status === 'pending' ? 'waiting for you' : message.approval.status}</strong>
              </span>
            </li>
          )}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  )
}
