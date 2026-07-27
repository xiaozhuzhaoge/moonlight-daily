import { Outlet, useLocation, Link } from 'react-router-dom'
import { LayoutDashboard, Calendar, FileText, Settings, Moon, Layers } from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { path: '/', label: '今日', icon: LayoutDashboard },
  { path: '/phases', label: '阶段', icon: Calendar },
  { path: '/cards', label: '纪念册', icon: Layers },
  { path: '/settings', label: '设置', icon: Settings },
]

export default function Layout() {
  const location = useLocation()

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-purple-950/20 to-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-50 glass border-b border-white/10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Moon className="w-5 h-5 text-violet-400" />
            <span className="font-bold text-gradient text-lg">Moonlight</span>
          </div>
          <span className="text-xs text-muted-foreground">日程管理</span>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-2xl mx-auto px-4 py-6 pb-24">
        <Outlet />
      </main>

      {/* Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 glass border-t border-white/10">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-around">
          {navItems.map(({ path, label, icon: Icon }) => {
            const isActive = location.pathname === path
            return (
              <Link
                key={path}
                to={path}
                className={cn(
                  'flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all duration-200',
                  isActive
                    ? 'text-violet-400 bg-violet-500/10 glow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs font-medium">{label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
