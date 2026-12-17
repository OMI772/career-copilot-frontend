import { useId, useState } from 'react'
import { CircleCheck, CircleX, ExternalLink, FileText, LoaderCircle, Pencil, ShieldAlert, TriangleAlert } from 'lucide-react'
import { useDecideApproval } from '@/api/hooks'
import type { ApplyEdits, ApplyPreview, ApprovalRecord, GuardrailResult, LinkedInPostEdits, LinkedInPostPreview } from '@/api/types'
import { AgentBadge } from '@/components/AgentBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { useChatStore } from '@/store/chatStore'
import { cn } from '@/lib/utils'

const GUARDRAIL_LABEL: Record<GuardrailResult['check'], string> = {
  confidential_info: 'No confidential info',
  unbacked_claims: 'No unbacked claims',
  tone: 'Tone',
}

function GuardrailRow({ g }: { g: GuardrailResult }) {
  const Icon = g.status === 'pass' ? CircleCheck : g.status === 'warn' ? TriangleAlert : CircleX
  return (
    <li className="flex gap-2">
      <Icon
        className={cn('mt-0.5 size-4 shrink-0', g.status === 'pass' && 'text-success', g.status === 'warn' && 'text-warning', g.status === 'fail' && 'text-destructive')}
        aria-hidden
      />
      <div className="min-w-0">
        <p className="font-medium">
          {GUARDRAIL_LABEL[g.check]} <span className="sr-only">status:</span>
          <span className={cn('ml-1 text-xs uppercase', g.status === 'pass' ? 'text-success' : g.status === 'warn' ? 'text-warning-foreground' : 'text-destructive')}>{g.status}</span>
        </p>
        <p className="text-muted-foreground text-xs">{g.detail}</p>
      </div>
    </li>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  )
}

