'use client'

import { useEffect, useState } from 'react'
import { Home, Phone, Users, Settings, Shield } from 'lucide-react'
import { t } from '@/lib/i18n'

interface BottomNavProps {
  active: string
  onNavigate: (screen: string) => void
  lang?: string
}

export function BottomNav({ active, onNavigate, lang }: BottomNavProps) {
  const [currentLang, setCurrentLang] = useState(lang || 'en')

  useEffect(() => {
    if (typeof lang === 'undefined' && typeof document !== 'undefined') {
      const match = document.cookie.match(/(^|;)\s*safora_lang=([^;]+)/)
      if (match?.[2]) {
        setCurrentLang(match[2])
      }
    } else {
      setCurrentLang(lang || 'en')
    }
  }, [lang])

  const items = [
    { id: 'dashboard', icon: Home, key: 'home' },
    { id: 'contact-list', icon: Users, key: 'contacts' },
    { id: 'emergency-setup', icon: Shield, key: 'sos' },
    { id: 'settings', icon: Settings, key: 'settings' },
  ]

  return (
    <div className="absolute bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-safora-100 px-2 pb-6 pt-2 z-20">
      <div className="flex justify-around items-center">
        {items.map((item) => {
          const isActive = active === item.id
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all duration-300 ${
                isActive
                  ? 'text-safora-600'
                  : 'text-safora-400 hover:text-safora-600'
              }`}
            >
              <div className={`p-1.5 rounded-xl transition-all duration-300 ${
                isActive ? 'bg-safora-50 shadow-sm' : ''
              }`}>
                <Icon size={22} strokeWidth={isActive ? 2.5 : 1.5} />
              </div>
              <span className={`text-[10px] font-medium ${isActive ? 'font-semibold' : ''}`}>
                {t(item.key, currentLang)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
