import { useCallback, useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { api, Phase, Template, TimeSlot, Task } from '../api'
import { cn } from '@/lib/utils'
import { Plus, Trash2, Clock, ArrowLeft, Edit2, ChevronUp, ChevronDown, ArrowRightLeft } from 'lucide-react'

const COLORS = ['#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#14b8a6', '#f97316', '#6366f1']

export default function TemplatePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const phaseId = searchParams.get('phase') ? parseInt(searchParams.get('phase')!) : null

  const [phases, setPhases] = useState<Phase[]>([])
  const [selectedPhase, setSelectedPhase] = useState<Phase | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [activeTemplate, setActiveTemplate] = useState<Template | null>(null)
  const [slots, setSlots] = useState<TimeSlot[]>([])
  const [tasks, setTasks] = useState<Task[]>([])

  const [showAddSlot, setShowAddSlot] = useState(false)
  const [showAddTask, setShowAddTask] = useState<number | null>(null)
  const [slotForm, setSlotForm] = useState({ name: '', start_time: '08:00', end_time: '09:00', color: COLORS[0] })
  const [taskForm, setTaskForm] = useState({ title: '', description: '' })

  const [editingSlot, setEditingSlot] = useState<number | null>(null)
  const [slotEditForm, setSlotEditForm] = useState({ name: '', start_time: '', end_time: '', color: '' })
  const [movingTask, setMovingTask] = useState<number | null>(null)

  const loadPhases = useCallback(async () => {
    const data = await api.getPhases()
    setPhases(data)
    if (phaseId) {
      const p = data.find(ph => ph.id === phaseId)
      if (p) setSelectedPhase(p)
    } else if (data.length > 0) {
      setSelectedPhase(data[0])
    }
  }, [phaseId])

  const loadTemplates = useCallback(async () => {
    if (!selectedPhase) return
    const data = await api.getTemplates(selectedPhase.id)
    setTemplates(data)
    if (data.length > 0) {
      setActiveTemplate(data.find(t => t.is_default) || data[0])
    }
  }, [selectedPhase])

  const loadSlotsAndTasks = useCallback(async () => {
    if (!activeTemplate) return
    const [s, t] = await Promise.all([api.getSlots(activeTemplate.id), api.getTasks(activeTemplate.id)])
    setSlots(s)
    setTasks(t)
  }, [activeTemplate])

  useEffect(() => { loadPhases() }, [])
  useEffect(() => { loadTemplates() }, [selectedPhase])
  useEffect(() => { loadSlotsAndTasks() }, [activeTemplate])

  // Slot operations
  const handleAddSlot = async () => {
    if (!activeTemplate || !slotForm.name.trim()) return
    await api.createSlot(activeTemplate.id, slotForm)
    setSlotForm({ name: '', start_time: '08:00', end_time: '09:00', color: COLORS[0] })
    setShowAddSlot(false)
    loadSlotsAndTasks()
  }

  const handleDeleteSlot = async (id: number) => {
    await api.deleteSlot(id)
    loadSlotsAndTasks()
  }

  const startEditSlot = (slot: TimeSlot) => {
    setEditingSlot(slot.id)
    setSlotEditForm({ name: slot.name, start_time: slot.start_time, end_time: slot.end_time, color: slot.color })
  }

  const handleSaveSlot = async (slotId: number) => {
    await api.updateSlot(slotId, slotEditForm)
    setEditingSlot(null)
    loadSlotsAndTasks()
  }

  const handleMoveSlotUp = async (id: number) => {
    await api.moveSlotUp(id)
    loadSlotsAndTasks()
  }

  const handleMoveSlotDown = async (id: number) => {
    await api.moveSlotDown(id)
    loadSlotsAndTasks()
  }

  // Task operations
  const handleAddTask = async (slotId: number | null) => {
    if (!activeTemplate || !taskForm.title.trim()) return
    await api.createTask(activeTemplate.id, { title: taskForm.title, description: taskForm.description, time_slot_id: slotId })
    setTaskForm({ title: '', description: '' })
    setShowAddTask(null)
    loadSlotsAndTasks()
  }

  const handleDeleteTask = async (id: number) => {
    await api.deleteTask(id)
    loadSlotsAndTasks()
  }

  const handleMoveTask = async (taskId: number, newSlotId: number | null) => {
    await api.updateTaskSlot(taskId, newSlotId)
    setMovingTask(null)
    loadSlotsAndTasks()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/phases')} className="p-1 text-muted-foreground hover:text-foreground"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="text-2xl font-bold">模板编辑</h1>
      </div>

      {/* Phase Selector */}
      <div className="glass rounded-xl p-3">
        <label className="text-xs text-muted-foreground mb-2 block">当前阶段</label>
        <select value={selectedPhase?.id || ''} onChange={e => { const p = phases.find(ph => ph.id === parseInt(e.target.value)); setSelectedPhase(p || null) }}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400">
          {phases.map(p => <option key={p.id} value={p.id}>{p.name} ({p.start_date} ~ {p.end_date})</option>)}
        </select>
      </div>

      {selectedPhase && (
        <>
          {/* Template Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {templates.map(t => (
              <button key={t.id} onClick={() => setActiveTemplate(t)}
                className={cn('px-4 py-2 rounded-xl text-sm font-medium transition-all whitespace-nowrap',
                  activeTemplate?.id === t.id ? 'bg-violet-500/20 text-violet-400 border border-violet-500/30' : 'glass text-muted-foreground hover:text-foreground')}>
                {t.name}
              </button>
            ))}
          </div>

          {/* Time Slots */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-muted-foreground flex items-center gap-2"><Clock className="w-4 h-4" /> 每日时间段</h2>
              <button onClick={() => setShowAddSlot(true)} className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"><Plus className="w-3 h-3" /> 添加时段</button>
            </div>

            {/* Add Slot Form */}
            {showAddSlot && (
              <div className="glass rounded-xl p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input value={slotForm.name} onChange={e => setSlotForm(p => ({ ...p, name: e.target.value }))} placeholder="时段名称" className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400" />
                  <div className="flex gap-2">
                    <input type="time" value={slotForm.start_time} onChange={e => setSlotForm(p => ({ ...p, start_time: e.target.value }))} className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:border-violet-400" />
                    <input type="time" value={slotForm.end_time} onChange={e => setSlotForm(p => ({ ...p, end_time: e.target.value }))} className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:border-violet-400" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="flex gap-1 flex-1">
                    {COLORS.map(c => <button key={c} onClick={() => setSlotForm(p => ({ ...p, color: c }))} className={cn('w-6 h-6 rounded-full transition-transform', slotForm.color === c ? 'scale-125 ring-2 ring-white/30' : '')} style={{ background: c }} />)}
                  </div>
                  <button onClick={handleAddSlot} className="px-4 py-1.5 bg-violet-500 text-white text-sm rounded-lg hover:bg-violet-600">添加</button>
                  <button onClick={() => setShowAddSlot(false)} className="px-4 py-1.5 text-sm text-muted-foreground">取消</button>
                </div>
              </div>
            )}

            {/* Slot List */}
            <div className="space-y-2">
              {slots.map((slot, idx) => (
                <div key={slot.id} className="glass rounded-xl p-3">
                  {editingSlot === slot.id ? (
                    /* Edit Mode */
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input value={slotEditForm.name} onChange={e => setSlotEditForm(p => ({ ...p, name: e.target.value }))} className="bg-white/5 border border-violet-400 rounded-lg px-3 py-1.5 text-sm focus:outline-none" autoFocus />
                        <div className="flex gap-1">
                          <input type="time" value={slotEditForm.start_time} onChange={e => setSlotEditForm(p => ({ ...p, start_time: e.target.value }))} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs flex-1 focus:outline-none focus:border-violet-400" />
                          <input type="time" value={slotEditForm.end_time} onChange={e => setSlotEditForm(p => ({ ...p, end_time: e.target.value }))} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs flex-1 focus:outline-none focus:border-violet-400" />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <div className="flex gap-1 flex-1">
                          {COLORS.map(c => <button key={c} onClick={() => setSlotEditForm(p => ({ ...p, color: c }))} className={cn('w-5 h-5 rounded-full transition-transform', slotEditForm.color === c ? 'scale-125 ring-2 ring-white/30' : '')} style={{ background: c }} />)}
                        </div>
                        <button onClick={() => void handleSaveSlot(slot.id)} className="px-3 py-1 bg-violet-500 text-white text-xs rounded-lg">保存</button>
                        <button onClick={() => setEditingSlot(null)} className="px-3 py-1 text-xs text-muted-foreground">取消</button>
                      </div>
                    </div>
                  ) : (
                    /* View Mode */
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 cursor-pointer flex-1" onClick={() => startEditSlot(slot)}>
                        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: slot.color }} />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium">{slot.name}</div>
                          <div className="text-xs text-muted-foreground">{slot.start_time} - {slot.end_time}</div>
                        </div>
                        <Edit2 className="w-3 h-3 text-muted-foreground/30 flex-shrink-0" />
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                        <button onClick={() => void handleMoveSlotUp(slot.id)} disabled={idx === 0}
                          className={cn('p-1 rounded hover:bg-white/10', idx === 0 && 'opacity-20 cursor-not-allowed')}><ChevronUp className="w-4 h-4" /></button>
                        <button onClick={() => void handleMoveSlotDown(slot.id)} disabled={idx === slots.length - 1}
                          className={cn('p-1 rounded hover:bg-white/10', idx === slots.length - 1 && 'opacity-20 cursor-not-allowed')}><ChevronDown className="w-4 h-4" /></button>
                        <button onClick={() => setShowAddTask(slot.id)} className="p-1 rounded hover:bg-white/10 text-violet-400"><Plus className="w-4 h-4" /></button>
                        <button onClick={() => void handleDeleteSlot(slot.id)} className="p-1 rounded hover:bg-white/10 text-muted-foreground/40 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  )}

                  {/* Tasks in slot */}
                  <div className="mt-2 ml-6 space-y-1">
                    {tasks.filter(t => t.time_slot_id === slot.id).map(task => (
                      <div key={task.id} className="flex items-center justify-between py-1 px-2 rounded-lg hover:bg-white/5 group">
                        <span className="text-sm">{task.title}</span>
                        <div className="flex items-center gap-1">
                          <button onClick={() => setMovingTask(movingTask === task.id ? null : task.id)}
                            className={cn('text-xs p-1 rounded hover:bg-white/10', movingTask === task.id ? 'text-violet-400' : 'text-muted-foreground/40')}
                            title="移动到其他时段"><ArrowRightLeft className="w-3 h-3" /></button>
                          <button onClick={() => void handleDeleteTask(task.id)} className="text-xs opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-muted-foreground/40 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </div>
                    ))}

                    {/* Move task to slot picker */}
                    {movingTask && (
                      <div className="flex flex-wrap gap-1 py-1">
                        <span className="text-xs text-muted-foreground self-center mr-1">移到:</span>
                        {slots.filter(s => s.id !== slot.id).map(s => (
                          <button key={s.id} onClick={() => void handleMoveTask(movingTask, s.id)}
                            className="text-xs px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 hover:bg-violet-500/20">
                            {s.name}
                          </button>
                        ))}
                        <button onClick={() => void handleMoveTask(movingTask, null)}
                          className="text-xs px-2 py-0.5 rounded bg-white/10 text-muted-foreground hover:bg-white/20">未分组</button>
                      </div>
                    )}

                    {/* Add task form */}
                    {showAddTask === slot.id && (
                      <div className="flex gap-2 py-1">
                        <input value={taskForm.title} onChange={e => setTaskForm(p => ({ ...p, title: e.target.value }))} placeholder="任务名称" className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-violet-400" autoFocus onKeyDown={e => { if (e.key === 'Enter') void handleAddTask(slot.id); if (e.key === 'Escape') setShowAddTask(null) }} />
                        <button onClick={() => void handleAddTask(slot.id)} className="text-xs text-violet-400 hover:underline">添加</button>
                        <button onClick={() => setShowAddTask(null)} className="text-xs text-muted-foreground hover:underline">取消</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Ungrouped Tasks */}
              <div className="glass rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-muted-foreground">未分组任务</span>
                  <button onClick={() => setShowAddTask(-1)} className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"><Plus className="w-3 h-3" /> 添加</button>
                </div>
                {tasks.filter(t => !t.time_slot_id).map(task => (
                  <div key={task.id} className="flex items-center justify-between py-1 px-2 rounded-lg hover:bg-white/5 group">
                    <span className="text-sm">{task.title}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setMovingTask(movingTask === task.id ? null : task.id)}
                        className={cn('text-xs p-1 rounded hover:bg-white/10', movingTask === task.id ? 'text-violet-400' : 'text-muted-foreground/40')}
                        title="移动到时段"><ArrowRightLeft className="w-3 h-3" /></button>
                      <button onClick={() => void handleDeleteTask(task.id)} className="text-xs opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-muted-foreground/40 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}

                {movingTask && tasks.find(t => t.id === movingTask && !t.time_slot_id) && (
                  <div className="flex flex-wrap gap-1 py-1">
                    <span className="text-xs text-muted-foreground self-center mr-1">移到:</span>
                    {slots.map(s => (
                      <button key={s.id} onClick={() => void handleMoveTask(movingTask, s.id)}
                        className="text-xs px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 hover:bg-violet-500/20">
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}

                {showAddTask === -1 && (
                  <div className="flex gap-2 mt-2">
                    <input value={taskForm.title} onChange={e => setTaskForm(p => ({ ...p, title: e.target.value }))} placeholder="任务名称" className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-violet-400" autoFocus onKeyDown={e => { if (e.key === 'Enter') void handleAddTask(null); if (e.key === 'Escape') setShowAddTask(null) }} />
                    <button onClick={() => void handleAddTask(null)} className="text-xs text-violet-400 hover:underline">添加</button>
                    <button onClick={() => setShowAddTask(null)} className="text-xs text-muted-foreground hover:underline">取消</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
