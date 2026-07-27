import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { cn } from '@/lib/utils'

const RARITY_CONFIG: Record<string, { label: string; color: string; border: string; bg: string }> = {
  common: { label: '普通', color: 'text-slate-300', border: 'border-slate-500', bg: 'from-slate-600 to-slate-700' },
  rare: { label: '稀有', color: 'text-cyan-300', border: 'border-cyan-500', bg: 'from-blue-600 to-cyan-600' },
  epic: { label: '史诗', color: 'text-fuchsia-300', border: 'border-fuchsia-500', bg: 'from-purple-600 to-fuchsia-600' },
  legend: { label: '传说', color: 'text-amber-300', border: 'border-amber-500', bg: 'from-yellow-500 to-orange-500' },
}

export default function CardAlbum() {
  const [cards, setCards] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [selectedCard, setSelectedCard] = useState<any>(null)

  const load = useCallback(async () => {
    try {
      const data = await api.getCards()
      setCards(data.cards)
      setTotal(data.total)
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <div className="loading">加载中...</div>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">卡片纪念册</h1>
        <p className="text-sm text-muted-foreground mt-1">已收集 {total} 张卡片</p>
      </div>

      {cards.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center">
          <div className="text-5xl mb-3">🎴</div>
          <div className="text-lg font-semibold mb-1">还没有卡片</div>
          <div className="text-sm text-muted-foreground">完成每日任务后可抽卡收集</div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {cards.map(card => {
            const rarity = RARITY_CONFIG[card.rarity] || RARITY_CONFIG.common
            return (
              <button
                key={card.id}
                onClick={() => setSelectedCard(card)}
                className={cn(
                  'rounded-xl overflow-hidden border-2 transition-all duration-300 hover:scale-105 hover:shadow-xl active:scale-95',
                  rarity.border,
                  `shadow-lg`,
                )}
              >
                {/* Mini Card Header */}
                <div className={cn('bg-gradient-to-r p-1.5 text-center', rarity.bg)}>
                  <span className="text-white text-[9px] font-bold tracking-wider">★ {rarity.label} ★</span>
                </div>

                {/* Image */}
                <div className="aspect-[3/4] bg-gradient-to-b from-slate-800 to-slate-900 relative">
                  <img
                    src={card.image_url}
                    alt={card.character_name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'data:image/svg+xml,' + encodeURIComponent(`
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">
                          <defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style="stop-color:#8b5cf6"/><stop offset="100%" style="stop-color:#ec4899"/></linearGradient></defs>
                          <rect width="100" height="140" fill="url(#g)" rx="4"/>
                          <text y="75" x="50" text-anchor="middle" font-size="36" fill="white">🎴</text>
                        </svg>
                      `)
                    }}
                  />
                </div>

                {/* Mini Card Footer */}
                <div className={cn('bg-gradient-to-r p-1.5 text-center', rarity.bg)}>
                  <div className="text-white text-[10px] font-bold truncate">{card.character_name}</div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* Card Detail Modal */}
      {selectedCard && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={() => setSelectedCard(null)}>
          <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />
          <div className="relative z-10 w-full max-w-xs mx-4 animate-[fadeIn_0.3s_ease]" onClick={e => e.stopPropagation()}>
            {(() => {
              const r = RARITY_CONFIG[selectedCard.rarity] || RARITY_CONFIG.common
              return (
                <div className={cn('rounded-2xl overflow-hidden border-2', r.border, 'shadow-2xl')}>
                  <div className={cn('bg-gradient-to-r p-2 text-center', r.bg)}>
                    <span className="text-white text-xs font-bold tracking-wider">★ {r.label} ★</span>
                  </div>
                  <div className={cn('bg-gradient-to-b p-3 text-center', r.bg)}>
                    <div className="text-lg font-bold text-white">{selectedCard.title}</div>
                  </div>
                  <div className="bg-gradient-to-b from-slate-900 to-slate-800 aspect-[3/4]">
                    <img src={selectedCard.image_url} alt={selectedCard.character_name} className="w-full h-full object-cover" />
                  </div>
                  <div className={cn('bg-gradient-to-r p-4 text-center', r.bg)}>
                    <div className="font-bold text-white">{selectedCard.character_name}</div>
                    <div className="text-xs text-white/60 mt-1">{selectedCard.description}</div>
                    <div className="text-xs text-white/40 mt-1">{new Date(selectedCard.collected_at).toLocaleDateString('zh-CN')}</div>
                  </div>
                </div>
              )
            })()}
            <button onClick={() => setSelectedCard(null)}
              className="w-full mt-4 py-3 bg-white/10 text-white rounded-xl hover:bg-white/20 transition-colors text-center active:scale-95">
              关闭
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
      `}</style>
    </div>
  )
}
