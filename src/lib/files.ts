import type { UploadKind } from '@/api/types'

export const UPLOAD_LIMITS: Record<UploadKind, { accept: string; maxMb: number; exts: RegExp }> = {
  resume: { accept: '.pdf,application/pdf', maxMb: 10, exts: /\.pdf$/i },
  jd: { accept: '.pdf,.txt,.md,application/pdf,text/plain,text/markdown', maxMb: 5, exts: /\.(pdf|txt|md)$/i },
}

/** Returns an error message, or null if the file is acceptable. */
export function validateFile(file: Pick<File, 'name' | 'size'>, kind: UploadKind): string | null {
  const l = UPLOAD_LIMITS[kind]
  if (!l.exts.test(file.name)) return kind === 'resume' ? 'Resume must be a PDF.' : 'Job description must be PDF, TXT or MD.'
  if (file.size > l.maxMb * 1024 * 1024) return `File is larger than ${l.maxMb} MB.`
  return null
}
