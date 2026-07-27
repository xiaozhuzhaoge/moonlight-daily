import { useCallback, useEffect, useState } from 'react'
import { api, DailyData, Stats, Task } from '../api'
import { cn } from '@/lib/utils'
import { Check, Flame, Target, Clock, ChevronLeft, ChevronRight, StickyNote, Calendar, Pencil, AlertTriangle, MessageSquare, Gift } from 'lucide-react'
import CardPullModal from '../components/CardPullModal'

function getDateStr(offset = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().split('T')[0]
}

function formatWeekday(dateStr: string) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(dateStr).getDay()]
}

export default function DashboardPage() {
  const [dateOffset, setDateOffset] = useState(0)
  const [daily, setDaily] = useState<DailyData | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [editingNote, setEditingNote] = useState<number | null>(null)
  const [noteText, setNoteText] = useState('')
  const [editingTitle, setEditingTitle] = useState<number | null>(null)
  const [titleText, setTitleText] = useState('')
  const [review, setReview] = useState<{ review: string; score: number; completed: number; total: number; overdue: number } | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [toggling, setToggling] = useState<number | null>(null)
  const [showCardPull, setShowCardPull] = useState(false)
  const [hasTodayCard, setHasTodayCard] = useState(false)
  const [score, setScore] = useState(0)
  const [scoreAnimating, setScoreAnimating] = useState(false)
  const [scoreDelta, setScoreDelta] = useState(0)
  const [scoreClaimed, setScoreClaimed] = useState(false)

  const dateStr = getDateStr(dateOffset)
  const isToday = dateOffset === 0

  // Fetch score from ScoreKeeper via proxy
  const fetchScore = useCallback(async () => {
    try {
      const res = await fetch('/api/scorekeeper/score')
      const data = await res.json()
      setScore(data.score || 0)
    } catch {}
  }, [])

  const load = useCallback(async () => {
    const [d, s] = await Promise.all([api.getDaily(dateStr), api.getStats()])
    setDaily(d)
    setStats(s)
    fetchScore()
    try {
      const r = await api.getDailyReview(dateStr)
      setReview(r)
    } catch {
      setReview(null)
    }
    // Check today's card
    if (isToday) {
      try {
        const cardStatus = await api.checkTodayCard()
        setHasTodayCard(cardStatus.has_card)
      } catch {}
    }
  }, [dateStr, isToday])

  useEffect(() => { load() }, [load])

  const handleToggle = async (taskId: number) => {
    if (toggling !== null) return // Prevent double click
    setToggling(taskId)
    try {
      const result = await api.toggleTaskBatch(dateStr, taskId)
      setDaily(result.daily)
      setStats(result.stats)
    } catch (err) {
      console.error('Toggle failed:', err)
      load()
    } finally {
      setToggling(null)
    }
  }

  const handleToggleOverdue = async (taskId: number) => {
    await api.toggleOverdue(dateStr, taskId)
    load()
  }

  const handleSaveNote = async (taskId: number) => {
    await api.updateNote(dateStr, taskId, noteText)
    setEditingNote(null)
    load()
  }

  const handleRenameTask = async (taskId: number) => {
    if (titleText.trim()) {
      await api.updateTaskTitle(taskId, titleText.trim())
      load()
    }
    setEditingTitle(null)
  }

  const [scoreMsg, setScoreMsg] = useState('')
  const handleScoreKeeper = async () => {
    setScoreMsg('')
    try {
      const result = await api.checkScoreKeeper()
      if (result.ok) {
        setScoreClaimed(true)
        // Show counting animation
        const oldScore = score
        const newScore = result.score_result?.new_total || oldScore + 8
        const delta = newScore - oldScore
        setScoreDelta(delta)
        setScoreAnimating(true)

        // Animate score counting
        const duration = 800
        const startTime = Date.now()
        const animate = () => {
          const elapsed = Date.now() - startTime
          const progress = Math.min(elapsed / duration, 1)
          const eased = 1 - Math.pow(1 - progress, 3)
          setScore(Math.round(oldScore + delta * eased))
          if (progress < 1) {
            requestAnimationFrame(animate)
          } else {
            setScore(newScore)
            setTimeout(() => setScoreAnimating(false), 1000)
          }
        }
        requestAnimationFrame(animate)
      }
      setScoreMsg(result.message)
    } catch {
      setScoreMsg('连接失败')
    }
  }

  const loadReview = async () => {
    if (reviewLoading) return
    setReviewLoading(true)
    try {
      const r = await api.getDailyReview(dateStr)
      setReview(r)
    } catch {
      setReview({ review: '评语生成失败，请稍后重试', score: 0, completed: 0, total: 0, overdue: 0 })
    }
    setReviewLoading(false)
  }

  const grouped = daily?.slots.map(slot => ({
    ...slot,
    tasks: daily.tasks.filter(t => t.time_slot_id === slot.id),
  })) || []
  const ungrouped = daily?.tasks.filter(t => !t.time_slot_id) || []

  const completedCount = daily?.tasks.filter(t => t.completed).length || 0
  const overdueCount = daily?.tasks.filter(t => (t as any).is_overdue).length || 0
  const totalCount = daily?.tasks.length || 0

  return (
    <div className="space-y-6">
      {/* Phase */}
      {daily?.phase && (
        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: daily.phase.color }}>
            <Calendar className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold">{daily.phase.name}</div>
            <div className="text-xs text-muted-foreground">{daily.phase.start_date} → {daily.phase.end_date}</div>
          </div>
        </div>
      )}

      {/* Score Display */}
      <div className="glass rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground mb-1">当前积分</div>
            <div className={cn(
              'text-4xl font-black tracking-tight transition-all',
              scoreAnimating ? 'text-green-400 scale-110' : 'text-gradient'
            )}>
              {score}
            </div>
          </div>
          {scoreDelta > 0 && scoreAnimating && (
            <div className="text-green-400 text-2xl font-bold animate-bounce">
              +{scoreDelta}
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-4 gap-2">
          <div className="glass rounded-2xl p-3 text-center">
            <Target className="w-4 h-4 mx-auto mb-1 text-violet-400" />
            <div className="text-xl font-bold">{completedCount}/{totalCount}</div>
            <div className="text-[10px] text-muted-foreground">已完成</div>
          </div>
          <div className="glass rounded-2xl p-3 text-center">
            <div className="text-xl font-bold text-green-400">{totalCount > 0 ? Math.round(completedCount / totalCount * 100) : 0}%</div>
            <div className="text-[10px] text-muted-foreground">完成率</div>
          </div>
          <div className="glass rounded-2xl p-3 text-center">
            <Flame className="w-4 h-4 mx-auto mb-1 text-orange-400" />
            <div className="text-xl font-bold">{stats.streak}</div>
            <div className="text-[10px] text-muted-foreground">连续天数</div>
          </div>
          <div className={cn("glass rounded-2xl p-3 text-center", overdueCount > 0 && "ring-1 ring-red-500/30")}>
            <AlertTriangle className={cn("w-4 h-4 mx-auto mb-1", overdueCount > 0 ? "text-red-400" : "text-muted-foreground")} />
            <div className={cn("text-xl font-bold", overdueCount > 0 ? "text-red-400" : "text-muted-foreground")}>{overdueCount}</div>
            <div className="text-[10px] text-muted-foreground">已延期</div>
          </div>
        </div>
      )}

      {/* Date */}
      <div className="glass rounded-2xl p-4 flex items-center justify-between">
        <button onClick={() => setDateOffset(d => d - 1)} className="p-2 rounded-xl hover:bg-white/10"><ChevronLeft className="w-5 h-5" /></button>
        <div className="text-center">
          <div className="text-lg font-bold">{isToday ? '今天' : `${dateStr.slice(5)} ${formatWeekday(dateStr)}`}</div>
          <div className="text-xs text-muted-foreground">{dateStr}</div>
        </div>
        <button onClick={() => setDateOffset(d => d + 1)} className="p-2 rounded-xl hover:bg-white/10"><ChevronRight className="w-5 h-5" /></button>
      </div>

      {/* Progress */}
      {totalCount > 0 && (
        <div className="glass rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">今日进度</span>
            <span className="text-sm font-bold text-violet-400">{Math.round(completedCount / totalCount * 100)}%</span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 rounded-full"
              style={{ width: `${(completedCount / totalCount) * 100}%` }} />
          </div>
        </div>
      )}

      {/* AI Review */}
      <div className="glass rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <MessageSquare className="w-4 h-4" />
            每日评语
          </div>
          <button onClick={() => void loadReview()} disabled={reviewLoading}
            className="text-xs text-violet-400 hover:text-violet-300 disabled:opacity-50">
            {reviewLoading ? '生成中...' : review ? '🔄 重新生成' : '✨ 生成评语'}
          </button>
        </div>
        {review ? (
          <div className="text-sm leading-relaxed text-foreground/80">{review.review}</div>
        ) : (
          <div className="text-xs text-muted-foreground/50">点击上方按钮生成今日 AI 评语</div>
        )}
      </div>

      {/* ScoreKeeper Integration */}
      {totalCount > 0 && completedCount === totalCount && (
        <div className="glass rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <span>🎯</span>
              <span className={cn("font-semibold", scoreClaimed ? "text-green-400/60 line-through" : "text-green-400")}>
                {scoreClaimed ? '今日积分已领取' : '今日任务全部完成！'}
              </span>
            </div>
            <button
              onClick={() => void handleScoreKeeper()}
              disabled={scoreClaimed}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
                scoreClaimed
                  ? "bg-green-500/10 text-green-400/40 cursor-not-allowed line-through"
                  : "bg-green-500/20 text-green-400 hover:bg-green-500/30"
              )}>
              {scoreClaimed ? '已领取 ✓' : '领取加分'}
            </button>
          </div>
          {scoreMsg && (
            <div className="mt-2 text-xs text-muted-foreground">{scoreMsg}</div>
          )}
        </div>
      )}

      {/* Card Pull - Show when 100% completed */}
      {isToday && completedCount === totalCount && totalCount > 0 && (
        <div className="glass rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-xl">🎴</span>
              <div>
                <span className="font-semibold text-violet-400">抽卡奖励</span>
                <div className="text-xs text-muted-foreground">完成全部任务，抽取专属卡片！</div>
              </div>
            </div>
            <button onClick={() => setShowCardPull(true)}
              className="px-4 py-2 bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white text-xs font-bold rounded-xl hover:opacity-90 transition-opacity shadow-lg shadow-violet-500/20">
              🎴 抽卡
            </button>
          </div>
        </div>
      )}

      {/* Card Pull Modal */}
      {showCardPull && (
        <CardPullModal
          onClose={() => setShowCardPull(false)}
          onCardPulled={() => { setShowCardPull(false); setHasTodayCard(true); load() }}
        />
      )}

      {/* Slot Groups */}
      {grouped.map(slot => (
        <div key={slot.id} className="space-y-2">
          <div className="flex items-center gap-2 px-1">
            <div className="w-2 h-2 rounded-full" style={{ background: slot.color }} />
            <span className="text-sm font-semibold text-muted-foreground">{slot.name}</span>
            <span className="text-xs text-muted-foreground/60">{slot.start_time} - {slot.end_time}</span>
          </div>
          <div className="space-y-2">
            {slot.tasks.map(task => (
              <TaskCard key={task.id} task={task}
                onToggle={() => void handleToggle(task.id)}
                onToggleOverdue={() => void handleToggleOverdue(task.id)}
                onEditNote={() => { setEditingNote(task.id); setNoteText(task.note || '') }}
                editingNote={editingNote === task.id} noteText={noteText} onNoteChange={setNoteText}
                onSaveNote={() => void handleSaveNote(task.id)} onCancelNote={() => setEditingNote(null)}
                onEditTitle={() => { setEditingTitle(task.id); setTitleText(task.title) }}
                editingTitle={editingTitle === task.id} titleText={titleText} onTitleChange={setTitleText}
                onSaveTitle={() => void handleRenameTask(task.id)} onCancelTitle={() => setEditingTitle(null)}
              />
            ))}
          </div>
        </div>
      ))}

      {ungrouped.length > 0 && (
        <div className="space-y-2">
          <div className="px-1 text-sm font-semibold text-muted-foreground">其他任务</div>
          <div className="space-y-2">
            {ungrouped.map(task => (
              <TaskCard key={task.id} task={task}
                onToggle={() => void handleToggle(task.id)}
                onToggleOverdue={() => void handleToggleOverdue(task.id)}
                onEditNote={() => { setEditingNote(task.id); setNoteText(task.note || '') }}
                editingNote={editingNote === task.id} noteText={noteText} onNoteChange={setNoteText}
                onSaveNote={() => void handleSaveNote(task.id)} onCancelNote={() => setEditingNote(null)}
                onEditTitle={() => { setEditingTitle(task.id); setTitleText(task.title) }}
                editingTitle={editingTitle === task.id} titleText={titleText} onTitleChange={setTitleText}
                onSaveTitle={() => void handleRenameTask(task.id)} onCancelTitle={() => setEditingTitle(null)}
              />
            ))}
          </div>
        </div>
      )}

      {daily && daily.tasks.length === 0 && (
        <div className="glass rounded-2xl p-8 text-center">
          <div className="text-4xl mb-3">🌙</div>
          <div className="text-lg font-semibold mb-1">暂无任务</div>
          <div className="text-sm text-muted-foreground">{daily.phase ? '去模板页面添加任务' : '先创建一个阶段'}</div>
        </div>
      )}
    </div>
  )
}