function ApplyBody({ preview, editing, edits, setEdits }: { preview: ApplyPreview; editing: boolean; edits: ApplyEdits; setEdits: (e: ApplyEdits) => void }) {
  const coverId = useId()
  const answers = edits.answers ?? preview.answers
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Company">{preview.company}</Field>
        <Field label="Role">{preview.role}</Field>
        <Field label="Platform">{preview.platform}</Field>
        {preview.location && <Field label="Location">{preview.location}</Field>}
        <Field label="Resume">
          <span className="inline-flex items-center gap-1">
            <FileText className="size-3.5" aria-hidden />
            {preview.resume_filename}
          </span>
        </Field>
        <div>
          <dt className="text-muted-foreground text-xs">Match score</dt>
          <dd className="flex items-center gap-2 text-sm font-medium">
            <Progress value={preview.match_score} className="h-1.5 w-16" aria-label={`Match score ${preview.match_score} of 100`} />
            {preview.match_score}
          </dd>
        </div>
      </dl>
      <a href={preview.job_url} target="_blank" rel="noopener noreferrer" className="text-primary inline-flex items-center gap-1 text-sm underline-offset-2 hover:underline">
        View job posting <ExternalLink className="size-3.5" aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>

      <div className="space-y-1.5">
        <label htmlFor={coverId} className="text-muted-foreground text-xs font-medium">
          Cover letter
        </label>
        {editing ? (
          <Textarea id={coverId} value={edits.cover_letter ?? preview.cover_letter} onChange={(e) => setEdits({ ...edits, cover_letter: e.target.value })} className="min-h-40 text-sm" />
        ) : (
          <p id={coverId} className="bg-muted/50 rounded-md p-3 text-sm whitespace-pre-wrap">
            {edits.cover_letter ?? preview.cover_letter}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-muted-foreground text-xs font-medium">Screening answers</p>
        <ul className="divide-y rounded-md border text-sm">
          {answers.map((qa, i) => (
            <li key={qa.question} className="flex flex-col gap-1 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="text-muted-foreground">{qa.question}</span>
              {editing ? (
                <input
                  aria-label={`Answer: ${qa.question}`}
                  value={qa.answer}
                  onChange={(e) => setEdits({ ...edits, answers: answers.map((a, j) => (j === i ? { ...a, answer: e.target.value } : a)) })}
                  className="border-input focus-visible:ring-ring/50 h-8 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-[3px] sm:w-40"
                />
              ) : (
                <span className="font-medium">{qa.answer}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function LinkedInBody({ preview, editing, edits, setEdits }: { preview: LinkedInPostPreview; editing: boolean; edits: LinkedInPostEdits; setEdits: (e: LinkedInPostEdits) => void }) {
  const postId = useId()
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={postId} className="text-muted-foreground text-xs font-medium">
          Post text
        </label>
        {editing ? (
          <Textarea id={postId} value={edits.post_text ?? preview.post_text} onChange={(e) => setEdits({ ...edits, post_text: e.target.value })} className="min-h-48 text-sm" />
        ) : (
          <p id={postId} className="bg-muted/50 rounded-md p-3 text-sm whitespace-pre-wrap">
            {edits.post_text ?? preview.post_text}
          </p>
        )}
        <p className="text-primary text-sm">{preview.hashtags.join(' ')}</p>
      </div>

      <a
        href={preview.pdf_url}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-3 rounded-md border p-3 outline-none focus-visible:ring-[3px]"
      >
        <span className="bg-destructive/10 text-destructive flex size-9 items-center justify-center rounded-md text-[10px] font-bold">PDF</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{preview.pdf_title}</span>
          <span className="text-muted-foreground text-xs">{preview.pdf_pages} pages · learning notes</span>
        </span>
        <ExternalLink className="text-muted-foreground size-4" aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>

      <div className="space-y-2">
        <p className="text-muted-foreground text-xs font-medium">Guardrail check</p>
        <ul className="space-y-2.5 text-sm">
          {preview.guardrails.map((g) => (
            <GuardrailRow key={g.check} g={g} />
          ))}
        </ul>
      </div>
    </div>
  )
}

export function ApprovalCard({ sessionId, messageId, approval }: { sessionId: string; messageId: string; approval: ApprovalRecord }) {
  const decide = useDecideApproval()
  const [editing, setEditing] = useState(false)
  const [edits, setEdits] = useState<ApplyEdits | LinkedInPostEdits>({})
  const headingId = useId()

  const pending = approval.status === 'pending'
  const hasEdits = Object.keys(edits).length > 0
  const hardFail = approval.kind === 'linkedin_post' && approval.preview.guardrails.some((g) => g.status === 'fail')
  const approveBlocked = hardFail && !hasEdits
  const agent = approval.kind === 'apply' ? 'apply' : 'linkedin'

  async function submit(decision: 'approve' | 'reject') {
    const res = await decide.mutateAsync({ approvalId: approval.approval_id, req: { decision, edits: decision === 'approve' && hasEdits ? edits : undefined } })
    const store = useChatStore.getState()
    const preview = decision === 'approve' && hasEdits ? ({ ...approval.preview, ...edits } as ApprovalRecord['preview']) : undefined
    store.setApproval(sessionId, messageId, res.status, preview)
    store.addMessage(sessionId, { ...res.message, status: 'done' })
    setEditing(false)
  }

  return (
    <section
      aria-labelledby={headingId}
      className={cn('bg-card overflow-hidden rounded-xl border-2 shadow-sm', pending ? 'border-warning/60' : approval.status === 'approved' ? 'border-success/40' : 'border-border')}
    >
      <header className={cn('flex flex-wrap items-center gap-2 border-b px-4 py-3', pending ? 'bg-warning/10' : 'bg-muted/40')}>
        <ShieldAlert className={cn('size-4', pending ? 'text-warning' : 'text-muted-foreground')} aria-hidden />
        <h3 id={headingId} className="text-sm font-semibold">
          {pending ? 'Your approval needed' : 'Approval'}: {approval.kind === 'apply' ? 'job application' : 'LinkedIn post'}
        </h3>
        <AgentBadge agent={agent} />
        <Badge className="ml-auto capitalize" variant={approval.status === 'approved' ? 'success' : approval.status === 'rejected' ? 'destructive' : 'warning'}>
          {approval.status}
        </Badge>
      </header>

      <div className="p-4">
        {approval.kind === 'apply' ? (
          <ApplyBody preview={approval.preview} editing={editing && pending} edits={edits as ApplyEdits} setEdits={setEdits} />
        ) : (
          <LinkedInBody preview={approval.preview} editing={editing && pending} edits={edits as LinkedInPostEdits} setEdits={setEdits} />
        )}
      </div>

      {pending && (
        <footer className="bg-muted/30 flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-muted-foreground text-xs sm:mr-auto">
            {approveBlocked
              ? 'A guardrail check failed. Edit the post (it will be re-checked) or reject it.'
              : `Nothing is ${approval.kind === 'apply' ? 'submitted' : 'posted'} until you approve.`}
          </p>
          {decide.isError && (
            <p role="alert" className="text-destructive text-xs">
              {decide.error.message}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex-1 sm:flex-none" onClick={() => submit('reject')} disabled={decide.isPending}>
              <CircleX aria-hidden /> Reject
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none"
              aria-pressed={editing}
              onClick={() => {
                if (editing) setEdits({})
                setEditing(!editing)
              }}
              disabled={decide.isPending}
            >
              <Pencil aria-hidden /> {editing ? 'Discard edits' : 'Edit'}
            </Button>
            <Button variant="success" size="sm" className="flex-1 sm:flex-none" onClick={() => submit('approve')} disabled={decide.isPending || approveBlocked}>
              {decide.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : <CircleCheck aria-hidden />}
              {hasEdits ? 'Approve with edits' : 'Approve'}
            </Button>
          </div>
        </footer>
      )}
    </section>
  )
}
