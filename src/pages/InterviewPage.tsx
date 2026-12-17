import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import { useInterviewSessions } from '@/api/hooks'
import { AgentBadge } from '@/components/AgentBadge'
import { ScoreMeter, StatTile } from '@/components/StatTile'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'

export function InterviewPage() {
  const { data, isPending, isError, error, refetch } = useInterviewSessions()

  const summary = useMemo(() => {
    const sessions = data ?? []
    const counts = new Map<string, number>()
    sessions.forEach((s) => s.weak_spots.forEach((w) => counts.set(w, (counts.get(w) ?? 0) + 1)))
    const recurring = [...counts.entries()].sort((a, b) => b[1] - a[1])
    const topicTotals = new Map<string, { sum: number; n: number }>()
    sessions.forEach((s) =>
      s.topics.forEach((t) => {
        const cur = topicTotals.get(t.topic) ?? { sum: 0, n: 0 }
        topicTotals.set(t.topic, { sum: cur.sum + t.score, n: cur.n + 1 })
      }),
    )
    const topics = [...topicTotals.entries()].map(([topic, v]) => ({ topic, avg: Math.round(v.sum / v.n), sessions: v.n })).sort((a, b) => a.avg - b.avg)
    const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
    const last = sorted.at(-1)
    return { recurring, topics, latest: last?.overall_score, latestTitle: last?.title, count: sessions.length }
  }, [data])

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">Interview prep</h1>
            <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
              Scores and weak spots tracked by the <AgentBadge agent="interview" />
            </p>
          </div>
          <Button asChild size="sm">
            <Link to="/chat">Start a mock interview</Link>
          </Button>
        </div>

        {isError ? (
          <div role="alert" className="space-y-2 rounded-xl border p-6 text-center">
            <p className="font-medium">Couldn't load interview sessions.</p>
            <p className="text-muted-foreground text-sm">{error.message}</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : isPending ? (
          <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Loading interview sessions">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-56" />
            ))}
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <StatTile label="Sessions" value={summary.count} />
              <StatTile
                label="Latest overall score"
                value={summary.latest ?? '–'}
                hint={summary.latestTitle}
              />
              <StatTile label="Open weak spots" value={summary.recurring.length} className="col-span-2 md:col-span-1" />
            </dl>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Average score by topic</CardTitle>
                  <CardDescription>Across all sessions, weakest first.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    {summary.topics.map((t) => (
                      <li key={t.topic} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm">
                        <span className="truncate">
                          {t.topic}
                          <span className="text-muted-foreground block text-xs">
                            {t.sessions} session{t.sessions === 1 ? '' : 's'}
                          </span>
                        </span>
                        <ScoreMeter value={t.avg} label={`${t.topic} average score`} />
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recurring weak spots</CardTitle>
                  <CardDescription>What the agent will keep asking about.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {summary.recurring.map(([spot, n]) => (
                      <li key={spot} className="flex items-center gap-2 text-sm">
                        <TriangleAlert className="text-warning size-4 shrink-0" aria-hidden />
                        <span className="flex-1">{spot}</span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {n} session{n === 1 ? '' : 's'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>

            <section aria-labelledby="past-heading" className="space-y-3">
              <h2 id="past-heading" className="text-lg font-semibold">
                Past sessions
              </h2>
              <ul className="grid gap-4 md:grid-cols-2">
                {data.map((s) => (
                  <li key={s.id}>
                    <Card className="h-full">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <CardTitle className="text-base">{s.title}</CardTitle>
                            <CardDescription>
                              {s.role} · <time dateTime={s.date}>{formatDate(s.date)}</time>
                            </CardDescription>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-semibold tabular-nums">{s.overall_score}</p>
                            <p className="text-muted-foreground text-xs">overall / 100</p>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <ul className="space-y-2" aria-label="Scores per topic">
                          {s.topics.map((t) => (
                            <li key={t.topic} className="grid grid-cols-[minmax(0,8rem)_1fr] items-center gap-3 text-sm">
                              <span className="truncate">
                                {t.topic} <span className="text-muted-foreground text-xs">({t.questions}q)</span>
                              </span>
                              <ScoreMeter value={t.score} label={`${t.topic} score`} />
                            </li>
                          ))}
                        </ul>
                        <div className="space-y-1.5">
                          <p className="text-muted-foreground text-xs font-medium">Weak spots</p>
                          <ul className="flex flex-wrap gap-1.5">
                            {s.weak_spots.map((w) => (
                              <li key={w} className="border-warning/40 bg-warning/10 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs">
                                <TriangleAlert className="text-warning size-3" aria-hidden /> {w}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