function TaskCard({ task, onToggle, onToggleOverdue, onEditNote, editingNote, noteText, onNoteChange, onSaveNote, onCancelNote,
  onEditTitle, editingTitle, titleText, onTitleChange, onSaveTitle, onCancelTitle }: {
  task: Task & { is_overdue?: boolean }; onToggle: () => void; onToggleOverdue: () => void; onEditNote: () => void; editingNote: boolean; noteText: string
  onNoteChange: (v: string) => void; onSaveNote: () => void; onCancelNote: () => void
  onEditTitle: () => void; editingTitle: boolean; titleText: string
  onTitleChange: (v: string) => void; onSaveTitle: () => void; onCancelTitle: () => void
}) {
  const completed = !!task.completed
  const overdue = !completed && !!(task as any).is_overdue

  return (
    <div className={cn('glass rounded-xl p-3', completed && 'opacity-60', overdue && 'ring-1 ring-red-500/30 bg-red-500/5')}>
      {/* Row 1: toggle + title + overdue + edit */}
      <div className="flex items-center gap-2">
        <button onClick={onToggle} className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all flex-shrink-0 cursor-pointer',
          completed ? 'bg-violet-500 border-violet-500' : overdue ? 'border-red-400' : 'border-muted-foreground/30 hover:border-violet-400')}>
          {completed && <Check className="w-3 h-3 text-white" />}
        </button>

        {editingTitle ? (
          <input value={titleText} onChange={e => onTitleChange(e.target.value)}
            className="flex-1 min-w-0 bg-white/5 border border-violet-400 rounded-lg px-2 py-0.5 text-sm font-medium focus:outline-none"
            autoFocus onKeyDown={e => { if (e.key === 'Enter') onSaveTitle(); if (e.key === 'Escape') onCancelTitle() }}
            onBlur={() => onSaveTitle()} />
        ) : (
          <span className={cn('flex-1 min-w-0 font-medium text-sm', completed && 'line-through text-muted-foreground')}
            onDoubleClick={onEditTitle}>{task.title}</span>
        )}

        {!completed && (
          <button onClick={onToggleOverdue} className={cn('flex-shrink-0 text-[10px] px-2 py-1 rounded-lg font-medium transition-all',
            overdue ? 'bg-red-500/20 text-red-400' : 'bg-white/5 text-muted-foreground/40 hover:bg-red-500/20 hover:text-red-400')}>
            {overdue ? '✓ 延期' : '延期'}
          </button>
        )}

        <button onClick={onEditTitle} className="flex-shrink-0 text-muted-foreground/40 hover:text-violet-400 transition-opacity">
          <Pencil className="w-3 h-3" />
        </button>
      </div>

      {/* Row 2: description */}
      {task.description && <div className="text-xs text-muted-foreground mt-1 ml-7">{task.description}</div>}

      {/* Row 3: note */}
      <div className="ml-7 mt-1">
        {editingNote ? (
          <div>
            <input value={noteText} onChange={e => onNoteChange(e.target.value)} placeholder="添加备注..."
              className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-violet-400"
              autoFocus onKeyDown={e => { if (e.key === 'Enter') onSaveNote(); if (e.key === 'Escape') onCancelNote() }} />
            <div className="flex gap-2 mt-1">
              <button onClick={onSaveNote} className="text-xs text-violet-400 hover:underline">保存</button>
              <button onClick={onCancelNote} className="text-xs text-muted-foreground hover:underline">取消</button>
            </div>
          </div>
        ) : task.note ? (
          <button onClick={onEditNote} className="text-xs text-muted-foreground/70 flex items-center gap-1 hover:text-violet-400">
            <StickyNote className="w-3 h-3" />{task.note}
          </button>
        ) : (
          <button onClick={onEditNote} className="text-xs text-muted-foreground/40 hover:text-violet-400">+ 添加备注</button>
        )}
      </div>
    </div>
  )
}
