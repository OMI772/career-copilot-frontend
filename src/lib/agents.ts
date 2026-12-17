import { Briefcase, FileText, Megaphone, MessagesSquare, Network, type LucideIcon } from 'lucide-react'
import type { AgentId } from '@/api/types'

export interface AgentMeta {
  id: AgentId
  name: string
  short: string
  purpose: string
  tools: string[]
  needsApproval: boolean
  icon: LucideIcon
  /** Hex used where CSS classes can't reach (React Flow edges, minimap). */
  hex: string
  /** Tailwind classes. Written out in full so Tailwind can see them. */
  cls: {
    text: string
    bg: string
    softBg: string
    border: string
    badge: string
  }
}

export const AGENTS: Record<AgentId, AgentMeta> = {
  orchestrator: {
    id: 'orchestrator',
    name: 'Orchestrator',
    short: 'Orchestrator',
    purpose: 'Reads each request, works out the intent and routes it to the right sub-agent. Keeps shared session state.',
    tools: ['transfer_to_agent', 'get_session_state'],
    needsApproval: false,
    icon: Network,
    hex: '#8b5cf6',
    cls: {
      text: 'text-violet-700 dark:text-violet-300',
      bg: 'bg-violet-600 dark:bg-violet-500',
      softBg: 'bg-violet-500/10',
      border: 'border-violet-500/40',
      badge: 'bg-violet-500/10 text-violet-700 border-violet-500/30 dark:text-violet-300',
    },
  },
  resume: {
    id: 'resume',
    name: 'Resume agent',
    short: 'Resume',
    purpose: 'Tailors your resume to a job description. Rewords and reorders real experience; never invents it, and lists gaps it left unfilled.',
    tools: ['read_resume_from_s3', 'parse_job_description', 'match_skills', 'save_tailored_resume'],
    needsApproval: false,
    icon: FileText,
    hex: '#3b82f6',
    cls: {
      text: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-600 dark:bg-blue-500',
      softBg: 'bg-blue-500/10',
      border: 'border-blue-500/40',
      badge: 'bg-blue-500/10 text-blue-700 border-blue-500/30 dark:text-blue-300',
    },
  },
  apply: {
    id: 'apply',
    name: 'Apply agent',
    short: 'Apply',
    purpose: 'Fetches the job posting and drafts your application packet (cover letter, screening answers). After you approve, you submit it yourself; it tracks the status.',
    tools: ['fetch_job_posting', 'compute_match_score', 'draft_application', 'request_approval', 'list_applications'],
    needsApproval: true,
    icon: Briefcase,
    hex: '#10b981',
    cls: {
      text: 'text-emerald-700 dark:text-emerald-300',
      bg: 'bg-emerald-600 dark:bg-emerald-500',
      softBg: 'bg-emerald-500/10',
      border: 'border-emerald-500/40',
      badge: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
    },
  },
  interview: {
    id: 'interview',
    name: 'Interview prep agent',
    short: 'Interview prep',
    purpose: 'Runs mock interviews, scores your answers against a rubric and tracks weak spots across sessions.',
    tools: ['load_weak_spots', 'generate_question', 'score_answer', 'save_interview_score'],
    needsApproval: false,
    icon: MessagesSquare,
    hex: '#ec4899',
    cls: {
      text: 'text-pink-700 dark:text-pink-300',
      bg: 'bg-pink-600 dark:bg-pink-500',
      softBg: 'bg-pink-500/10',
      border: 'border-pink-500/40',
      badge: 'bg-pink-500/10 text-pink-700 border-pink-500/30 dark:text-pink-300',
    },
  },
  linkedin: {
    id: 'linkedin',
    name: 'LinkedIn agent',
    short: 'LinkedIn',
    purpose: 'Turns your learnings into a post plus a short learning PDF, runs guardrail checks (confidential info, unbacked claims, tone), then waits for your approval. Publishing runs in backend code, not as an agent tool.',
    tools: ['get_learnings', 'generate_learning_pdf', 'run_guardrails', 'request_approval'],
    needsApproval: true,
    icon: Megaphone,
    hex: '#06b6d4',
    cls: {
      text: 'text-cyan-700 dark:text-cyan-300',
      bg: 'bg-cyan-600 dark:bg-cyan-500',
      softBg: 'bg-cyan-500/10',
      border: 'border-cyan-500/40',
      badge: 'bg-cyan-500/10 text-cyan-700 border-cyan-500/30 dark:text-cyan-300',
    },
  },
}

export const SUB_AGENTS = [AGENTS.resume, AGENTS.apply, AGENTS.interview, AGENTS.linkedin]
