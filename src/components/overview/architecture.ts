import { MarkerType, type Edge, type Node } from '@xyflow/react'
import type { AgentId } from '@/api/types'
import { AGENTS } from '@/lib/agents'

export type ArchKind = 'client' | 'container' | 'agent' | 'approval' | 'infra' | 'group'
export type InfraIcon = 'storage' | 'security' | 'models' | 'server' | 'client'

export interface ArchNodeData extends Record<string, unknown> {
  kind: ArchKind
  title: string
  subtitle?: string
  agentId?: AgentId
  icon?: InfraIcon
  highlight?: boolean
}

export interface NodeDetail {
  title: string
  description: string
  bullets?: string[]
  tools?: string[]
  agentId?: AgentId
}

const W = 230 // standard node width

export const archNodes: Node<ArchNodeData>[] = [
  { id: 'client', type: 'arch', position: { x: 295, y: 0 }, data: { kind: 'client', title: 'You', subtitle: 'React front end (S3 + CloudFront)', icon: 'client' }, width: W },
  {
    id: 'aws',
    type: 'awsGroup',
    position: { x: 0, y: 120 },
    data: { kind: 'group', title: 'AWS' },
    width: 820,
    height: 650,
    selectable: false,
  },
  { id: 'fastapi', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 295, y: 50 }, data: { kind: 'container', title: 'FastAPI', subtitle: 'Docker on ECS Fargate · Google ADK runner', icon: 'server' }, width: W },
  { id: 'orchestrator', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 295, y: 170 }, data: { kind: 'agent', agentId: 'orchestrator', title: 'Orchestrator', subtitle: 'Routes by intent', highlight: true }, width: W },
  { id: 'resume', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 25, y: 300 }, data: { kind: 'agent', agentId: 'resume', title: AGENTS.resume.name, subtitle: 'Rewords, never invents' }, width: W },
  { id: 'interview', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 25, y: 420 }, data: { kind: 'agent', agentId: 'interview', title: AGENTS.interview.name, subtitle: 'Quiz · score · weak spots' }, width: W },
  { id: 'apply', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 565, y: 300 }, data: { kind: 'agent', agentId: 'apply', title: AGENTS.apply.name, subtitle: 'Draft · track · you submit' }, width: W },
  { id: 'linkedin', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 565, y: 420 }, data: { kind: 'agent', agentId: 'linkedin', title: AGENTS.linkedin.name, subtitle: 'Post + PDF + guardrails' }, width: W },
  { id: 'storage', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 25, y: 555 }, data: { kind: 'infra', title: 'S3 + Postgres', subtitle: 'Resumes & PDFs (S3) · data (Neon Postgres)', icon: 'storage' }, width: W },
  { id: 'platform', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 295, y: 555 }, data: { kind: 'infra', title: 'Cognito · Secrets Manager · CloudWatch · IAM', subtitle: 'Login · keys · logs · least privilege', icon: 'security' }, width: W },
  { id: 'models', type: 'arch', parentId: 'aws', extent: 'parent', position: { x: 565, y: 555 }, data: { kind: 'infra', title: 'Models', subtitle: 'Gemini or Claude on Bedrock (one config)', icon: 'models' }, width: W },
  { id: 'approval', type: 'arch', position: { x: 880, y: 470 }, data: { kind: 'approval', title: 'Your approval', subtitle: 'Approve · Edit · Reject' }, width: 200 },
]

const arrow = (color: string) => ({ type: MarkerType.ArrowClosed, color, width: 18, height: 18 })

function agentEdge(target: 'resume' | 'interview' | 'apply' | 'linkedin', targetHandle: 'left' | 'right'): Edge {
  const color = AGENTS[target].hex
  return {
    id: `orchestrator-${target}`,
    source: 'orchestrator',
    sourceHandle: 'bottom',
    target,
    targetHandle,
    type: 'smoothstep',
    animated: true,
    style: { stroke: color, strokeWidth: 2 },
    markerEnd: arrow(color),
  }
}

const neutral = '#94a3b8'
const warning = '#f59e0b'

