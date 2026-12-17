import { MOCK_PDF_URL, seedApplications, seedInterviewSessions, seedSessions } from './mockData'
import {
  ApiError,
  type AgentId,
  type ApiClient,
  type ApplyPreview,
  type ApprovalDecisionRequest,
  type ApprovalDecisionResponse,
  type ApprovalExecution,
  type ApprovalRecord,
  type Application,
  type LinkedInPostEdits,
  type ApplyEdits,
  type LinkedInPostPreview,
  type Message,
  type SendMessageRequest,
  type SessionDetail,
  type StreamEvent,
  type StreamOptions,
  type SubAgentId,
  type ToolCall,
  type UpdateApplicationRequest,
  type UploadKind,
  type UploadedFile,
} from './types'

export interface MockClientOptions {
  /** Multiplies every simulated delay. 0 = instant (tests). Default 1. */
  speed?: number
  /** Simulate a failed LinkedIn publish (e.g. expired token) so the retry path can be exercised. */
  linkedinPublishFails?: boolean
}

let counter = 0
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}`
const iso = () => new Date().toISOString()
const clone = <T,>(v: T): T => structuredClone(v)

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    if (ms <= 0) return resolve()
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Split text into word-ish chunks so streaming looks natural. */
export function chunkText(text: string): string[] {
  return text.match(/\S+\s*|\s+/g) ?? []
}

// ---------------------------------------------------------------------------
// Intent routing (stands in for the orchestrator LLM)
// ---------------------------------------------------------------------------

type Scenario = 'resume' | 'interview_start' | 'interview_answer' | 'linkedin' | 'apply' | 'list_applications' | 'help'

/** Maps an explicit agent hint (quick actions) to a scenario, skipping keyword routing. */
export function scenarioForHint(agent: SubAgentId, text: string): Scenario {
  if (agent === 'apply') return /(show|list|track|status of).*(application)|my applications/i.test(text) ? 'list_applications' : 'apply'
  if (agent === 'interview') return 'interview_start'
  return agent
}

export function detectScenario(text: string, hasAttachments: boolean, lastAgent?: SubAgentId | null): Scenario {
  const t = text.toLowerCase()
  if (/(show|list|track|status of).*(application)|my applications/.test(t)) return 'list_applications'
  if (/linkedin|\bpost\b|learning pdf/.test(t)) return 'linkedin'
  if (/interview|quiz|mock|practi[cs]e/.test(t)) return 'interview_start'
  if (/\bapply\b|submit .*application|application (for|to)/.test(t)) return 'apply'
  if (/resume|\bcv\b|tailor|\bjd\b|job description/.test(t) || hasAttachments) return 'resume'
  if (lastAgent === 'interview' && t.trim().length > 25) return 'interview_answer'
  return 'help'
}

const SCENARIO_AGENT: Record<Scenario, SubAgentId | null> = {
  resume: 'resume',
  interview_start: 'interview',
  interview_answer: 'interview',
  linkedin: 'linkedin',
  apply: 'apply',
  list_applications: 'apply',
  help: null,
}

const ROUTE_REASON: Record<Scenario, string> = {
  resume: 'Request mentions a resume or job description: resume agent tailors it.',
  interview_start: 'User wants to practise: interview prep agent runs the quiz.',
  interview_answer: 'Active interview session: forwarding the answer for scoring.',
  linkedin: 'User wants to share learnings: LinkedIn agent drafts post + PDF.',
  apply: 'User wants to apply to a role: apply agent prepares the application.',
  list_applications: 'User asked about tracked applications: apply agent owns tracking.',
  help: '',
}

interface ToolStep {
  name: string
  args: Record<string, unknown>
  result: string
  ms?: number
}

interface Script {
  tools: ToolStep[]
  text: string
  approval?: Omit<ApprovalRecord, 'approval_id' | 'status'>
}

function buildScript(scenario: Scenario, ctx: { text: string; files: UploadedFile[]; applications: Application[] }): Script {
  const resumeFile = ctx.files.find((f) => f.kind === 'resume')?.filename ?? 'base-resume.pdf'
  const jdFile = ctx.files.find((f) => f.kind === 'jd')?.filename

  switch (scenario) {
    case 'resume':
      return {
        tools: [
          { name: 'read_resume_from_s3', args: { key: `resumes/me/${resumeFile}` }, result: 'Parsed 2 pages, 14 bullets, 23 skills' },
          { name: 'parse_job_description', args: { source: jdFile ?? 'pasted text' }, result: '12 requirements (9 must-have)' },
          { name: 'match_skills', args: { strategy: 'reword_only' }, result: '9 of 12 requirements backed by resume' },
          { name: 'save_tailored_resume', args: { key: 'resumes/me/tailored-acme-platform.pdf' }, result: 'Saved to S3' },
        ],
        text: `I tailored your resume for **Senior Frontend Engineer, Platform** at Acme. Match score: **82 / 100**.

