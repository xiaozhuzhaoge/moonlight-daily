import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, Phase } from '../api'
import { cn } from '@/lib/utils'
import { Plus, Calendar, ArrowRight, Trash2, Edit2 } from 'lucide-react'

const COLORS = [
  '#8b5cf6', '#6366f1', '#3b82f6', '#06b6d4', '#14b8a6',
  '#22c55e', '#f59e0b', '#f97316', '#ef4444', '#ec4899',
]

export default function PhasesPage() {
  const navigate = useNavigate()
  const [phases, setPhases] = useState<Phase[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Phase | null>(null)
  const [form, setForm] = useState({
    name: '', description: '', start_date: '', end_date: '', color: COLORS[0],
  })

  const load = useCallback(async () => {
    const data = await api.getPhases()
    setPhases(data)
  }, [])

  useEffect(() => { load() }, [load])

  const openAdd = () => {
    setEditing(null)
    const today = new Date().toISOString().split('T')[0]
    const nextMonth = new Date()
    nextMonth.setMonth(nextMonth.getMonth() + 1)
    setForm({
      name: '', description: '', start_date: today,
      end_date: nextMonth.toISOString().split('T')[0], color: COLORS[0],
    })
    setShowForm(true)
  }

  const openEdit = (phase: Phase) => {
    setEditing(phase)
    setForm({
      name: phase.name, description: phase.description,
      start_date: phase.start_date, end_date: phase.end_date, color: phase.color,
    })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.start_date || !form.end_date) return
    if (editing) {
      await api.updatePhase(editing.id, form)
    } else {
      await api.createPhase(form)
    }
    setShowForm(false)
    load()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除此阶段？相关模板和任务也会被删除。')) return
    await api.deletePhase(id)
    load()
  }

  const daysLeft = (endDate: string) => {
    const end = new Date(endDate)
    const now = new Date()
    const diff = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    return diff
  }

  const isActive = (phase: Phase) => {
    const today = new Date().toISOString().split('T')[0]
    return phase.start_date <= today && phase.end_date >= today
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">阶段管理</h1>
        <button
          onClick={openAdd}
          className="flex items-center gap-1 px-3 py-1.5 bg-violet-500/20 text-violet-400 rounded-lg text-sm hover:bg-violet-500/30 transition-colors"
        >
          <Plus className="w-4 h-4" /> 新建阶段
        </button>
      </div>

      {/* Phase List */}
      <div className="space-y-3">
        {phases.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center">
            <div className="text-4xl mb-3">📅</div>
            <div className="text-lg font-semibold mb-1">暂无阶段</div>
            <div className="text-sm text-muted-foreground">创建一个阶段开始规划吧</div>
          </div>
        ) : (
          phases.map(phase => {
            const active = isActive(phase)
            const left = daysLeft(phase.end_date)
            return (
              <div
                key={phase.id}
                className={cn(
                  'glass rounded-2xl p-4 transition-all',
                  active && 'ring-1 ring-violet-500/30'
                )}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-lg flex-shrink-0"
                      style={{ background: phase.color }}
                    >
                      <Calendar className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{phase.name}</span>
                        {active && (
                          <span className="text-xs px-2 py-0.5 bg-violet-500/20 text-violet-400 rounded-full">
                            进行中
                          </span>
                        )}
                      </div>
                      {phase.description && (
                        <div className="text-xs text-muted-foreground mt-0.5">{phase.description}</div>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                        <span>{phase.start_date} → {phase.end_date}</span>
                        <span>•</span>
                        <span>{phase.task_count || 0} 个任务</span>
                        {left > 0 ? (
                          <span className="text-violet-400">剩余 {left} 天</span>
                        ) : left === 0 ? (
                          <span className="text-amber-400">今天结束</span>
                        ) : (
                          <span className="text-red-400">已结束</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(phase)}
                      className="p-2 text-muted-foreground/40 hover:text-foreground transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => void handleDelete(phase.id)}
                      className="p-2 text-muted-foreground/40 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => navigate(`/template?phase=${phase.id}`)}
                      className="p-2 text-violet-400 hover:text-violet-300 transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowForm(false)}>
          <div className="glass rounded-2xl p-6 w-[90vw] max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold mb-4">{editing ? '编辑阶段' : '新建阶段'}</h2>

            <div className="space-y-3">
              <input
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                placeholder="阶段名称"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400"
              />
              <input
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="描述（可选）"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">起始日期</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={e => setForm(p => ({ ...p, start_date: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">结束日期</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={e => setForm(p => ({ ...p, end_date: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">颜色</label>
                <div className="flex gap-2">
                  {COLORS.map(c => (
                    <button
                      key={c}
                      onClick={() => setForm(p => ({ ...p, color: c }))}
                      className={cn(
                        'w-7 h-7 rounded-lg transition-transform',
                        form.color === c ? 'scale-110 ring-2 ring-white/30' : ''
                      )}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={() => setShowForm(false)} className="flex-1 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
                取消
              </button>
              <button
                onClick={() => void handleSave()}
                className="flex-1 py-2 bg-violet-500 text-white text-sm font-medium rounded-lg hover:bg-violet-600 transition-colors"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