export const archEdges: Edge[] = [
  { id: 'client-fastapi', source: 'client', sourceHandle: 'bottom', target: 'fastapi', targetHandle: 'top', label: 'HTTPS + SSE', style: { stroke: neutral, strokeWidth: 2 }, markerEnd: arrow(neutral) },
  { id: 'fastapi-orchestrator', source: 'fastapi', sourceHandle: 'bottom', target: 'orchestrator', targetHandle: 'top', style: { stroke: AGENTS.orchestrator.hex, strokeWidth: 2 }, markerEnd: arrow(AGENTS.orchestrator.hex) },
  agentEdge('resume', 'right'),
  agentEdge('interview', 'right'),
  agentEdge('apply', 'left'),
  agentEdge('linkedin', 'left'),
  { id: 'apply-approval', source: 'apply', sourceHandle: 'right', target: 'approval', targetHandle: 'left', type: 'smoothstep', style: { stroke: warning, strokeWidth: 2, strokeDasharray: '6 4' }, markerEnd: arrow(warning) },
  { id: 'linkedin-approval', source: 'linkedin', sourceHandle: 'right', target: 'approval', targetHandle: 'left', type: 'smoothstep', style: { stroke: warning, strokeWidth: 2, strokeDasharray: '6 4' }, markerEnd: arrow(warning) },
  { id: 'interview-storage', source: 'interview', sourceHandle: 'bottom', target: 'storage', targetHandle: 'top', style: { stroke: neutral, strokeDasharray: '3 4' } },
]

export const nodeDetails: Record<string, NodeDetail> = {
  client: {
    title: 'You (front end)',
    description: 'This React SPA. It is built to static files and served from S3 behind CloudFront. It talks to the backend over HTTPS; chat replies stream back as Server-Sent Events.',
    bullets: ['Chat with streaming, agent badges and an agent trace', 'Approval cards for anything that leaves the app', 'Applications and interview history views'],
  },
  aws: {
    title: 'AWS',
    description: 'Everything server-side runs in one AWS account.',
  },
  fastapi: {
    title: 'FastAPI on ECS Fargate',
    description: 'A Docker container running FastAPI and the Google ADK runner. It exposes the REST + SSE API in API_CONTRACT.md and turns ADK events into stream events.',
    bullets: ['POST /sessions/{id}/messages streams ADK events as SSE', 'POST /approvals/{id} runs the approved action, then resumes the agent', 'Stateless tasks; sessions and data live in Postgres (Neon)', 'Cognito JWT on every request'],
  },
  orchestrator: {
    title: AGENTS.orchestrator.name,
    agentId: 'orchestrator',
    description: AGENTS.orchestrator.purpose,
    tools: AGENTS.orchestrator.tools,
    bullets: ['Root ADK agent with four sub-agents', 'Emits agent_routed when it transfers control'],
  },
  resume: { title: AGENTS.resume.name, agentId: 'resume', description: AGENTS.resume.purpose, tools: AGENTS.resume.tools },
  interview: { title: AGENTS.interview.name, agentId: 'interview', description: AGENTS.interview.purpose, tools: AGENTS.interview.tools },
  apply: { title: AGENTS.apply.name, agentId: 'apply', description: AGENTS.apply.purpose, tools: AGENTS.apply.tools, bullets: ['Assisted apply: approving finalises the packet; you submit on the job site and click "I\'ve submitted"', 'Job boards have no candidate-side submit API, so nothing is auto-submitted'] },
  linkedin: { title: AGENTS.linkedin.name, agentId: 'linkedin', description: AGENTS.linkedin.purpose, tools: AGENTS.linkedin.tools, bullets: ['Pauses with approval_required; the agent has no publish tool', 'On approval, backend code publishes the stored payload via LinkedIn\'s API'] },
  approval: {
    title: 'Your approval',
    description: 'Human-in-the-loop gate. The Apply and LinkedIn agents stop and send an approval request with a preview. Nothing is submitted or posted until you approve; you can also edit or reject.',
    bullets: ['Apply: company, role, cover letter, screening answers', 'LinkedIn: post text, learning PDF, guardrail results'],
  },
  storage: {
    title: 'S3 + Neon Postgres',
    description: 'S3 holds uploaded resumes, tailored resumes and generated PDFs. Neon (serverless Postgres) holds chat sessions (ADK\'s built-in SQL session store), applications, approvals, interview scores and learnings. Neon is a separate service, not inside your AWS account; its project runs in the same AWS region and its connection string lives in Secrets Manager.',
    bullets: ['S3: users/{id}/uploads, tailored/, learning-pdfs/', 'Postgres: one schema, every row keyed by user_id', 'pgvector available later if RAG is needed'],
  },
  platform: {
    title: 'Cognito · Secrets Manager · CloudWatch · IAM',
    description: 'Cognito handles sign-in (one user now, sign-up disabled; free up to 10,000 monthly users on the Lite/Essentials tiers). Model API keys, the Neon connection string and the LinkedIn app secret live in Secrets Manager. Logs, traces and metrics go to CloudWatch. The Fargate task role gets least-privilege IAM access to its bucket and secrets only.',
  },
  models: {
    title: 'Models',
    description: 'Gemini, or Claude on Amazon Bedrock, chosen by one config value. ADK abstracts the model, so agents do not change when the model does.',
  },
}
