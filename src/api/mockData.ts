import type { Application, InterviewSession, SessionDetail } from './types'

const now = Date.now()
const daysAgo = (d: number, h = 0) => new Date(now - d * 86_400_000 - h * 3_600_000).toISOString()

export const MOCK_PDF_URL = '/mock/learning-notes.pdf'

export function seedApplications(): Application[] {
  return [
    { id: 'app_1', company: 'Stripe', role: 'Senior Frontend Engineer', platform: 'Greenhouse', status: 'interviewing', applied_at: daysAgo(12), updated_at: daysAgo(2), match_score: 86, job_url: 'https://example.com/jobs/stripe-sfe' },
    { id: 'app_2', company: 'Datadog', role: 'Software Engineer, UI Platform', platform: 'Lever', status: 'submitted', applied_at: daysAgo(6), updated_at: daysAgo(6), match_score: 78, job_url: 'https://example.com/jobs/datadog-ui' },
    { id: 'app_3', company: 'Canva', role: 'Frontend Engineer', platform: 'LinkedIn Easy Apply', status: 'rejected', applied_at: daysAgo(21), updated_at: daysAgo(9), match_score: 64, job_url: 'https://example.com/jobs/canva-fe' },
    { id: 'app_4', company: 'Atlassian', role: 'Senior Software Engineer', platform: 'Workday', status: 'offer', applied_at: daysAgo(34), updated_at: daysAgo(1), match_score: 91, job_url: 'https://example.com/jobs/atlassian-sse' },
    { id: 'app_5', company: 'Shopify', role: 'Staff Developer, Checkout', platform: 'Greenhouse', status: 'ready_to_submit', applied_at: null, updated_at: daysAgo(0, 5), match_score: 72, job_url: 'https://example.com/jobs/shopify-staff' },
    { id: 'app_6', company: 'Notion', role: 'Product Engineer', platform: 'Ashby', status: 'submitted', applied_at: daysAgo(3), updated_at: daysAgo(3), match_score: 81, job_url: 'https://example.com/jobs/notion-pe' },
  ]
}

export function seedInterviewSessions(): InterviewSession[] {
  return [
    {
      id: 'int_4', title: 'Stripe onsite prep', role: 'Senior Frontend Engineer', date: daysAgo(1), overall_score: 74,
      topics: [
        { topic: 'React & state', score: 88, questions: 3 },
        { topic: 'System design', score: 62, questions: 2 },
        { topic: 'Behavioral', score: 71, questions: 2 },
        { topic: 'Accessibility', score: 79, questions: 1 },
      ],
      weak_spots: ['Cache invalidation strategies', 'Quantifying impact in STAR answers'],
    },
    {
      id: 'int_3', title: 'System design drill', role: 'Senior Frontend Engineer', date: daysAgo(5), overall_score: 58,
      topics: [
        { topic: 'System design', score: 55, questions: 4 },
        { topic: 'Performance', score: 63, questions: 2 },
      ],
      weak_spots: ['Cache invalidation strategies', 'Back-pressure in real-time feeds', 'CDN edge caching trade-offs'],
    },
    {
      id: 'int_2', title: 'Behavioral warm-up', role: 'Software Engineer', date: daysAgo(9), overall_score: 69,
      topics: [
        { topic: 'Behavioral', score: 66, questions: 4 },
        { topic: 'Leadership', score: 73, questions: 2 },
      ],
      weak_spots: ['Quantifying impact in STAR answers', 'Handling disagreement with a manager'],
    },
    {
      id: 'int_1', title: 'React fundamentals', role: 'Frontend Engineer', date: daysAgo(14), overall_score: 82,
      topics: [
        { topic: 'React & state', score: 85, questions: 4 },
        { topic: 'TypeScript', score: 80, questions: 3 },
        { topic: 'Accessibility', score: 76, questions: 1 },
      ],
      weak_spots: ['ARIA live regions'],
    },
  ]
}

export function seedSessions(): SessionDetail[] {
  return [
    {
      id: 'ses_2',
      title: 'Mock interview: Stripe onsite',
      created_at: daysAgo(1, 2),
      updated_at: daysAgo(1),
      last_agent: 'interview',
      messages: [
        { id: 'msg_21', role: 'user', content: 'Start a mock interview for the Stripe senior frontend role.', created_at: daysAgo(1, 2) },
        {
          id: 'msg_22', role: 'assistant', agent: 'interview', created_at: daysAgo(1, 2),
          routing: { agent: 'interview', reason: 'User asked to practise for an interview.' },
          tool_calls: [
            { id: 'tc_21', name: 'load_weak_spots', args: { user_id: 'me' }, status: 'success', result: '2 weak spots found', author: 'interview' },
            { id: 'tc_22', name: 'generate_question', args: { topic: 'System design', difficulty: 'senior' }, status: 'success', result: 'Question generated', author: 'interview' },
          ],
          content:
            "Let's go. I'll ask 5 questions and score each one from 1 to 10.\n\n**Question 1 of 5 (System design)**\n\nDesign the client-side caching layer for a dashboard that shows live payment volumes. How do you keep it fresh without hammering the API?",
        },
      ],
    },
    {
      id: 'ses_1',
      title: 'Tailor resume for Datadog UI Platform',
      created_at: daysAgo(6, 3),
      updated_at: daysAgo(6),
      last_agent: 'resume',
      messages: [
        { id: 'msg_11', role: 'user', content: 'Tailor my resume for the Datadog UI Platform role. JD attached.', created_at: daysAgo(6, 3) },
        {
          id: 'msg_12', role: 'assistant', agent: 'resume', created_at: daysAgo(6, 3),
          routing: { agent: 'resume', reason: 'Resume + JD provided; user wants a tailored resume.' },
          tool_calls: [
            { id: 'tc_11', name: 'read_resume_from_s3', args: { key: 'resumes/me/base.pdf' }, status: 'success', result: 'Parsed 2 pages, 14 bullets', author: 'resume' },
            { id: 'tc_12', name: 'parse_job_description', args: { source: 'datadog-ui.txt' }, status: 'success', result: '11 requirements', author: 'resume' },
            { id: 'tc_13', name: 'save_tailored_resume', args: { key: 'resumes/me/datadog-ui.pdf' }, status: 'success', result: 'Saved', author: 'resume' },
          ],
          content:
            'Done. Your tailored resume is saved as **datadog-ui.pdf** (match score **78**).\n\nI reordered your bullets to lead with design-system work and reworded three of them to use the JD\'s terms. Everything still maps to experience already on your resume.',
        },
      ],
    },
  ]
}
