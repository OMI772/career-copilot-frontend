import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from './ApiProvider'
import type { ApprovalDecisionRequest, CreateSessionRequest, UpdateApplicationRequest, UploadKind } from './types'

export const queryKeys = {
  sessions: ['sessions'] as const,
  session: (id: string) => ['sessions', id] as const,
  applications: ['applications'] as const,
  interviewSessions: ['interview', 'sessions'] as const,
}

export function useSessions() {
  const api = useApi()
  return useQuery({ queryKey: queryKeys.sessions, queryFn: () => api.listSessions() })
}

export function useSession(id: string | undefined) {
  const api = useApi()
  return useQuery({
    queryKey: queryKeys.session(id ?? ''),
    queryFn: () => api.getSession(id!),
    enabled: !!id,
    staleTime: Infinity, // live state lives in the chat store once loaded
  })
}

export function useCreateSession() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req?: CreateSessionRequest) => api.createSession(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.sessions }),
  })
}

export function useApplications() {
  const api = useApi()
  return useQuery({ queryKey: queryKeys.applications, queryFn: () => api.listApplications() })
}

export function useInterviewSessions() {
  const api = useApi()
  return useQuery({ queryKey: queryKeys.interviewSessions, queryFn: () => api.listInterviewSessions() })
}

export function useDecideApproval() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ approvalId, req }: { approvalId: string; req: ApprovalDecisionRequest }) => api.decideApproval(approvalId, req),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.applications })
      qc.invalidateQueries({ queryKey: queryKeys.sessions })
    },
  })
}

export function useRetryApproval() {
  const api = useApi()
  return useMutation({ mutationFn: (approvalId: string) => api.retryApproval(approvalId) })
}

export function useUpdateApplication() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, req }: { id: string; req: UpdateApplicationRequest }) => api.updateApplication(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.applications }),
  })
}

export function useUploadFile() {
  const api = useApi()
  return useMutation({
    mutationFn: ({ file, kind, sessionId }: { file: File; kind: UploadKind; sessionId?: string }) => api.uploadFile(file, kind, sessionId),
  })
}
