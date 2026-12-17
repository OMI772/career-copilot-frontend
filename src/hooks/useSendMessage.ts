import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useApi } from '@/api/ApiProvider'
import { queryKeys } from '@/api/hooks'
import type { SubAgentId, UploadedFile } from '@/api/types'
import { useChatStore } from '@/store/chatStore'

let localId = 0
const tempId = (p: string) => `local_${p}_${Date.now()}_${localId++}`

/** Sends a message and folds the event stream into the chat store. */
export function useSendMessage() {
  const api = useApi()
  const qc = useQueryClient()

  return useCallback(
    async (sessionId: string, text: string, attachments: UploadedFile[] = [], agent?: SubAgentId) => {
      const store = useChatStore.getState()
      if (store.streams[sessionId]) return // one turn at a time per session

      const now = new Date().toISOString()
      store.addMessage(sessionId, { id: tempId('u'), role: 'user', content: text, created_at: now, attachments, status: 'done' })
      const assistantId = tempId('a')
      store.addMessage(sessionId, { id: assistantId, role: 'assistant', agent: null, content: '', created_at: now, tool_calls: [], routing: null, approval: null, status: 'streaming' })

      const ctrl = new AbortController()
      store.setStream(sessionId, ctrl)
      let first = true
      try {
        for await (const ev of api.sendMessage(sessionId, { text, attachment_ids: attachments.map((a) => a.id), ...(agent ? { agent } : {}) }, { signal: ctrl.signal })) {
          useChatStore.getState().applyEvent(sessionId, assistantId, ev)
          if (first) {
            first = false
            qc.invalidateQueries({ queryKey: queryKeys.sessions, exact: true }) // pick up the auto-title
          }
        }
        // Stream ended without `done` (e.g. connection closed): don't leave it spinning.
        const msg = useChatStore.getState().messages[sessionId]?.find((m) => m.id === assistantId)
        if (msg?.status === 'streaming') useChatStore.getState().patchMessage(sessionId, assistantId, { status: 'done' })
      } catch (err) {
        const aborted = err instanceof DOMException && err.name === 'AbortError'
        useChatStore.getState().patchMessage(sessionId, assistantId, aborted ? { status: 'stopped' } : { status: 'error', error: err instanceof Error ? err.message : 'Something went wrong' })
      } finally {
        useChatStore.getState().setStream(sessionId, null)
        qc.invalidateQueries({ queryKey: queryKeys.sessions, exact: true })
        qc.invalidateQueries({ queryKey: queryKeys.applications })
      }
    },
    [api, qc],
  )
}
