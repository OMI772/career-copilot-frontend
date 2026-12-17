import { describe, expect, it } from 'vitest'
import { resolveApiConfig } from '../config'

describe('resolveApiConfig', () => {
  it('uses the mock when VITE_USE_MOCK=true', () => {
    expect(resolveApiConfig({ VITE_USE_MOCK: 'true', DEV: false }).useMock).toBe(true)
  })
  it('uses HTTP when VITE_USE_MOCK=false', () => {
    expect(resolveApiConfig({ VITE_USE_MOCK: 'false', VITE_API_BASE_URL: 'https://api.example.com', DEV: true })).toEqual({ useMock: false, baseUrl: 'https://api.example.com' })
  })
  it('defaults to mock only in dev when unset', () => {
    expect(resolveApiConfig({ DEV: true }).useMock).toBe(true)
    expect(resolveApiConfig({ DEV: false }).useMock).toBe(false)
  })
})
