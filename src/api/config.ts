/**
 * Chooses the API implementation from env vars.
 * - VITE_USE_MOCK=true  -> in-browser mock (default in `npm run dev` when unset)
 * - VITE_USE_MOCK=false -> real FastAPI backend at VITE_API_BASE_URL
 * Production builds never fall back to the mock silently: set VITE_USE_MOCK explicitly.
 */
export function resolveApiConfig(env: Record<string, string | boolean | undefined> = import.meta.env) {
  const raw = env.VITE_USE_MOCK
  const useMock = raw === undefined || raw === '' ? env.DEV === true : String(raw).toLowerCase() === 'true'
  const baseUrl = String(env.VITE_API_BASE_URL ?? '').trim()
  return { useMock, baseUrl }
}