### What I changed (reworded, not invented)
- **Design system bullet**: "Built shared React components" became "Led a 40-component **design system** adopted by 6 product teams" (both figures come from your original bullet).
- **Performance bullet**: moved to the top and phrased around **Core Web Vitals**, which the JD names explicitly.
- **Skills section**: reordered to put TypeScript, React and testing (Vitest, Playwright) first.

### Gaps I did *not* fill
The JD asks for these, but nothing on your resume backs them up, so I left them out:
- Kubernetes
- GraphQL federation

If you do have this experience, tell me where it happened and I'll add it in your own words.

Saved as \`tailored-acme-platform.pdf\`. Want me to **prepare an application** with it, or **start a mock interview** for this role?`,
      }

    case 'interview_start':
      return {
        tools: [
          { name: 'load_weak_spots', args: { user_id: 'me', limit: 3 }, result: 'Cache invalidation, quantifying impact' },
          { name: 'generate_question', args: { topic: 'System design', difficulty: 'senior', focus: 'cache invalidation' }, result: 'Question ready' },
        ],
        text: `Let's start. I'll ask **5 questions**, score each from 1 to 10, and track weak spots.

Last time you were weakest on **cache invalidation** and **quantifying impact in STAR answers**, so I'll lean on those.

**Question 1 of 5 (System design)**

You own a product page that reads prices from an API. Prices change a few times a day, but a stale price for more than 60 seconds is a legal problem. How would you design client and CDN caching?

*Reply with your answer. Aim for 2 to 4 minutes' worth.*`,
      }

    case 'interview_answer':
      return {
        tools: [
          { name: 'score_answer', args: { question_id: 'q1', rubric: 'system_design_senior' }, result: 'Score 6/10' },
          { name: 'save_interview_score', args: { topic: 'System design', score: 6 }, result: 'Saved' },
          { name: 'generate_question', args: { topic: 'Behavioral', focus: 'quantifying impact' }, result: 'Question ready' },
        ],
        text: `**Score: 6 / 10**

**What worked**
- You separated the CDN layer from the client cache.
- A short \`max-age\` with \`stale-while-revalidate\` is a reasonable default.

**What was missing**
- No **invalidation path** for the legal 60-second limit: consider \`s-maxage=30\` plus purge-on-write from the pricing service.
- You didn't say how the client learns that a price changed (polling interval, SSE or ETag revalidation).

Weak spot updated: *cache invalidation* (still open).

**Question 2 of 5 (Behavioral)**

Tell me about a project where you improved performance. What did you measure, and what changed in numbers?`,
      }

    case 'linkedin':
      return {
        tools: [
          { name: 'get_learnings', args: { source: 'chat + notes', window_days: 7 }, result: '4 key learnings' },
          { name: 'generate_learning_pdf', args: { title: 'Cache invalidation on the front end', pages: 3 }, result: 'PDF saved to S3 (3 pages)' },
          { name: 'run_guardrails', args: { checks: ['confidential_info', 'unbacked_claims', 'tone'] }, result: '2 passed, 1 warning', ms: 900 },
          { name: 'request_approval', args: { kind: 'linkedin_post' }, result: 'Waiting for you' },
        ],
        text: `I drafted a post and a 3-page learning PDF from this week's notes. The guardrail check found **one warning**: please review it before approving.

Nothing will be posted until you approve.`,
        approval: {
          kind: 'linkedin_post',
          preview: {
            post_text: `This week I went deep on cache invalidation, the "second hard problem" in computer science.

Three things that clicked for me:
1. stale-while-revalidate is a UX tool, not just a performance one.
2. Purge-on-write beats short TTLs when correctness matters.
3. ETags make polling cheap enough to be a valid choice.

I wrote up my notes as a short PDF, attached. It made our dashboard 40% faster.

What's your go-to caching pattern?`,
            hashtags: ['#webdev', '#frontend', '#caching', '#learninginpublic'],
            pdf_title: 'Cache invalidation on the front end',
            pdf_url: MOCK_PDF_URL,
            pdf_pages: 3,
            guardrails: [
              { check: 'confidential_info', status: 'pass', detail: 'No company names, internal URLs, metrics dashboards or customer data found.' },
              { check: 'unbacked_claims', status: 'warn', detail: '"It made our dashboard 40% faster": no source for this figure in your notes. Remove it or add where it came from.' },
              { check: 'tone', status: 'pass', detail: 'Professional and first-person; no hype words.' },
            ],
          } satisfies LinkedInPostPreview,
        },
      }

    case 'apply':
      return {
        tools: [
          { name: 'fetch_job_posting', args: { url: 'https://example.com/jobs/acme-platform' }, result: 'Acme · Senior Frontend Engineer, Platform' },
          { name: 'read_resume_from_s3', args: { key: 'resumes/me/tailored-acme-platform.pdf' }, result: 'Tailored resume found' },
          { name: 'compute_match_score', args: { resume: 'tailored-acme-platform.pdf' }, result: '82 / 100' },
          { name: 'draft_application', args: { platform: 'Greenhouse', fields: 7 }, result: '7 of 7 fields drafted' },
          { name: 'request_approval', args: { kind: 'apply' }, result: 'Waiting for you' },
        ],
        text: `Your application to **Acme** is ready, using the tailored resume. Match score: **82**.

I drafted all 7 fields. Check the cover letter and screening answers below. Once you approve, you submit it yourself on Greenhouse; I'll keep the tracking up to date.`,
        approval: {
          kind: 'apply',
          preview: {
            application_id: '', // assigned when the application row is created
            company: 'Acme',
            role: 'Senior Frontend Engineer, Platform',
            platform: 'Greenhouse',
            job_url: 'https://example.com/jobs/acme-platform',
            location: 'Remote (EU)',
            match_score: 82,
            resume_filename: 'tailored-acme-platform.pdf',
            cover_letter: `Hi Acme team,

I'm applying for the Senior Frontend Engineer, Platform role. For the past three years I've led a 40-component design system used by six product teams, and I own front-end performance budgets tracked against Core Web Vitals.

Your focus on developer experience for internal teams is the part of the role I'm most excited about.

Best regards`,
            answers: [
              { question: 'Are you authorized to work in the EU?', answer: 'Yes' },
              { question: 'Years of professional React experience', answer: '6' },
              { question: 'Notice period', answer: '1 month' },
            ],
          } satisfies ApplyPreview,
        },
      }

    case 'list_applications': {
      const rows = ctx.applications
        .map((a) => `| ${a.company} | ${a.role} | ${a.status.replaceAll('_', ' ')} | ${a.match_score} |`)
        .join('\n')
      const active = ctx.applications.filter((a) => ['submitted', 'interviewing', 'offer'].includes(a.status)).length
      return {
        tools: [{ name: 'list_applications', args: { user_id: 'me' }, result: `${ctx.applications.length} applications` }],
        text: `You're tracking **${ctx.applications.length} applications**; ${active} are active.

| Company | Role | Status | Match |
|---|---|---|---|
${rows}

The full list is on the [Applications page](/applications).`,
      }
    }

    case 'help':
    default:
      return {
        tools: [],
        text: `I'm the orchestrator. I send your request to the right specialist:

- **Resume agent**: tailors your resume to a job description (rewords only, never invents).
- **Apply agent**: prepares applications and tracks them; asks before submitting.
- **Interview prep agent**: quizzes you, scores answers, tracks weak spots.
- **LinkedIn agent**: turns learnings into a post and a PDF, with guardrails and your approval.

Try *"Tailor my resume for this JD"* or *"Start a mock interview"*.`,
      }
  }
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export function createMockClient({ speed = 1, linkedinPublishFails = false }: MockClientOptions = {}): ApiClient {
  const sessions = new Map<string, SessionDetail>(seedSessions().map((s) => [s.id, s]))
  const applications: Application[] = seedApplications()
  const interviewSessions = seedInterviewSessions()
  const uploads = new Map<string, UploadedFile>()
  /** approval_id -> where the approval lives */
  const approvals = new Map<string, { sessionId: string; messageId: string; applicationId?: string }>()

  let linkedinFailures = linkedinPublishFails
  const publishLinkedIn = (): ApprovalExecution => {
    if (linkedinFailures) return { status: 'failed', error: 'Your LinkedIn connection has expired. Reconnect LinkedIn, then retry.' }
    const urn = `urn:li:share:${Date.now()}`
    return { status: 'succeeded', external_ref: urn, external_url: `https://www.linkedin.com/feed/update/${urn}/` }
  }

  const wait = (ms: number, signal?: AbortSignal) => sleep(ms * speed, signal)
  const latency = () => wait(150 + Math.random() * 150)

  function getSessionOrThrow(id: string) {
    const s = sessions.get(id)
    if (!s) throw new ApiError(`Session ${id} not found`, 404)
    return s
  }

  return {
    kind: 'mock',

    async createSession(req = {}) {
      await latency()
      const s: SessionDetail = { id: uid('ses'), title: req.title?.trim() || 'New chat', created_at: iso(), updated_at: iso(), last_agent: null, messages: [] }
      sessions.set(s.id, s)
      const { messages: _messages, ...summary } = s
      return clone(summary)
    },

    async listSessions() {
      await latency()
      return [...sessions.values()]
        .map(({ messages: _messages, ...s }) => clone(s))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    },

    async getSession(id) {
      await latency()
      return clone(getSessionOrThrow(id))
    },

    async *sendMessage(sessionId: string, req: SendMessageRequest, opts: StreamOptions = {}): AsyncGenerator<StreamEvent> {
      const { signal } = opts
      const session = getSessionOrThrow(sessionId)
      const files = (req.attachment_ids ?? []).map((id) => uploads.get(id)).filter((f): f is UploadedFile => !!f)

      const userMsg: Message = { id: uid('msg'), role: 'user', content: req.text, created_at: iso(), attachments: files }
      session.messages.push(userMsg)
      if (session.title === 'New chat') session.title = req.text.slice(0, 48) || files[0]?.filename || 'New chat'
      session.updated_at = iso()

      const invocation_id = uid('inv')
      const base = (author: AgentId) => ({ id: uid('evt'), invocation_id, author, timestamp: iso() })

      const scenario = req.agent ? scenarioForHint(req.agent, req.text) : detectScenario(req.text, files.length > 0, session.last_agent)
      const reason = req.agent ? 'Requested directly (quick action); routing step skipped.' : ROUTE_REASON[scenario]
      const agent = SCENARIO_AGENT[scenario]
      const script = buildScript(scenario, { text: req.text, files, applications })

      const assistant: Message = {
        id: uid('msg'),
        role: 'assistant',
        agent,
        content: '',
        created_at: iso(),
        routing: agent ? { agent, reason } : null,
        tool_calls: [],
        approval: null,
      }
      const author: AgentId = agent ?? 'orchestrator'

      try {
        await wait(400, signal)
        if (agent) {
          yield { ...base('orchestrator'), type: 'agent_routed', agent, reason }
          await wait(300, signal)
        }

        for (const step of script.tools) {
          const call: ToolCall = { id: uid('tc'), name: step.name, args: step.args, status: 'running', author }
          assistant.tool_calls!.push(call)
          yield { ...base(author), type: 'tool_call', tool_call_id: call.id, name: call.name, args: call.args, status: 'running' }
          await wait(step.ms ?? 450 + Math.random() * 350, signal)
          call.status = 'success'
          call.result = step.result
          yield { ...base(author), type: 'tool_call', tool_call_id: call.id, name: call.name, args: call.args, status: 'success', result: step.result }
        }

        for (const piece of chunkText(script.text)) {
          await wait(18 + Math.random() * 22, signal)
          assistant.content += piece
          yield { ...base(author), type: 'token', text: piece }
        }

        if (script.approval) {
          const approval_id = uid('apr')
          const record = { ...script.approval, approval_id, status: 'pending' } as ApprovalRecord
          assistant.approval = record
          let applicationId: string | undefined
          if (record.kind === 'apply') {
            const p = record.preview
            applicationId = uid('app')
            p.application_id = applicationId
            applications.unshift({ id: applicationId, company: p.company, role: p.role, platform: p.platform, status: 'pending_approval', applied_at: null, updated_at: iso(), match_score: p.match_score, job_url: p.job_url })
          }
          approvals.set(approval_id, { sessionId, messageId: assistant.id, applicationId })
          await wait(250, signal)
          yield { ...base(author), type: 'approval_required', approval_id, kind: record.kind, preview: clone(record.preview) }
        }

        session.messages.push(assistant)
        if (agent) session.last_agent = agent
        session.updated_at = iso()
        yield { ...base(author), type: 'done', message_id: assistant.id }
      } catch (err) {
        // Keep whatever was produced before the abort, like a real backend would.
        if (assistant.content || assistant.tool_calls!.length) session.messages.push(assistant)
        throw err
      }
    },

    async decideApproval(approvalId: string, req: ApprovalDecisionRequest): Promise<ApprovalDecisionResponse> {
      await wait(700)
      const ref = approvals.get(approvalId)
      if (!ref) throw new ApiError(`Approval ${approvalId} not found`, 404)
      const session = getSessionOrThrow(ref.sessionId)
      const msg = session.messages.find((m) => m.id === ref.messageId)
      const record = msg?.approval
      if (!record) throw new ApiError('Approval record missing', 404)
      if (record.status !== 'pending') throw new ApiError(`Approval already ${record.status}`, 409)

      const approved = req.decision === 'approve'
      record.status = approved ? 'approved' : 'rejected'
      if (approved && req.edits) {
        if (record.kind === 'apply') Object.assign(record.preview, req.edits as ApplyEdits)
        else Object.assign(record.preview, req.edits as LinkedInPostEdits)
      }

      let content: string
      let execution: ApprovalExecution = { status: 'not_applicable' }
      const tool_calls: ToolCall[] = []
      if (record.kind === 'apply') {
        // Assisted apply: approval finalises the packet; you submit it yourself.
        const app = applications.find((a) => a.id === ref.applicationId)
        if (app) {
          app.status = approved ? 'ready_to_submit' : 'draft'
          app.updated_at = iso()
        }
        if (approved) {
          tool_calls.push({ id: uid('tc'), name: 'save_application', args: { status: 'ready_to_submit' }, status: 'success', result: 'Saved', author: 'apply' })
          content = `Your **${record.preview.company}** packet is final${req.edits ? ' (with your edits)' : ''}. Open the job posting, paste in the cover letter and answers, and submit it on ${record.preview.platform}. Then click **I've submitted** so I can track it.`
        } else {
          content = `Okay, the ${record.preview.company} application is saved as a draft. Nothing was finalised.`
        }
      } else if (approved) {
        execution = publishLinkedIn()
        tool_calls.push({
          id: uid('tc'),
          name: 'publish_linkedin_post',
          args: { media: 'pdf' },
          status: execution.status === 'succeeded' ? 'success' : 'error',
          result: execution.status === 'succeeded' ? 'Post published' : execution.error ?? 'Failed',
          author: 'linkedin',
        })
        content =
          execution.status === 'succeeded'
            ? `Posted to LinkedIn${req.edits ? ' with your edits' : ''}, with **${record.preview.pdf_title}** attached.`
            : `You approved the post, but publishing failed: ${execution.error} Nothing is live yet. Use **Retry** once that's fixed.`
      } else {
        content = 'Discarded the draft. Nothing was posted.'
      }
      record.execution = execution

      const followUp: Message = {
        id: uid('msg'),
        role: 'assistant',
        agent: record.kind === 'apply' ? 'apply' : 'linkedin',
        content,
        created_at: iso(),
        tool_calls,
      }
      session.messages.push(followUp)
      session.updated_at = iso()
      return { approval_id: approvalId, status: record.status, execution: clone(execution), message: clone(followUp) }
    },

    async retryApproval(approvalId: string): Promise<ApprovalDecisionResponse> {
      await wait(700)
      const ref = approvals.get(approvalId)
      if (!ref) throw new ApiError(`Approval ${approvalId} not found`, 404)
      const session = getSessionOrThrow(ref.sessionId)
      const record = session.messages.find((m) => m.id === ref.messageId)?.approval
      if (!record) throw new ApiError('Approval record missing', 404)
      if (record.status !== 'approved' || record.execution?.status !== 'failed') throw new ApiError('Only a failed, approved action can be retried', 409)

      linkedinFailures = false // pretend the user reconnected LinkedIn
      const execution = publishLinkedIn()
      record.execution = execution
      const followUp: Message = {
        id: uid('msg'),
        role: 'assistant',
        agent: 'linkedin',
        content: execution.status === 'succeeded' ? 'Retried and posted to LinkedIn.' : `Still failing: ${execution.error}`,
        created_at: iso(),
        tool_calls: [{ id: uid('tc'), name: 'publish_linkedin_post', args: { retry: true }, status: execution.status === 'succeeded' ? 'success' : 'error', result: execution.status, author: 'linkedin' }],
      }
      session.messages.push(followUp)
      return { approval_id: approvalId, status: 'approved', execution: clone(execution), message: clone(followUp) }
    },

    async uploadFile(file: File, kind: UploadKind) {
      await wait(500 + Math.min(file.size / 2000, 1500))
      const id = uid('upl')
      const rec: UploadedFile = {
        id,
        filename: file.name,
        kind,
        content_type: file.type || 'application/octet-stream',
        size: file.size,
        storage_key: `uploads/me/${id}/${file.name}`,
        url: null,
        created_at: iso(),
      }
      uploads.set(id, rec)
      return clone(rec)
    },

    async listApplications() {
      await latency()
      return clone(applications)
    },

    async updateApplication(id: string, req: UpdateApplicationRequest) {
      await latency()
      const app = applications.find((a) => a.id === id)
      if (!app) throw new ApiError(`Application ${id} not found`, 404)
      const allowed: Record<string, string[]> = {
        ready_to_submit: ['submitted', 'draft'],
        draft: ['submitted'],
        submitted: ['interviewing', 'rejected'],
        interviewing: ['offer', 'rejected'],
      }
      if (!allowed[app.status]?.includes(req.status)) throw new ApiError(`Can't change status from ${app.status} to ${req.status}`, 409)
      app.status = req.status
      if (req.status === 'submitted') app.applied_at = iso()
      app.updated_at = iso()
      return clone(app)
    },

    async listInterviewSessions() {
      await latency()
      return clone(interviewSessions)
    },
  }
}
