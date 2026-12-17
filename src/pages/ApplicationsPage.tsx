import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowUpDown, CircleCheck, ExternalLink, LoaderCircle } from 'lucide-react'
import { useApplications, useUpdateApplication } from '@/api/hooks'
import type { Application, ApplicationStatus } from '@/api/types'
import { ScoreMeter, StatTile } from '@/components/StatTile'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn, formatDate } from '@/lib/utils'

const STATUS_META: Record<ApplicationStatus, { label: string; variant: 'secondary' | 'warning' | 'default' | 'success' | 'destructive' | 'outline' | 'info' }> = {
  draft: { label: 'Draft', variant: 'outline' },
  pending_approval: { label: 'Needs approval', variant: 'warning' },
  ready_to_submit: { label: 'Ready to submit', variant: 'info' },
  submitted: { label: 'Submitted', variant: 'secondary' },
  interviewing: { label: 'Interviewing', variant: 'default' },
  offer: { label: 'Offer', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'destructive' },
}

type SortKey = 'company' | 'applied_at' | 'match_score'
type Filter = 'all' | 'active' | ApplicationStatus

const ACTIVE: ApplicationStatus[] = ['submitted', 'interviewing', 'offer']

function compare(a: Application, b: Application, key: SortKey) {
  if (key === 'company') return a.company.localeCompare(b.company)
  if (key === 'match_score') return a.match_score - b.match_score
  return (a.applied_at ?? a.updated_at).localeCompare(b.applied_at ?? b.updated_at)
}

type SortState = { key: SortKey; dir: 'asc' | 'desc' }

function SortButton({ k, sort, onSort, children }: { k: SortKey; sort: SortState; onSort: (s: SortState) => void; children: React.ReactNode }) {
  const active = sort.key === k
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      className="hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded outline-none focus-visible:ring-[3px]"
      onClick={() => onSort({ key: k, dir: active && sort.dir === 'desc' ? 'asc' : 'desc' })}
    >
      {children}
      <Icon className="size-3.5" aria-hidden />
    </button>
  )
}

/** Assisted apply: you submit on the job site, then confirm here. */
function MarkSubmitted({ app }: { app: Application }) {
  const update = useUpdateApplication()
  if (app.status !== 'ready_to_submit') return null
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        size="sm"
        variant="outline"
        className="h-7"
        disabled={update.isPending}
        onClick={() => update.mutate({ id: app.id, req: { status: 'submitted' } })}
        aria-label={`Mark ${app.company} application as submitted`}
      >
        {update.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : <CircleCheck aria-hidden />} I've submitted
      </Button>
      {update.isError && (
        <span role="alert" className="text-destructive text-xs">
          {update.error.message}
        </span>
      )}
    </span>
  )
}

