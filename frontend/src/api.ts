const BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) throw new Error(`${res.status}`)
  return res.json()
}

export interface Phase {
  id: number
  name: string
  description: string
  start_date: string
  end_date: string
  color: string
  is_active: number
  task_count?: number
}

export interface Template {
  id: number
  phase_id: number
  name: string
  description: string
  is_default: number
}

export interface TimeSlot {
  id: number
  template_id: number
  name: string
  start_time: string
  end_time: string
  color: string
  sort_order: number
}

export interface Task {
  id: number
  template_id: number
  time_slot_id: number | null
  title: string
  description: string
  slot_name?: string
  slot_color?: string
  start_time?: string
  end_time?: string
  completed?: number
  note?: string
  log_id?: number
}

export interface DailyData {
  date: string
  phase: Phase | null
  slots: TimeSlot[]
  tasks: Task[]
}

export interface Stats {
  total_tasks: number
  today_done: number
  today_total: number
  streak: number
  phases_count: number
}

export const api = {
  // Phases
  getPhases: () => request<Phase[]>('/phases'),
  getActivePhase: () => request<Phase | null>('/phases/active'),
  createPhase: (data: Omit<Phase, 'id' | 'is_active' | 'task_count'>) =>
    request<{ id: number }>('/phases', { method: 'POST', body: JSON.stringify(data) }),
  updatePhase: (id: number, data: Omit<Phase, 'id' | 'is_active' | 'task_count'>) =>
    request<{ ok: boolean }>(`/phases/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePhase: (id: number) =>
    request<{ ok: boolean }>(`/phases/${id}`, { method: 'DELETE' }),

  // Templates
  getTemplates: (phaseId: number) => request<Template[]>(`/phases/${phaseId}/templates`),
  createTemplate: (phaseId: number, data: { name: string; description?: string }) =>
    request<{ id: number }>(`/phases/${phaseId}/templates`, { method: 'POST', body: JSON.stringify(data) }),
  deleteTemplate: (id: number) =>
    request<{ ok: boolean }>(`/templates/${id}`, { method: 'DELETE' }),

  // Time Slots
  getSlots: (templateId: number) => request<TimeSlot[]>(`/templates/${templateId}/slots`),
  createSlot: (templateId: number, data: Omit<TimeSlot, 'id' | 'template_id' | 'sort_order'>) =>
    request<{ id: number }>(`/templates/${templateId}/slots`, { method: 'POST', body: JSON.stringify(data) }),
  deleteSlot: (id: number) =>
    request<{ ok: boolean }>(`/slots/${id}`, { method: 'DELETE' }),
  updateSlot: (id: number, data: Omit<TimeSlot, 'id' | 'template_id' | 'sort_order'>) =>
    request<{ ok: boolean }>(`/slots/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  moveSlotUp: (id: number) =>
    request<{ ok: boolean }>(`/slots/${id}/move-up`, { method: 'POST' }),
  moveSlotDown: (id: number) =>
    request<{ ok: boolean }>(`/slots/${id}/move-down`, { method: 'POST' }),

  // Tasks
  getTasks: (templateId: number) => request<Task[]>(`/templates/${templateId}/tasks`),
  createTask: (templateId: number, data: { title: string; description?: string; time_slot_id?: number }) =>
    request<{ id: number }>(`/templates/${templateId}/tasks`, { method: 'POST', body: JSON.stringify(data) }),
  deleteTask: (id: number) =>
    request<{ ok: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),

  // Daily
  getDaily: (date: string) => request<DailyData>(`/daily/${date}`),
  toggleTask: (date: string, taskId: number) =>
    request<{ ok: boolean }>(`/daily/${date}/tasks/${taskId}/toggle`, { method: 'POST' }),
  toggleTaskBatch: (date: string, taskId: number) =>
    request<{ daily: DailyData; stats: Stats }>(`/daily/${date}/tasks/${taskId}/toggle-batch`, { method: 'POST' }),
  updateNote: (date: string, taskId: number, note: string) =>
    request<{ ok: boolean }>(`/daily/${date}/tasks/${taskId}/note`, { method: 'POST', body: JSON.stringify({ note }) }),
  toggleOverdue: (date: string, taskId: number) =>
    request<{ ok: boolean }>(`/daily/${date}/tasks/${taskId}/overdue`, { method: 'POST' }),
  updateTaskTitle: (taskId: number, title: string) =>
    request<{ ok: boolean }>(`/tasks/${taskId}/title`, { method: 'PUT', body: JSON.stringify({ title }) }),
  updateTaskSlot: (taskId: number, timeSlotId: number | null) =>
    request<{ ok: boolean }>(`/tasks/${taskId}/slot`, { method: 'PUT', body: JSON.stringify({ time_slot_id: timeSlotId }) }),

  // Stats
  getStats: () => request<Stats>('/stats'),

  // AI Review
  getDailyReview: (date: string) =>
    request<{ review: string; score: number; completed: number; total: number; overdue: number }>(`/daily/${date}/review`),

  // ScoreKeeper Integration
  checkScoreKeeper: () =>
    request<{ ok: boolean; message: string; score_result?: any }>('/integration/scorekeeper', { method: 'POST' }),

  // Card Collection
  pullCard: () =>
    request<{ ok: boolean; message?: string; card?: { character_name: string; title: string; image_url: string; rarity: string; rarity_label: string } }>('/cards/pull', { method: 'POST' }),
  getCards: () =>
    request<{ cards: { id: number; character_name: string; title: string; image_url: string; rarity: string; collected_at: string }[]; total: number }>('/cards'),
  checkTodayCard: () =>
    request<{ has_card: boolean }>('/cards/today'),
}
