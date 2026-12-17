import { Suspense, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Briefcase, LayoutDashboard, Menu, MessageSquare, Sparkles, Target } from 'lucide-react'
import { useApi } from '@/api/ApiProvider'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { ThemeToggle } from './ThemeToggle'

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/chat', label: 'Chat', icon: MessageSquare, end: false },
  { to: '/applications', label: 'Applications', icon: Briefcase, end: false },
  { to: '/interview', label: 'Interview', icon: Target, end: false },
]

function NavItems({ onNavigate, vertical }: { onNavigate?: () => void; vertical?: boolean }) {
  return (
    <>
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'focus-visible:ring-ring/50 inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]',
              isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent/60',
              vertical && 'w-full',
            )
          }
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </NavLink>
      ))}
    </>
  )
}

export function AppShell() {
  const api = useApi()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="flex h-dvh flex-col">
      <a href="#main" className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <header className="bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <NavLink to="/" className="focus-visible:ring-ring/50 flex items-center gap-2 rounded-md font-semibold outline-none focus-visible:ring-[3px]">
            <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <span>Career Copilot</span>
          </NavLink>
          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
            <NavItems />
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {api.kind === 'mock' && (
              <span
                className="border-warning/40 bg-warning/10 text-warning-foreground hidden rounded-full border px-2 py-0.5 text-xs font-medium sm:inline"
                title="Responses come from the in-browser mock API (VITE_USE_MOCK=true)"
              >
                Mock API
              </span>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left">
          <SheetHeader>
            <SheetTitle>Career Copilot</SheetTitle>
          </SheetHeader>
          <nav aria-label="Main" className="flex flex-col gap-1 px-3">
            <NavItems vertical onNavigate={() => setMenuOpen(false)} />
          </nav>
        </SheetContent>
      </Sheet>

      <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
        <Suspense
          fallback={
            <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm" role="status">
              Loading…
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
