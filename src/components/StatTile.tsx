import { cn } from '@/lib/utils'

export function StatTile({ label, value, hint, className }: { label: string; value: React.ReactNode; hint?: string; className?: string }) {
  return (
    <div className={cn('bg-card rounded-xl border p-4', className)}>
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-muted-foreground mt-0.5 text-xs">{hint}</dd>}
    </div>
  )
}

/** Single-hue magnitude meter with the value printed beside it (never color alone). */
export function ScoreMeter({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        className="bg-muted h-2 flex-1 overflow-hidden rounded-full"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-label={label}
        title={`${label}: ${value}/100`}
      >
        <div className="bg-primary h-full rounded-full" style={{ width: `${value}%` }} />
      </div>
      <span className="w-8 text-right text-sm tabular-nums">{value}</span>
    </div>
  )
}
