import { useState } from 'react'
import { api } from '../api'
import { cn } from '@/lib/utils'

interface CardPullModalProps {
  onClose: () => void
  onCardPulled: () => void
}

const RARITY_CONFIG: Record<string, {
  label: string; gradient: string; border: string; stars: number; effect: string
}> = {
  common: { label: '普通', gradient: 'from-slate-600 via-slate-500 to-slate-600', border: 'border-slate-400', stars: 1, effect: '' },
  rare: { label: '稀有', gradient: 'from-blue-600 via-cyan-500 to-blue-600', border: 'border-cyan-400', stars: 2, effect: 'rare-glow' },
  epic: { label: '史诗', gradient: 'from-purple-600 via-fuchsia-500 to-purple-600', border: 'border-fuchsia-400', stars: 3, effect: 'epic-glow' },
  legend: { label: '传说', gradient: 'from-yellow-500 via-amber-400 to-orange-500', border: 'border-amber-400', stars: 4, effect: 'legend-rainbow' },
}

export default function CardPullModal({ onClose, onCardPulled }: CardPullModalProps) {
  const [phase, setPhase] = useState<'intro' | 'pulling' | 'reveal'>('intro')
  const [card, setCard] = useState<any>(null)
  const [error, setError] = useState('')
  const [pulling, setPulling] = useState(false)

  const handlePull = async () => {
    setPulling(true)
    setPhase('pulling')
    try {
      const result = await api.pullCard()
      if (result.ok && result.card) {
        setCard(result.card)
        setTimeout(() => setPhase('reveal'), 1800)
      } else {
        setError(result.message || '抽卡失败')
        setPhase('intro')
      }
    } catch {
      setError('网络错误，请重试')
      setPhase('intro')
    }
    setPulling(false)
  }

  const rarity = card ? RARITY_CONFIG[card.rarity] || RARITY_CONFIG.common : RARITY_CONFIG.common

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />

      <div className="relative z-10 w-full max-w-sm mx-4" onClick={e => e.stopPropagation()}>

        {/* Intro Phase */}
        {phase === 'intro' && (
          <div className="text-center animate-[fadeIn_0.3s_ease]">
            <div className="text-7xl mb-4 animate-bounce">🎴</div>
            <h2 className="text-2xl font-bold text-white mb-2">神秘卡牌</h2>
            <p className="text-white/50 mb-6 text-sm">完成今日全部任务，获得抽卡机会</p>
            {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
            <button onClick={() => void handlePull()} disabled={pulling}
              className="px-10 py-4 bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500 text-white font-bold rounded-2xl text-lg hover:opacity-90 transition-all shadow-lg shadow-violet-500/30 active:scale-95 rainbow-border">
              {pulling ? '抽卡中...' : '✨ 开始抽卡'}
            </button>
            <button onClick={onClose} className="block mx-auto mt-6 text-white/30 text-sm hover:text-white/50 transition-colors">
              稍后再说
            </button>
          </div>
        )}

        {/* Pulling Animation */}
        {phase === 'pulling' && (
          <div className="text-center">
            <div className="relative">
              <div className="text-8xl animate-[pullSpin_1.5s_ease-in-out]">🎴</div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-32 h-32 rounded-full bg-gradient-to-r from-violet-500/30 to-fuchsia-500/30 animate-ping" />
              </div>
            </div>
            <p className="text-white/60 mt-6 text-sm">正在抽取卡牌...</p>
          </div>
        )}

        {/* Reveal Card */}
        {phase === 'reveal' && card && (
          <div className="animate-[cardReveal_0.8s_cubic-bezier(0.34,1.56,0.64,1)]">
            {/* Rainbow Glow for Legend */}
            {card.rarity === 'legend' && (
              <div className="absolute -inset-12 rounded-3xl legend-glow" />
            )}

            {/* Card Container */}
            <div className={cn('relative rounded-2xl overflow-hidden border-2', rarity.border, 'shadow-2xl', rarity.effect)}>

              {/* Card Top - Rarity Banner */}
              <div className={cn('bg-gradient-to-r p-2 text-center', rarity.gradient)}>
                <div className="flex items-center justify-center gap-1">
                  {Array.from({ length: rarity.stars }).map((_, i) => (
                    <span key={i} className="text-white text-xs">★</span>
                  ))}
                  <span className="text-white font-bold text-xs ml-1 tracking-wider">{rarity.label}</span>
                  {Array.from({ length: rarity.stars }).map((_, i) => (
                    <span key={i} className="text-white text-xs">★</span>
                  ))}
                </div>
              </div>

              {/* Card Title */}
              <div className={cn('bg-gradient-to-b p-3 text-center', rarity.gradient, 'bg-opacity-80')}>
                <div className="text-lg font-bold text-white drop-shadow-lg">{card.title}</div>
              </div>

              {/* Card Image Area */}
              <div className="relative bg-gradient-to-b from-slate-900 to-slate-800 aspect-[3/4]">
                <div className="absolute inset-2 border border-white/10 rounded-xl" />
                <div className="absolute inset-4 border border-white/5 rounded-lg" />

                <img
                  src={card.image_url}
                  alt={card.character_name}
                  className="w-full h-full object-cover relative z-10"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'data:image/svg+xml,' + encodeURIComponent(`
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260">
                        <defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style="stop-color:#8b5cf6"/><stop offset="100%" style="stop-color:#ec4899"/></linearGradient></defs>
                        <rect width="200" height="260" fill="url(#g)" rx="8"/>
                        <text y="135" x="100" text-anchor="middle" font-size="60" fill="white">🎴</text>
                      </svg>
                    `)
                  }}
                />

                {/* Sparkle effects */}
                {(card.rarity === 'legend' || card.rarity === 'epic') && (
                  <>
                    <div className="absolute top-4 left-4 text-2xl sparkle">✨</div>
                    <div className="absolute top-8 right-6 text-xl sparkle" style={{ animationDelay: '0.3s' }}>✨</div>
                    <div className="absolute bottom-6 left-8 text-lg sparkle" style={{ animationDelay: '0.6s' }}>✨</div>
                    <div className="absolute bottom-4 right-4 text-xl sparkle" style={{ animationDelay: '0.9s' }}>✨</div>
                  </>
                )}
              </div>

              {/* Card Bottom - Character Name */}
              <div className={cn('bg-gradient-to-r p-4 text-center', rarity.gradient)}>
                <div className="text-base font-bold text-white drop-shadow-lg">{card.character_name}</div>
                <div className="text-xs text-white/60 mt-1">Moonlight Daily · 月光卡片</div>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex gap-3 mt-6">
              <button onClick={onCardPulled}
                className="flex-1 py-3.5 bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-bold rounded-xl hover:opacity-90 transition-all shadow-lg active:scale-95">
                收入纪念册
              </button>
              <button onClick={onClose}
                className="px-6 py-3.5 bg-white/10 text-white rounded-xl hover:bg-white/20 transition-colors active:scale-95">
                关闭
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pullSpin {
          0% { transform: scale(1) rotate(0deg); }
          25% { transform: scale(1.3) rotate(15deg); }
          50% { transform: scale(0.8) rotate(-10deg); }
          75% { transform: scale(1.4) rotate(5deg); }
          100% { transform: scale(0.3) rotate(180deg); opacity: 0; }
        }
        @keyframes cardReveal {
          0% { transform: scale(0.2) rotateY(180deg) rotateX(20deg); opacity: 0; }
          40% { transform: scale(1.15) rotateY(0deg) rotateX(0deg); opacity: 1; }
          70% { transform: scale(0.95) rotateY(0deg); }
          100% { transform: scale(1) rotateY(0deg); }
        }
        .sparkle {
          animation: sparkle 1.5s ease-in-out infinite;
        }
        @keyframes sparkle {
          0%, 100% { opacity: 0.3; transform: scale(0.8) rotate(0deg); }
          50% { opacity: 1; transform: scale(1.3) rotate(15deg); }
        }
        .legend-glow {
          background: conic-gradient(from 0deg, #f59e0b, #ec4899, #8b5cf6, #06b6d4, #10b981, #f59e0b);
          animation: rainbowSpin 3s linear infinite;
          filter: blur(20px);
          opacity: 0.6;
        }
        @keyframes rainbowSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .rare-glow {
          box-shadow: 0 0 20px rgba(6, 182, 212, 0.4), 0 0 40px rgba(6, 182, 212, 0.2);
        }
        .epic-glow {
          box-shadow: 0 0 20px rgba(217, 70, 239, 0.4), 0 0 40px rgba(217, 70, 239, 0.2);
        }
        .legend-rainbow {
          box-shadow: 0 0 25px rgba(245, 158, 11, 0.5), 0 0 50px rgba(245, 158, 11, 0.3);
          animation: legendPulse 2s ease-in-out infinite;
        }
        @keyframes legendPulse {
          0%, 100% { box-shadow: 0 0 25px rgba(245, 158, 11, 0.5), 0 0 50px rgba(245, 158, 11, 0.3); }
          50% { box-shadow: 0 0 35px rgba(245, 158, 11, 0.7), 0 0 70px rgba(245, 158, 11, 0.4); }
        }
        .rainbow-border {
          position: relative;
          overflow: hidden;
        }
        .rainbow-border::before {
          content: '';
          position: absolute;
          inset: -2px;
          background: conic-gradient(from 0deg, #f59e0b, #ec4899, #8b5cf6, #06b6d4, #10b981, #f59e0b);
          border-radius: inherit;
          z-index: -1;
          animation: rainbowSpin 3s linear infinite;
        }
      `}</style>
    </div>
  )
}
