import { Link } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { ArchitectureDiagram } from '@/components/overview/ArchitectureDiagram'
import { BuildChecklist } from '@/components/overview/BuildChecklist'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AGENTS, SUB_AGENTS } from '@/lib/agents'
import { cn } from '@/lib/utils'

export function OverviewPage() {
  const Orch = AGENTS.orchestrator.icon
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-12">
        <section className="space-y-4">
          <Badge variant="secondary">Multi-agent job-search assistant</Badge>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Career Copilot</h1>
          <p className="text-muted-foreground max-w-3xl text-base sm:text-lg">
            One <span className={cn('font-medium', AGENTS.orchestrator.cls.text)}>orchestrator</span> reads each request and routes it to one of four specialist agents. They
            tailor your resume, prepare and track applications, run mock interviews, and turn what you learn into LinkedIn posts. Anything that leaves the app waits for your
            approval.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/chat">
                Open chat <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href="#architecture">See the architecture</a>
            </Button>
          </div>
        </section>

        <section aria-labelledby="agents-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="agents-heading" className="text-xl font-semibold">
              The agents
            </h2>
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <Orch className={cn('size-4', AGENTS.orchestrator.cls.text)} aria-hidden /> All routed by the orchestrator
            </p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SUB_AGENTS.map((a) => {
              const Icon = a.icon
              return (
                <li key={a.id}>
                  <Card className={cn('h-full gap-3 border-t-4', a.cls.border)}>
                    <CardHeader>
                      <div className="flex items-center gap-2">
                        <span className={cn('flex size-9 items-center justify-center rounded-lg text-white', a.cls.bg)} aria-hidden>
                          <Icon className="size-4.5" />
                        </span>
                        <CardTitle className="text-base">{a.name}</CardTitle>
                      </div>
                      <CardDescription>{a.purpose}</CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto space-y-2">
                      {a.needsApproval && (
                        <Badge variant="warning">
                          <ShieldCheck aria-hidden /> Needs your approval
                        </Badge>
                      )}
                      <p className="text-muted-foreground text-xs font-medium">Tools</p>
                      <ul className="flex flex-wrap gap-1">
                        {a.tools.map((t) => (
                          <li key={t}>
                            <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-[11px]">{t}</code>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        </section>

        <section id="architecture" aria-labelledby="arch-heading" className="scroll-mt-20 space-y-4">
          <div className="space-y-1">
            <h2 id="arch-heading" className="text-xl font-semibold">
              Architecture
            </h2>
            <p className="text-muted-foreground text-sm">Click any node for details. Drag to pan; use the controls to zoom.</p>
          </div>
          <ArchitectureDiagram />
          <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-xs" aria-label="Legend">
            {Object.values(AGENTS).map((a) => (
              <li key={a.id} className="flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-full', a.cls.bg)} aria-hidden /> {a.short}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span className="border-warning size-2.5 rounded-full border-2 border-dashed" aria-hidden /> Human approval
            </li>
          </ul>
        </section>

        <section aria-labelledby="build-heading" className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-2">
            <h2 id="build-heading" className="text-xl font-semibold">
              Build order
            </h2>
            <p className="text-muted-foreground text-sm">
              Each step adds one new moving part. The front end already runs against the mock API, so each backend step can be checked by flipping{' '}
              <code className="bg-muted rounded px-1 font-mono text-xs">VITE_USE_MOCK</code>. Progress is saved in this browser.
            </p>
          </div>
          <BuildChecklist />
        </section>
      </div>
    </div>
  )
}