export function ApplicationsPage() {
  const { data, isPending, isError, error, refetch } = useApplications()
  const [sort, setSort] = useState<SortState>({ key: 'applied_at', dir: 'desc' })
  const [filter, setFilter] = useState<Filter>('all')

  const rows = useMemo(() => {
    const list = (data ?? []).filter((a) => (filter === 'all' ? true : filter === 'active' ? ACTIVE.includes(a.status) : a.status === filter))
    return list.sort((a, b) => compare(a, b, sort.key) * (sort.dir === 'asc' ? 1 : -1))
  }, [data, filter, sort])

  const stats = useMemo(() => {
    const all = data ?? []
    const avg = all.length ? Math.round(all.reduce((s, a) => s + a.match_score, 0) / all.length) : 0
    return {
      total: all.length,
      active: all.filter((a) => ACTIVE.includes(a.status)).length,
      interviewing: all.filter((a) => a.status === 'interviewing' || a.status === 'offer').length,
      pending: all.filter((a) => a.status === 'pending_approval').length,
      ready: all.filter((a) => a.status === 'ready_to_submit').length,
      avg,
    }
  }, [data])

  const ariaSort = (k: SortKey) => (sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') as 'ascending' | 'descending' | 'none'

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'pending_approval', label: 'Needs approval' },
    { id: 'ready_to_submit', label: 'Ready to submit' },
    { id: 'draft', label: 'Drafts' },
    { id: 'rejected', label: 'Rejected' },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Applications</h1>
            <p className="text-muted-foreground text-sm">Tracked by the Apply agent. You submit each application yourself; mark it here when you have.</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/chat">Prepare a new application</Link>
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Tracked" value={isPending ? '–' : stats.total} />
          <StatTile label="Active" value={isPending ? '–' : stats.active} hint="Submitted, interviewing or offer" />
          <StatTile label="Interviewing or offer" value={isPending ? '–' : stats.interviewing} />
          <StatTile label="Average match" value={isPending ? '–' : stats.avg} hint="Score out of 100" />
        </dl>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          {filters.map((f) => (
            <Button key={f.id} size="sm" variant={filter === f.id ? 'secondary' : 'ghost'} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
              {f.id === 'pending_approval' && stats.pending > 0 && <span className="bg-warning/30 rounded-full px-1.5 text-xs">{stats.pending}</span>}
              {f.id === 'ready_to_submit' && stats.ready > 0 && <span className="bg-primary/15 rounded-full px-1.5 text-xs">{stats.ready}</span>}
            </Button>
          ))}
        </div>

        {isError ? (
          <div role="alert" className="space-y-2 rounded-xl border p-6 text-center">
            <p className="font-medium">Couldn't load applications.</p>
            <p className="text-muted-foreground text-sm">{error.message}</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : isPending ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading applications">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border p-6 text-center text-sm">No applications match this filter.</p>
        ) : (
          <>
            {/* Cards on phones */}
            <ul className="space-y-3 sm:hidden">
              {rows.map((a) => (
                <li key={a.id} className="bg-card space-y-2 rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{a.company}</p>
                      <p className="text-muted-foreground text-sm">{a.role}</p>
                    </div>
                    <Badge variant={STATUS_META[a.status].variant}>{STATUS_META[a.status].label}</Badge>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {a.platform} · {a.applied_at ? `Applied ${formatDate(a.applied_at)}` : 'Not submitted'}
                  </p>
                  <ScoreMeter value={a.match_score} label={`Match score for ${a.company}`} />
                  <MarkSubmitted app={a} />
                </li>
              ))}
            </ul>

            {/* Table from sm up */}
            <div className="bg-card hidden rounded-xl border sm:block">
              <Table>
                <caption className="sr-only">Tracked job applications</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead aria-sort={ariaSort('company')}>
                      <SortButton k="company" sort={sort} onSort={setSort}>Company</SortButton>
                    </TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead aria-sort={ariaSort('applied_at')}>
                      <SortButton k="applied_at" sort={sort} onSort={setSort}>Date</SortButton>
                    </TableHead>
                    <TableHead aria-sort={ariaSort('match_score')} className="w-48">
                      <SortButton k="match_score" sort={sort} onSort={setSort}>Match score</SortButton>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.job_url ? (
                          <a href={a.job_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                            {a.company}
                            <ExternalLink className="text-muted-foreground size-3" aria-hidden />
                            <span className="sr-only">(job posting, opens in a new tab)</span>
                          </a>
                        ) : (
                          a.company
                        )}
                        <span className="text-muted-foreground block text-xs font-normal">{a.platform}</span>
                      </TableCell>
                      <TableCell className="max-w-64 truncate whitespace-normal">{a.role}</TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1.5">
                          <Badge variant={STATUS_META[a.status].variant}>{STATUS_META[a.status].label}</Badge>
                          <MarkSubmitted app={a} />
                        </div>
                      </TableCell>
                      <TableCell className={cn('tabular-nums', !a.applied_at && 'text-muted-foreground')}>
                        {a.applied_at ? formatDate(a.applied_at) : `Updated ${formatDate(a.updated_at)}`}
                      </TableCell>
                      <TableCell>
                        <ScoreMeter value={a.match_score} label={`Match score for ${a.company}`} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
