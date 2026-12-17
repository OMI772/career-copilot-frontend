import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PanelLeft } from 'lucide-react'
import { useCreateSession, useSession, useSessions } from '@/api/hooks'
import type { SubAgentId, UploadedFile } from '@/api/types'
import { Composer } from '@/components/chat/Composer'
import { ChatSidebar } from '@/components/chat/ChatSidebar'
import { MessageList } from '@/components/chat/MessageList'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useSendMessage } from '@/hooks/useSendMessage'
import { AGENTS } from '@/lib/agents'
import { QUICK_ACTIONS, type QuickAction } from '@/lib/quickActions'
import { cn } from '@/lib/utils'
import { useChatStore } from '@/store/chatStore'

const EMPTY: never[] = []

function EmptyState({ onQuickAction }: { onQuickAction: (a: QuickAction) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
      <div className="w-full max-w-2xl space-y-6 text-center">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">What are we working on?</h1>
          <p className="text-muted-foreground text-sm">The orchestrator sends your request to the right agent. Anything that leaves the app waits for your approval.</p>
        </div>
        <ul className="grid gap-3 text-left sm:grid-cols-2">
          {QUICK_ACTIONS.map((a) => {
            const meta = AGENTS[a.agent]
            const Icon = meta.icon
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onQuickAction(a)}
                  className={cn(
                    'bg-card hover:bg-accent/60 focus-visible:ring-ring/50 flex h-full w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-[3px]',
                  )}
                >
                  <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', meta.cls.softBg, meta.cls.text)}>
                    <Icon className="size-4.5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{a.label}</span>
                    <span className="text-muted-foreground block text-xs">{a.description}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

export function ChatPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const createSession = useCreateSession()
  const send = useSendMessage()
  const sessions = useSessions()
  const session = useSession(sessionId)

  const messages = useChatStore((s) => (sessionId ? s.messages[sessionId] : undefined)) ?? EMPTY
  const hydrated = useChatStore((s) => (sessionId ? sessionId in s.messages : false))
  const streaming = useChatStore((s) => (sessionId ? !!s.streams[sessionId] : false))

  useEffect(() => {
    if (sessionId && session.data) useChatStore.getState().hydrate(sessionId, session.data.messages)
  }, [sessionId, session.data])

  const title = sessions.data?.find((s) => s.id === sessionId)?.title ?? session.data?.title ?? 'New chat'

  async function handleSend(text: string, attachments: UploadedFile[], agent?: SubAgentId) {
    let id = sessionId
    if (!id) {
      const created = await createSession.mutateAsync({})
      id = created.id
      useChatStore.getState().hydrate(id, [])
      navigate(`/chat/${id}`)
    }
    void send(id, text, attachments, agent)
  }

  function handleQuickAction(a: QuickAction) {
    setSidebarOpen(false)
    if (a.mode === 'draft') useChatStore.getState().setDraft(a.prompt)
    else void handleSend(a.prompt, [], a.agent) // known target: skip the routing call
  }

  function handleNewChat() {
    setSidebarOpen(false)
    navigate('/chat')
    requestAnimationFrame(() => document.getElementById('chat-input')?.focus())
  }

  const sidebar = (
    <ChatSidebar onNewChat={handleNewChat} onQuickAction={handleQuickAction} onNavigate={() => setSidebarOpen(false)} disabled={streaming || createSession.isPending} />
  )

  const notFound = sessionId && session.isError && !hydrated
  const loading = sessionId && !hydrated && session.isPending

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="bg-muted/20 hidden w-72 shrink-0 border-r lg:block" aria-label="Chat sessions and quick actions">
        {sidebar}
      </aside>

      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="p-0">
          <SheetHeader className="border-b">
            <SheetTitle>Chats</SheetTitle>
            <SheetDescription className="sr-only">Sessions and quick actions</SheetDescription>
          </SheetHeader>
          {sidebar}
        </SheetContent>
      </Sheet>

      <section className="flex min-w-0 flex-1 flex-col" aria-label="Chat">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3 sm:px-4">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open sessions and quick actions" onClick={() => setSidebarOpen(true)}>
            <PanelLeft />
          </Button>
          <h1 className="truncate text-sm font-medium">{sessionId ? title : 'New chat'}</h1>
          {streaming && <span className="text-muted-foreground ml-auto text-xs">Responding…</span>}
        </div>

        {notFound ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p role="alert" className="font-medium">
              This session couldn't be loaded.
            </p>
            <p className="text-muted-foreground text-sm">{session.error?.message}</p>
            <Button asChild variant="outline">
              <Link to="/chat">Start a new chat</Link>
            </Button>
          </div>
        ) : loading ? (
          <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-6" aria-busy="true" aria-label="Loading conversation">
            <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : messages.length === 0 ? (
          <EmptyState onQuickAction={handleQuickAction} />
        ) : (
          <MessageList messages={messages} sessionId={sessionId!} />
        )}

        <div className="shrink-0 pt-2">
          <Composer sessionId={sessionId} streaming={streaming} onSend={handleSend} onStop={() => sessionId && useChatStore.getState().stop(sessionId)} />
        </div>
      </section>
    </div>
  )
}
