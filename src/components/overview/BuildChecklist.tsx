import { Check } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { useChecklistStore } from '@/store/checklistStore'
import { cn } from '@/lib/utils'

const BUILD_STEPS = [
  { id: 'resume', title: 'Resume agent', detail: 'Single agent + S3 tools. Proves the reword-only prompt and the event stream.' },
  { id: 'interview', title: 'Interview prep agent', detail: 'Adds DynamoDB writes (scores, weak spots) and multi-turn state.' },
  { id: 'orchestrator', title: 'Orchestrator', detail: 'Root agent routing to the two working sub-agents; agent_routed events.' },
  { id: 'apply-linkedin', title: 'Apply + LinkedIn agents', detail: 'Human-in-the-loop: approval_required and POST /approvals; guardrails.' },
  { id: 'deploy', title: 'Deploy', detail: 'FastAPI on ECS Fargate, front end on S3 + CloudFront, secrets and alarms.' },
]

export function BuildChecklist() {
  const { done, toggle } = useChecklistStore()
  const count = BUILD_STEPS.filter((s) => done[s.id]).length

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Progress value={(count / BUILD_STEPS.length) * 100} className="h-2 flex-1" aria-label={`${count} of ${BUILD_STEPS.length} steps done`} />
        <span className="text-muted-foreground text-sm tabular-nums">
          {count}/{BUILD_STEPS.length}
        </span>
      </div>
      <ol className="space-y-2">
        {BUILD_STEPS.map((s, i) => {
          const checked = !!done[s.id]
          return (
            <li key={s.id}>
              <label
                className={cn(
                  'hover:bg-accent/50 has-[:focus-visible]:ring-ring/50 flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-[3px]',
                  checked && 'bg-muted/40',
                )}
              >
                <input type="checkbox" className="peer sr-only" checked={checked} onChange={() => toggle(s.id)} />
                <span
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2',
                    checked ? 'bg-primary border-primary text-primary-foreground' : 'border-muted-foreground/40',
                  )}
                  aria-hidden
                >
                  {checked && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className={cn('block text-sm font-medium', checked && 'text-muted-foreground line-through')}>
                    <span className="text-muted-foreground mr-1.5 tabular-nums">{i + 1}.</span>
                    {s.title}
                  </span>
                  <span className="text-muted-foreground block text-xs">{s.detail}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
