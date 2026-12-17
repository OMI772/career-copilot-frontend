import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { Cpu, Database, KeyRound, Monitor, Server, ShieldAlert } from 'lucide-react'
import { AGENTS } from '@/lib/agents'
import { cn } from '@/lib/utils'
import type { ArchNodeData, InfraIcon } from './architecture'

const INFRA_ICONS: Record<InfraIcon, typeof Cpu> = { storage: Database, security: KeyRound, models: Cpu, server: Server, client: Monitor }

/** Context passed via node data so the node's button can open the details panel. */
export type ArchFlowNode = Node<ArchNodeData & { onOpen?: (id: string) => void; selected?: boolean }>

const handleCls = '!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent'

export const ArchNode = memo(function ArchNode({ id, data }: NodeProps<ArchFlowNode>) {
  const agent = data.agentId ? AGENTS[data.agentId] : null
  const Icon = agent ? agent.icon : data.kind === 'approval' ? ShieldAlert : INFRA_ICONS[data.icon ?? 'server']

  return (
    <>
      {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
        <Handle
          key={`t-${side}`}
          id={side}
          type="target"
          position={Position[(side[0].toUpperCase() + side.slice(1)) as 'Top']}
          className={handleCls}
          isConnectable={false}
        />
      ))}
      {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
        <Handle
          key={`s-${side}`}
          id={side}
          type="source"
          position={Position[(side[0].toUpperCase() + side.slice(1)) as 'Top']}
          className={handleCls}
          isConnectable={false}
        />
      ))}
      <button
        type="button"
        onClick={() => data.onOpen?.(id)}
        aria-label={`${data.title}: show details`}
        aria-pressed={data.selected}
        className={cn(
          'nodrag nopan bg-card text-card-foreground focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left shadow-sm transition-shadow outline-none hover:shadow-md focus-visible:ring-2 focus-visible:ring-offset-2',
          agent ? agent.cls.border : 'border-border',
          data.kind === 'approval' && 'border-warning bg-warning/10 border-dashed',
          data.highlight && 'ring-4 ring-violet-500/25',
          data.selected && 'ring-ring ring-2',
        )}
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            agent ? cn(agent.cls.bg, 'text-white') : data.kind === 'approval' ? 'bg-warning text-black/80' : 'bg-muted text-foreground',
          )}
          aria-hidden
        >
          <Icon className="size-4.5" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm leading-snug font-semibold">{data.title}</span>
          {data.subtitle && <span className="text-muted-foreground block text-[11px] leading-tight">{data.subtitle}</span>}
        </span>
      </button>
    </>
  )
})

export const AwsGroupNode = memo(function AwsGroupNode({ data }: NodeProps<ArchFlowNode>) {
  return (
    <div className="h-full w-full rounded-2xl border-2 border-dashed border-orange-400/60 bg-orange-500/[0.03]">
      <button
        type="button"
        onClick={() => data.onOpen?.('aws')}
        className="nodrag nopan focus-visible:ring-ring m-3 inline-flex items-center gap-2 rounded-md bg-orange-500/10 px-2 py-1 text-xs font-semibold text-orange-700 outline-none focus-visible:ring-2 dark:text-orange-300"
        aria-label="AWS account: show details"
      >
        <span className="rounded bg-orange-500 px-1 text-[10px] font-bold text-white">AWS</span>
        ECS Fargate · S3 · DynamoDB · Secrets Manager · CloudWatch · IAM
      </button>
    </div>
  )
})
