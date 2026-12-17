import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ApiProvider } from '@/api/ApiProvider'
import { createMockClient } from '@/api/mockClient'
import type { ApiClient, ApprovalRecord } from '@/api/types'
import { useChatStore } from '@/store/chatStore'
import { ApprovalCard } from '../ApprovalCard'

const approval: ApprovalRecord = {
  approval_id: 'apr_1',
  kind: 'linkedin_post',
  status: 'pending',
  preview: {
    post_text: 'Original post',
    hashtags: ['#a'],
    pdf_title: 'Notes',
    pdf_url: '/mock/learning-notes.pdf',
    pdf_pages: 2,
    guardrails: [{ check: 'tone', status: 'pass', detail: 'ok' }],
  },
}

function setup(overrides: Partial<ApiClient> = {}, record: ApprovalRecord = approval) {
  const decideApproval = vi.fn<ApiClient['decideApproval']>().mockResolvedValue({
    approval_id: 'apr_1',
    status: 'approved',
    execution: { status: 'succeeded', external_ref: 'urn:li:share:1', external_url: 'https://www.linkedin.com/feed/update/urn:li:share:1/' },
    message: { id: 'm2', role: 'assistant', agent: 'linkedin', content: 'Posted', created_at: 't' },
  })
  const client = { ...createMockClient({ speed: 0 }), decideApproval, ...overrides }
  render(
    <ApiProvider client={client}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ApprovalCard sessionId="s1" messageId="m1" approval={record} />
        </MemoryRouter>
      </QueryClientProvider>
    </ApiProvider>,
  )
  return { decideApproval, user: userEvent.setup() }
}

describe('ApprovalCard', () => {
  it('sends nothing until a decision is made', () => {
    const { decideApproval } = setup()
    expect(screen.getByText('Original post')).toBeInTheDocument()
    expect(decideApproval).not.toHaveBeenCalled()
  })

  it('sends edits with an approval', async () => {
    const { decideApproval, user } = setup()
    await user.click(screen.getByRole('button', { name: /edit/i }))
    const box = screen.getByLabelText('Post text')
    await user.clear(box)
    await user.type(box, 'Edited post')
    await user.click(screen.getByRole('button', { name: /approve with edits/i }))
    await waitFor(() => expect(decideApproval).toHaveBeenCalledWith('apr_1', { decision: 'approve', edits: { post_text: 'Edited post' } }))
  })

  it('rejects without edits', async () => {
    const { decideApproval, user } = setup()
    await user.click(screen.getByRole('button', { name: /reject/i }))
    await waitFor(() => expect(decideApproval).toHaveBeenCalledWith('apr_1', { decision: 'reject', edits: undefined }))
  })

  it('blocks approval when a guardrail fails until the post is edited', async () => {
    const failing: ApprovalRecord = {
      ...approval,
      preview: { ...approval.preview, guardrails: [{ check: 'confidential_info', status: 'fail', detail: 'Internal URL' }] },
    } as ApprovalRecord
    const { user } = setup({}, failing)
    expect(screen.getByRole('button', { name: /^approve$/i })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /edit/i }))
    await user.type(screen.getByLabelText('Post text'), ' fixed')
    expect(screen.getByRole('button', { name: /approve with edits/i })).toBeEnabled()
  })

  it('shows a failed publish with a Retry button', async () => {
    const approved: ApprovalRecord = { ...approval, status: 'approved', execution: { status: 'failed', error: 'LinkedIn connection expired.' } } as ApprovalRecord
    const retryApproval = vi.fn<ApiClient['retryApproval']>().mockResolvedValue({
      approval_id: 'apr_1',
      status: 'approved',
      execution: { status: 'succeeded' },
      message: { id: 'm3', role: 'assistant', agent: 'linkedin', content: 'Retried', created_at: 't' },
    })
    const { user } = setup({ retryApproval }, approved)
    expect(screen.getByRole('alert')).toHaveTextContent('Approved, but publishing failed')
    expect(screen.queryByRole('button', { name: /^approve/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(retryApproval).toHaveBeenCalledWith('apr_1'))
  })
})

describe('ApprovalCard (assisted apply)', () => {
  it('lets you mark an approved application as submitted', async () => {
    const client = createMockClient({ speed: 0 })
    const app = (await client.listApplications()).find((a) => a.status === 'ready_to_submit')!
    const record: ApprovalRecord = {
      approval_id: 'apr_2',
      kind: 'apply',
      status: 'approved',
      execution: { status: 'not_applicable' },
      preview: {
        application_id: app.id,
        company: app.company,
        role: app.role,
        platform: app.platform,
        job_url: 'https://example.com/job',
        match_score: 70,
        resume_filename: 'r.pdf',
        cover_letter: 'Hello',
        answers: [{ question: 'Q', answer: 'A' }],
      },
    }
    useChatStore.setState({ messages: {} })
    render(
      <ApiProvider client={client}>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <ApprovalCard sessionId="s1" messageId="m1" approval={record} />
          </MemoryRouter>
        </QueryClientProvider>
      </ApiProvider>,
    )
    const user = userEvent.setup()
    expect(screen.getByText(/submit it yourself/i)).toBeInTheDocument()
    const button = await screen.findByRole('button', { name: /i've submitted/i })
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    expect(await screen.findByText(/marked as submitted/i)).toBeInTheDocument()
  })
})
