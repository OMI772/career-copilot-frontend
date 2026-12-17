import type { AgentId } from '@/api/types'
import { AGENTS } from '@/lib/agents'
import { cn } from '@/lib/utils'

export function AgentBadge({ agent, className, label }: { agent: AgentId; className?: string; label?: string }) {
  const meta = AGENTS[agent]
  const Icon = meta.icon
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', meta.cls.badge, className)}>
      <Icon className="size-3" aria-hidden />
      {label ?? meta.short}
    </span>
  )
}

export function AgentAvatar({ agent, className }: { agent: AgentId; className?: string }) {
  const meta = AGENTS[agent]
  const Icon = meta.icon
  return (
    <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full text-white', meta.cls.bg, className)} aria-hidden>
      <Icon className="size-4" />
    </span>
  )
}
