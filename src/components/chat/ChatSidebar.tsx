import { NavLink } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useSessions } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { AGENTS } from '@/lib/agents'
import type { QuickAction } from '@/lib/quickActions'
import { QUICK_ACTIONS } from '@/lib/quickActions'
import { cn, formatRelative } from '@/lib/utils'

interface ChatSidebarProps {
  onNewChat: () => void
  onQuickAction: (a: QuickAction) => void
  onNavigate?: () => void
  disabled?: boolean
}

export function ChatSidebar({ onNewChat, onQuickAction, onNavigate, disabled }: ChatSidebarProps) {
  const sessions = useSessions()

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-3">
      <Button onClick={onNewChat} className="w-full justify-start">
        <Plus aria-hidden /> New chat
      </Button>

      <section aria-labelledby="qa-heading" className="space-y-1">
        <h2 id="qa-heading" className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
          Quick actions
        </h2>
        <ul className="space-y-0.5">
          {QUICK_ACTIONS.map((a) => {
            const meta = AGENTS[a.agent]
            const Icon = meta.icon
            return (
              <li key={a.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onQuickAction(a)}
                  className="hover:bg-accent focus-visible:ring-ring/50 flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm outline-none focus-visible:ring-[3px] disabled:opacity-50"
                >
                  <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', meta.cls.softBg, meta.cls.text)}>
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                  {a.label}
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="sessions-heading" className="min-h-0 space-y-1">
        <h2 id="sessions-heading" className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
          Sessions
        </h2>
        {sessions.isPending ? (
          <div className="space-y-2 px-2">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        ) : sessions.isError ? (
          <p className="text-destructive px-2 text-sm" role="alert">
            Couldn't load sessions.
          </p>
        ) : sessions.data.length === 0 ? (
          <p className="text-muted-foreground px-2 text-sm">No sessions yet.</p>
        ) : (
          <ul className="space-y-0.5">
            {sessions.data.map((s) => (
              <li key={s.id}>
                <NavLink
                  to={`/chat/${s.id}`}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'focus-visible:ring-ring/50 flex items-center gap-2 rounded-md px-2 py-2 text-sm outline-none focus-visible:ring-[3px]',
                      isActive ? 'bg-accent text-accent-foreground font-medium' : 'hover:bg-accent/60',
                    )
                  }
                >
                  <span
                    className={cn('size-2 shrink-0 rounded-full', s.last_agent ? AGENTS[s.last_agent].cls.bg : 'bg-muted-foreground/40')}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate">{s.title}</span>
                  <time className="text-muted-foreground shrink-0 text-xs" dateTime={s.updated_at}>
                    {formatRelative(s.updated_at)}
                  </time>
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
