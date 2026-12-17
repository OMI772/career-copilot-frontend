import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Background, Controls, ReactFlow } from '@xyflow/react'
import { AgentBadge } from '@/components/AgentBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { AGENTS } from '@/lib/agents'
import { archEdges, archNodes, nodeDetails } from './architecture'
import { ArchNode, AwsGroupNode, type ArchFlowNode } from './ArchNode'

const nodeTypes = { arch: ArchNode, awsGroup: AwsGroupNode }

export function ArchitectureDiagram() {
  const [selected, setSelected] = useState<string | null>(null)

  const nodes = useMemo<ArchFlowNode[]>(
    () => archNodes.map((n) => ({ ...n, focusable: false, data: { ...n.data, onOpen: setSelected, selected: n.id === selected } })),
    [selected],
  )
  const detail = selected ? nodeDetails[selected] : null

  return (
    <>
      <div className="h-[520px] w-full overflow-hidden rounded-xl border sm:h-[640px]" role="group" aria-label="Architecture diagram. Each node is a button that opens details.">
        <ReactFlow
          nodes={nodes}
          edges={archEdges}
          nodeTypes={nodeTypes}
          // A click handler also keeps React Flow from disabling pointer events on static nodes.
          onNodeClick={(_, node) => setSelected(node.id)}
          fitView
          fitViewOptions={{ padding: 0.08 }}
          minZoom={0.3}
          maxZoom={1.75}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          edgesFocusable={false}
          panOnScroll={false}
          zoomOnScroll={false}
          preventScrolling={false}
        >
          <Background gap={20} size={1} />
          <Controls showInteractive={false} position="bottom-left" />
        </ReactFlow>
      </div>

      <Sheet open={!!detail} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right">
          {detail && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">{detail.agentId && <AgentBadge agent={detail.agentId} />}</div>
                <SheetTitle className="text-lg">{detail.title}</SheetTitle>
                <SheetDescription>{detail.description}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5 overflow-y-auto px-4 pb-6 text-sm">
                {detail.agentId && AGENTS[detail.agentId].needsApproval && (
                  <Badge variant="warning">Needs your approval before acting</Badge>
                )}
                {detail.tools && (
                  <section className="space-y-2">
                    <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Tools</h3>
                    <ul className="flex flex-wrap gap-1.5">
                      {detail.tools.map((t) => (
                        <li key={t}>
                          <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">{t}</code>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {detail.bullets && (
                  <section className="space-y-2">
                    <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Notes</h3>
                    <ul className="list-disc space-y-1 pl-5">
                      {detail.bullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  </section>
                )}
                {detail.agentId && detail.agentId !== 'orchestrator' && (
                  <Button asChild variant="outline" size="sm">
                    <Link to="/chat">Try it in chat</Link>
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
