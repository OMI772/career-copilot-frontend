import type { SubAgentId } from '@/api/types'

export interface QuickAction {
  id: string
  label: string
  description: string
  agent: SubAgentId
  /** `send` posts the prompt right away; `draft` puts it in the composer for the user to finish. */
  mode: 'send' | 'draft'
  prompt: string
}

export const QUICK_ACTIONS: QuickAction[] = [
  { id: 'tailor', label: 'Tailor resume for a JD', description: 'Attach or paste a job description', agent: 'resume', mode: 'draft', prompt: 'Tailor my resume for this job description: ' },
  { id: 'interview', label: 'Start mock interview', description: 'Quiz, scores and weak spots', agent: 'interview', mode: 'send', prompt: 'Start a mock interview for my target role.' },
  { id: 'linkedin', label: 'Draft a LinkedIn post', description: 'Post + learning PDF, with guardrails', agent: 'linkedin', mode: 'send', prompt: 'Draft a LinkedIn post about what I learned this week.' },
  { id: 'applications', label: 'Show my applications', description: 'Status of everything tracked', agent: 'apply', mode: 'send', prompt: 'Show my applications.' },
]
