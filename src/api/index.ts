import { resolveApiConfig } from './config'
import { createHttpClient } from './httpClient'
import { createMockClient } from './mockClient'
import type { ApiClient } from './types'

export * from './types'

export function createApiClient(): ApiClient {
  const { useMock, baseUrl } = resolveApiConfig()
  if (useMock) return createMockClient()
  if (!baseUrl) {
    console.error('VITE_USE_MOCK=false but VITE_API_BASE_URL is empty; requests will go to the current origin.')
  }
  return createHttpClient({ baseUrl })
}
