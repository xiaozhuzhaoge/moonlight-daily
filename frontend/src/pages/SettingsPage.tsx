import { useCallback, useEffect, useState } from 'react'
import { api, Config } from '../api'
import { Palette, Calendar, RotateCcw } from 'lucide-react'

export default function SettingsPage() {
  const [config, setConfig] = useState<Config>({ cycle_days: '7', start_date: '', theme: 'moonlight' })
  const [saved, setSaved] = useState(false)

  const load = useCallback(async () => {
    const c = await api.getConfig()
    setConfig(c)
  }, [])

  useEffect(() => { load() }, [load])

  const handleSave = async () => {
    await api.updateConfig(config)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">设置</h1>

      {/* Cycle Settings */}
      <div className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Calendar className="w-4 h-4" />
          周期设置
        </div>

        <div className="space-y-2">
          <label className="text-sm">周期天数</label>
          <select
            value={config.cycle_days}
            onChange={e => setConfig(p => ({ ...p, cycle_days: e.target.value }))}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400"
          >
            <option value="5">5 天（工作日）</option>
            <option value="6">6 天</option>
            <option value="7">7 天（每周）</option>
            <option value="14">14 天（两周）</option>
            <option value="30">30 天（每月）</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-sm">起始日期</label>
          <input
            type="date"
            value={config.start_date}
            onChange={e => setConfig(p => ({ ...p, start_date: e.target.value }))}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-violet-400"
          />
        </div>
      </div>

      {/* Theme */}
      <div className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Palette className="w-4 h-4" />
          主题
        </div>

        <div className="grid grid-cols-2 gap-3">
          {[
            { id: 'moonlight', name: '月光', gradient: 'from-violet-500 to-fuchsia-500' },
            { id: 'ocean', name: '海洋', gradient: 'from-cyan-500 to-blue-500' },
            { id: 'forest', name: '森林', gradient: 'from-emerald-500 to-teal-500' },
            { id: 'sunset', name: '日落', gradient: 'from-orange-500 to-rose-500' },
          ].map(theme => (
            <button
              key={theme.id}
              onClick={() => setConfig(p => ({ ...p, theme: theme.id }))}
              className={`p-4 rounded-xl border-2 transition-all ${
                config.theme === theme.id
                  ? 'border-violet-400 bg-violet-500/10'
                  : 'border-white/10 hover:border-white/20'
              }`}
            >
              <div className={`w-8 h-8 rounded-lg bg-gradient-to-r ${theme.gradient} mb-2`} />
              <div className="text-sm font-medium">{theme.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* About */}
      <div className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <RotateCcw className="w-4 h-4" />
          关于
        </div>
        <div className="text-sm text-muted-foreground space-y-1">
          <p>Moonlight Daily v1.0.0</p>
          <p>日程管理 · 习惯养成 · 目标追踪</p>
        </div>
      </div>

      {/* Save Button */}
      <button
        onClick={() => void handleSave()}
        className="w-full py-3 bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity"
      >
        {saved ? '✓ 已保存' : '保存设置'}
      </button>
    </div>
  )
}
