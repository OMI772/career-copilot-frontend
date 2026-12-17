import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ChecklistState {
  done: Record<string, boolean>
  toggle: (id: string) => void
}

export const useChecklistStore = create<ChecklistState>()(
  persist((set) => ({ done: { resume: true }, toggle: (id) => set((s) => ({ done: { ...s.done, [id]: !s.done[id] } })) }), { name: 'cc-build-order' }),
)
