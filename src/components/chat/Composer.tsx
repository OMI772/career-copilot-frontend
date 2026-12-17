import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ClipboardPaste, FileText, FileUp, LoaderCircle, Paperclip, Send, Square, X } from 'lucide-react'
import { useUploadFile } from '@/api/hooks'
import type { UploadKind, UploadedFile } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { useChatStore } from '@/store/chatStore'
import { UPLOAD_LIMITS as LIMITS, validateFile } from '@/lib/files'
import { cn } from '@/lib/utils'

interface PendingFile {
  key: string
  filename: string
  kind: UploadKind
  uploaded?: UploadedFile
  error?: string
}

interface ComposerProps {
  sessionId?: string
  streaming: boolean
  onSend: (text: string, attachments: UploadedFile[]) => void
  onStop: () => void
}

export function Composer({ sessionId, streaming, onSend, onStop }: ComposerProps) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState<PendingFile[]>([])
  const [pasteOpen, setPasteOpen] = useState(false)
  const [jdText, setJdText] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const pickKind = useRef<UploadKind>('resume')
  const upload = useUploadFile()
  const hintId = useId()

  // Quick actions can drop a draft into the composer.
  useEffect(() => {
    const take = (draft: string | null) => {
      if (draft === null) return
      setText(draft)
      useChatStore.getState().setDraft(null)
      requestAnimationFrame(() => {
        const el = textareaRef.current
        el?.focus()
        el?.setSelectionRange(draft.length, draft.length)
      })
    }
    take(useChatStore.getState().draft) // a draft set before mount (e.g. on a new chat)
    return useChatStore.subscribe((s) => take(s.draft))
  }, [])

  const uploading = files.some((f) => !f.uploaded && !f.error)
  const ready = files.flatMap((f) => (f.uploaded ? [f.uploaded] : []))
  const canSend = !streaming && !uploading && (text.trim().length > 0 || ready.length > 0)

  async function addFile(file: File, kind: UploadKind) {
    const key = `${file.name}-${Date.now()}`
    const err = validateFile(file, kind)
    setFiles((fs) => [...fs, { key, filename: file.name, kind, error: err ?? undefined }])
    if (err) return
    try {
      const uploaded = await upload.mutateAsync({ file, kind, sessionId })
      setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, uploaded } : f)))
    } catch (e) {
      setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, error: e instanceof Error ? e.message : 'Upload failed' } : f)))
    }
  }

  function openPicker(kind: UploadKind) {
    pickKind.current = kind
    if (fileInput.current) {
      fileInput.current.accept = LIMITS[kind].accept
      fileInput.current.click()
    }
  }

  function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!canSend) return
    const fallback = ready.some((f) => f.kind === 'jd') ? 'Tailor my resume for this job description.' : 'Here is my resume.'
    onSend(text.trim() || fallback, ready)
    setText('')
    setFiles([])
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-3xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="bg-card focus-within:border-ring focus-within:ring-ring/30 rounded-2xl border shadow-sm transition-shadow focus-within:ring-[3px]">
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-2 px-3 pt-3" aria-label="Attached files">
            {files.map((f) => (
              <li
                key={f.key}
                className={cn('bg-muted inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs', f.error && 'border-destructive/50 bg-destructive/10')}
              >
                {f.uploaded ? <FileText className="size-3.5" aria-hidden /> : f.error ? null : <LoaderCircle className="size-3.5 animate-spin" aria-label="Uploading" />}
                <span className="max-w-40 truncate">{f.filename}</span>
                <span className="text-muted-foreground uppercase">{f.kind}</span>
                {f.error && <span className="text-destructive">{f.error}</span>}
                <button
                  type="button"
                  className="hover:bg-background focus-visible:ring-ring/50 rounded p-0.5 outline-none focus-visible:ring-2"
                  aria-label={`Remove ${f.filename}`}
                  onClick={() => setFiles((fs) => fs.filter((x) => x.key !== f.key))}
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <label htmlFor="chat-input" className="sr-only">
          Message Career Copilot
        </label>
        <Textarea
          id="chat-input"
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder="Ask to tailor your resume, prep for an interview, apply, or draft a post…"
          aria-describedby={hintId}
          className="max-h-48 min-h-12 resize-none border-0 bg-transparent px-4 pt-3 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />

        <div className="flex items-center gap-1 px-2 pb-2">
          <input
            ref={fileInput}
            type="file"
            className="hidden"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) addFile(file, pickKind.current)
              e.target.value = ''
            }}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Attach a resume or job description">
                <Paperclip />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              <DropdownMenuLabel>Attach</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => openPicker('resume')}>
                <FileUp aria-hidden /> Resume (PDF)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openPicker('jd')}>
                <FileUp aria-hidden /> Job description file
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPasteOpen(true)}>
                <ClipboardPaste aria-hidden /> Paste job description text
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <p id={hintId} className="text-muted-foreground hidden text-xs sm:block">
            Enter to send · Shift+Enter for a new line
          </p>
          <div className="ml-auto">
            {streaming ? (
              <Button type="button" size="icon-sm" variant="secondary" onClick={onStop} aria-label="Stop generating">
                <Square className="fill-current" />
              </Button>
            ) : (
              <Button type="submit" size="icon-sm" disabled={!canSend} aria-label="Send message">
                <Send />
              </Button>
            )}
          </div>
        </div>
      </div>

      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Paste job description</DialogTitle>
            <DialogDescription>The text is uploaded as a .txt file and attached to your next message.</DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Job description text" value={jdText} onChange={(e) => setJdText(e.target.value)} className="max-h-[50vh] min-h-48" placeholder="Paste the full job description here…" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasteOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={jdText.trim().length < 20}
              onClick={() => {
                const file = new File([jdText], 'job-description.txt', { type: 'text/plain' })
                addFile(file, 'jd')
                setJdText('')
                setPasteOpen(false)
              }}
            >
              Attach
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  )
}
