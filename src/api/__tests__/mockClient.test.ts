import { describe, expect, it } from 'vitest'
import { createMockClient, detectScenario } from '../mockClient'
import type { StreamEvent } from '../types'

async function run(iter: AsyncIterable<StreamEvent>) {
  const events: StreamEvent[] = []
  for await (const e of iter) events.push(e)
  return events
}

describe('detectScenario', () => {
  it.each([
    ['Tailor my resume for this JD', 'resume'],
    ['Start a mock interview', 'interview_start'],
    ['Draft a LinkedIn post about what I learned', 'linkedin'],
    ['Show my applications', 'list_applications'],
    ['Apply to the Acme platform role', 'apply'],
    ['hello', 'help'],
  ])('%s -> %s', (text, expected) => {
    expect(detectScenario(text, false)).toBe(expected)
  })

  it('routes uploads without keywords to the resume agent', () => {
    expect(detectScenario('here you go', true)).toBe('resume')
  })
})

describe('mock client streaming', () => {
  it('emits routing, tool calls, tokens and done in order', async () => {
    const api = createMockClient({ speed: 0 })
    const session = await api.createSession()
    const events = await run(api.sendMessage(session.id, { text: 'Tailor my resume for this JD' }))

    expect(events[0]).toMatchObject({ type: 'agent_routed', agent: 'resume', author: 'orchestrator' })
    expect(events.at(-1)?.type).toBe('done')
    const tools = events.filter((e) => e.type === 'tool_call')
    expect(tools.some((e) => e.type === 'tool_call' && e.name === 'read_resume_from_s3' && e.status === 'success')).toBe(true)
    const text = events.flatMap((e) => (e.type === 'token' ? [e.text] : [])).join('')
    expect(text).toContain('Gaps I did *not* fill')

    const detail = await api.getSession(session.id)
    expect(detail.messages.map((m) => m.role)).toEqual(['user', 'assistant'])
    expect(detail.messages[1].agent).toBe('resume')
  })

  it('requires approval before an application is submitted', async () => {
    const api = createMockClient({ speed: 0 })
    const session = await api.createSession()
    const events = await run(api.sendMessage(session.id, { text: 'Apply to the Acme platform role' }))
    const approval = events.find((e) => e.type === 'approval_required')
    expect(approval).toMatchObject({ kind: 'apply' })
    if (approval?.type !== 'approval_required') throw new Error('no approval')

    let apps = await api.listApplications()
    expect(apps.find((a) => a.company === 'Acme')?.status).toBe('pending_approval')

    const res = await api.decideApproval(approval.approval_id, { decision: 'approve', edits: { cover_letter: 'Edited' } })
    expect(res.status).toBe('approved')
    // Assisted apply: approval finalises the packet; nothing is executed for you.
    expect(res.execution.status).toBe('not_applicable')
    apps = await api.listApplications()
    const acme = apps.find((a) => a.company === 'Acme')!
    expect(acme.status).toBe('ready_to_submit')
    expect(acme.applied_at).toBeNull()

    const updated = await api.updateApplication(acme.id, { status: 'submitted' })
    expect(updated).toMatchObject({ status: 'submitted' })
    expect(updated.applied_at).not.toBeNull()
    await expect(api.updateApplication(acme.id, { status: 'offer' })).rejects.toMatchObject({ status: 409 })

    await expect(api.decideApproval(approval.approval_id, { decision: 'reject' })).rejects.toMatchObject({ status: 409 })
  })

  it('skips keyword routing when an agent hint is given', async () => {
    const api = createMockClient({ speed: 0 })
    const session = await api.createSession()
    // The text alone would route to the LinkedIn agent; the hint wins.
    const events = await run(api.sendMessage(session.id, { text: 'post', agent: 'interview' }))
    expect(events[0]).toMatchObject({ type: 'agent_routed', agent: 'interview' })
  })

  it('reports a failed LinkedIn publish separately from the decision, and retries it', async () => {
    const api = createMockClient({ speed: 0, linkedinPublishFails: true })
    const session = await api.createSession()
    const events = await run(api.sendMessage(session.id, { text: 'Draft a LinkedIn post' }))
    const approval = events.find((e) => e.type === 'approval_required')
    if (approval?.type !== 'approval_required') throw new Error('no approval')

    const res = await api.decideApproval(approval.approval_id, { decision: 'approve' })
    expect(res.status).toBe('approved')
    expect(res.execution).toMatchObject({ status: 'failed' })

    const retried = await api.retryApproval(approval.approval_id)
    expect(retried.execution).toMatchObject({ status: 'succeeded' })
    expect(retried.execution.external_url).toContain('linkedin.com')
    await expect(api.retryApproval(approval.approval_id)).rejects.toMatchObject({ status: 409 })
  })

  it('stops streaming when aborted', async () => {
    const api = createMockClient({ speed: 1 })
    const session = await api.createSession()
    const ctrl = new AbortController()
    const p = run(api.sendMessage(session.id, { text: 'Start a mock interview' }, { signal: ctrl.signal }))
    ctrl.abort()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
  })
})
