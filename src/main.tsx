import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createApiClient } from '@/api'
import { ApiProvider } from '@/api/ApiProvider'
import { TooltipProvider } from '@/components/ui/tooltip'
import App from './App'
import './index.css'

const api = createApiClient()
// VITE_ROUTER=hash is for static hosts that can't rewrite unknown paths to index.html.
const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter
const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ApiProvider client={api}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={300}>
          <Router>
            <App />
          </Router>
        </TooltipProvider>
      </QueryClientProvider>
    </ApiProvider>
  </StrictMode>,
)
