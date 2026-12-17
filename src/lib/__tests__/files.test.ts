import { describe, expect, it } from 'vitest'
import { validateFile } from '../files'

describe('validateFile', () => {
  it('accepts a PDF resume and rejects other types', () => {
    expect(validateFile({ name: 'cv.pdf', size: 1000 }, 'resume')).toBeNull()
    expect(validateFile({ name: 'cv.docx', size: 1000 }, 'resume')).toMatch(/PDF/)
  })
  it('accepts text JDs and enforces size limits', () => {
    expect(validateFile({ name: 'jd.txt', size: 10 }, 'jd')).toBeNull()
    expect(validateFile({ name: 'jd.pdf', size: 6 * 1024 * 1024 }, 'jd')).toMatch(/5 MB/)
  })
})
