'use client'

import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import 'leaflet/dist/leaflet.css'
import {
  ArrowLeft, Shield, Zap, MapPin, Navigation,
  HelpCircle, Info, Globe, Lock, Eye, EyeOff, CheckCircle2,
  Send, Bot, Phone, Star, Clock, Car, Fuel, User,
  ChevronRight, ChevronDown, ExternalLink, MessageCircle, FileText,
  AlertTriangle, TrendingUp, Route, Calendar, Volume2, Loader2,
  Settings, CircleStop
} from 'lucide-react'
import { Logo, LogoIcon } from '@/components/Logo'
import { BottomNav } from '@/components/BottomNav'
import { t } from '@/lib/i18n'
import type { IEmergencyContact, IUserSettings } from '@/types'
import type { GeoState } from '@/hooks/useGeolocation'

type Nav = (s: string) => void

const pageAnim = {}

/* ============================================================
   1. ONBOARDING (3 slides)
============================================================ */
export function OnboardingScreen({ nav }: { nav: Nav }) {
  const [slide, setSlide] = useState(0)

  const slides = [
    {
      icon: <Shield size={52} className="text-white" />,
      bg: 'from-safora-600 to-safora-800',
      title: 'Real-Time Monitoring',
      desc: 'Our AI watches your driving patterns, facial expressions, and mood to keep you safe on every journey.',
    },
    {
      icon: <AlertTriangle size={52} className="text-white" />,
      bg: 'from-amber-500 to-orange-600',
      title: 'Smart Alerts',
      desc: 'Get instant drowsiness warnings, speed alerts, and rest stop suggestions before danger strikes.',
    },
    {
      icon: <Phone size={52} className="text-white" />,
      bg: 'from-emerald-500 to-teal-600',
      title: 'Emergency Response',
      desc: 'Automatic crash detection and one-tap SOS calls to your emergency contacts when you need help most.',
    },
  ]

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <button onClick={() => { try { localStorage.setItem('safora_onboarding_done', '1') } catch {}; nav('dashboard') }} className="self-end text-safora-400 text-sm mb-8 hover:text-safora-600 transition-colors">
          Skip
        </button>
        <motion.div
          key={slide}
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring' }}
          className={`w-28 h-28 rounded-3xl bg-gradient-to-br ${slides[slide].bg} flex items-center justify-center mb-10 shadow-xl`}
        >
          {slides[slide].icon}
        </motion.div>
        <motion.div key={`text-${slide}`} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-center mb-12">
          <h2 className="text-2xl font-bold text-safora-800 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>
            {slides[slide].title}
          </h2>
          <p className="text-safora-500 text-sm leading-relaxed">{slides[slide].desc}</p>
        </motion.div>
        <div className="flex gap-2 mb-8">
          {slides.map((_, i) => (
            <div key={i} className={`h-2 rounded-full transition-all duration-500 ${i === slide ? 'w-8 bg-safora-600' : 'w-2 bg-safora-200'}`} />
          ))}
        </div>
        <div className="w-full space-y-3">
          {slide < 2 ? (
            <button className="btn-primary" onClick={() => setSlide(s => s + 1)}>Next</button>
          ) : (
            <button className="btn-primary" onClick={() => { try { localStorage.setItem('safora_onboarding_done', '1') } catch {}; nav('dashboard') }}>Get Started</button>
          )}
          {slide > 0 && (
            <button className="btn-secondary" onClick={() => setSlide(s => s - 1)}>Back</button>
          )}
        </div>
      </div>
    </motion.div>
  )
}

/* ============================================================
   2. OTP VERIFICATION â€” wired to real API
============================================================ */
export function OTPScreen({ nav, email, onVerify, onResend, error, loading }: { nav: Nav; email?: string; onVerify?: (otp: string) => Promise<boolean>; onResend?: () => Promise<boolean>; error?: string; loading?: boolean }) {
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [timer, setTimer] = useState(30)
  const [verified, setVerified] = useState(false)
  const [otpError, setOtpError] = useState('')
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    if (timer > 0 && !verified) {
      const t = setTimeout(() => setTimer(s => s - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [timer, verified])

  const handleChange = (index: number, value: string) => {
    if (value.length > 1) return
    const newOtp = [...otp]
    newOtp[index] = value
    setOtp(newOtp)
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handleVerify = async () => {
    if (otp.some(d => d === '')) {
      setOtpError('Please enter the complete 6-digit code')
      return
    }
    setOtpError('')
    const otpStr = otp.join('')

    if (onVerify) {
      const success = await onVerify(otpStr)
      if (success) {
        setVerified(true)
        setTimeout(() => nav('location-permission'), 1500)
      } else {
        setOtpError(error || 'Invalid OTP. Please try again.')
      }
    } else {
      setVerified(true)
      setTimeout(() => nav('location-permission'), 1500)
    }
  }

  const handleResend = async () => {
    if (onResend) {
      await onResend()
    }
    setTimer(30)
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col px-8 pt-6">
        <button onClick={() => nav('signup')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Back
        </button>

        <div className="flex justify-center mb-6">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-safora-500 to-safora-700 flex items-center justify-center shadow-xl">
            <MessageCircle size={36} className="text-white" />
          </div>
        </div>

        <h2 className="text-2xl font-bold text-safora-800 mb-2 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>
          Verify Your Email
        </h2>
        <p className="text-safora-500 text-sm text-center mb-8">
          We sent a 6-digit code to<br /><span className="font-semibold text-safora-700">{email || 'your email'}</span>
        </p>

        {!verified ? (
          <>
            <div className="flex justify-center gap-3 mb-6">
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => { inputRefs.current[i] = el }}
                  type="text"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleChange(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  className="w-12 h-14 text-center text-xl font-bold rounded-xl border-2 border-safora-200 bg-white text-safora-800 focus:border-safora-500 focus:ring-2 focus:ring-safora-200 outline-none transition-all"
                />
              ))}
            </div>

            {(otpError || error) && (
              <p className="text-center text-emergency text-xs mb-3 font-medium">{otpError || error}</p>
            )}

            <button className="btn-primary mb-4 flex items-center justify-center gap-2" onClick={handleVerify} disabled={loading}>
              {loading ? <Loader2 size={18} className="animate-spin" /> : null} Verify
            </button>

            <p className="text-center text-safora-400 text-sm">
              {timer > 0 ? (
                <>Resend code in <span className="font-semibold text-safora-600">{timer}s</span></>
              ) : (
                <button onClick={handleResend} className="text-safora-600 font-semibold hover:underline">Resend Code</button>
              )}
            </p>
          </>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-4">
              <CheckCircle2 size={44} className="text-accent" />
            </div>
            <h3 className="text-xl font-bold text-safora-800 mb-1">Verified!</h3>
            <p className="text-safora-500 text-sm">Redirecting...</p>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

/* ============================================================
   3. TRIP SUMMARY â€” wired to real trip data
============================================================ */
/* ============================================================
   4. AI CHAT â€” wired to real chat API
============================================================ */
export function AIChatScreen({ nav }: { nav: Nav }) {
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Load chat history
  useEffect(() => {
    const loadMessages = async () => {
      try {
        const res = await fetch('/api/chat')
        const data = await res.json()
        if (data.success && data.data?.length > 0) {
          setMessages(data.data.map((m: any) => ({ role: m.role, text: m.text })))
        } else {
          setMessages([
            { role: 'bot', text: "Hi! I'm Alex, your driving safety assistant. How can I help you today?" },
          ])
        }
      } catch {
        setMessages([
          { role: 'bot', text: "Hi! I'm Alex, your driving safety assistant. How can I help you today?" },
        ])
      }
      setLoaded(true)
    }
    loadMessages()
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  const clearHistory = async () => {
    try {
      await fetch('/api/chat', { method: 'DELETE' })
    } catch { /* silent */ }
    setMessages([
      { role: 'bot', text: "Hi! I'm Alex, your driving safety assistant. How can I help you today?" },
    ])
  }

  const sendMessage = async () => {
    if (!input.trim()) return
    const text = input.trim()
    setMessages(prev => [...prev, { role: 'user', text }])
    setInput('')
    setIsTyping(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      setIsTyping(false)
      if (data.success && data.data?.botMessage) {
        const rawText: string = data.data.botMessage.text
        const cleanText = rawText.replace(/\[ACTION:[A-Z_]+\]/g, '').trim()
        setMessages(prev => [...prev, { role: 'bot', text: cleanText }])
        if (rawText.includes('[ACTION:PLAY_MUSIC]')) {
          setTimeout(() => nav('music-player'), 1500)
        }
      } else {
        setMessages(prev => [...prev, { role: 'bot', text: data.error || "Sorry, I couldn't process that. Please try again." }])
      }
    } catch {
      setIsTyping(false)
      setMessages(prev => [...prev, { role: 'bot', text: "Sorry, I couldn't process that. Please try again." }])
    }
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="px-6 pt-6 pb-3 border-b border-safora-100">
          <div className="flex items-center gap-3">
            <button onClick={() => nav('dashboard')} className="text-safora-500 hover:text-safora-700 transition-colors">
              <ArrowLeft size={20} />
            </button>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-safora-400 to-safora-600 flex items-center justify-center">
              <Bot size={20} className="text-white" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-safora-800">Alex - AI Assistant</p>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-green-400" />
                <span className="text-[10px] text-safora-400">Active</span>
              </div>
            </div>
            <button
              onClick={clearHistory}
              className="text-[11px] font-medium text-safora-500 hover:text-emergency transition-colors px-2 py-1 rounded-md hover:bg-red-50"
              aria-label="Clear chat history"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 pb-20">
          {!loaded ? (
            <div className="flex justify-center py-8"><Loader2 className="animate-spin text-safora-400" size={24} /></div>
          ) : (
            messages.map((msg, i) => (
              <motion.div key={i} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.03 }}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm ${msg.role === 'user'
                    ? 'bg-safora-600 text-white rounded-br-sm'
                    : 'bg-white border border-safora-100 text-safora-800 rounded-bl-sm shadow-sm'
                  }`}>
                  {msg.text}
                </div>
              </motion.div>
            ))
          )}
          {isTyping && (
            <motion.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex justify-start">
              <div className="max-w-[80%] px-4 py-3 rounded-2xl text-sm bg-white border border-safora-100 text-safora-400 rounded-bl-sm shadow-sm flex items-center gap-1">
                <span className="animate-bounce" style={{ animationDelay: '0ms' }}>.</span>
                <span className="animate-bounce" style={{ animationDelay: '150ms' }}>.</span>
                <span className="animate-bounce" style={{ animationDelay: '300ms' }}>.</span>
                <span className="ml-1 text-xs">Alex is typing</span>
              </div>
            </motion.div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="absolute bottom-0 left-0 right-0 px-4 pb-6 pt-3 bg-gradient-to-t from-white via-white to-transparent">
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="Ask Alex anything..."
              className="flex-1 px-4 py-3 bg-safora-50 border border-safora-200 rounded-2xl text-sm text-safora-800 outline-none focus:border-safora-500 focus:ring-2 focus:ring-safora-100 transition-all"
            />
            <button onClick={sendMessage} disabled={isTyping} className="w-12 h-12 rounded-2xl bg-safora-600 flex items-center justify-center hover:bg-safora-700 active:scale-95 transition-all shadow-md disabled:opacity-50">
              <Send size={18} className="text-white" />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

/* ============================================================
   5. SPEED ALERT
============================================================ */
export function SpeedAlertScreen({ nav, currentSpeed = 0, speedLimit = 80 }: { nav: Nav; currentSpeed?: number; speedLimit?: number }) {
  const overBy = Math.max(0, currentSpeed - speedLimit)

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center"
      style={{ background: 'linear-gradient(180deg, #7C2D12 0%, #DC2626 50%, #F87171 100%)' }}>
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <button onClick={() => nav('dashboard')} className="absolute top-6 left-6 flex items-center gap-1 text-white/50 text-sm hover:text-white/80 transition-colors z-10">
          <ArrowLeft size={16} /> Dashboard
        </button>
        <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ duration: 1, repeat: Infinity }}
          className="w-24 h-24 rounded-full bg-white/20 flex items-center justify-center mb-6 backdrop-blur-sm">
          <Zap size={48} className="text-white" />
        </motion.div>
        <h2 className="text-3xl font-bold text-white mb-2 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>SLOW DOWN!</h2>
        <p className="text-white/70 text-lg mb-2">Current Speed</p>
        <p className="text-6xl font-bold text-white mb-1" style={{ fontFamily: 'Poppins, sans-serif' }}>{currentSpeed}</p>
        <p className="text-white/60 text-sm mb-6">km/h</p>
        <div className="bg-white/15 backdrop-blur rounded-2xl p-4 mb-8 w-full border border-white/10">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-white/60 text-xs">Speed Limit</p>
              <p className="text-white text-xl font-bold">{speedLimit} km/h</p>
            </div>
            <div>
              <p className="text-white/60 text-xs">Over by</p>
              <p className="text-red-200 text-xl font-bold">+{overBy} km/h</p>
            </div>
          </div>
        </div>
        <button className="btn-primary !bg-white !text-red-600 !shadow-xl" onClick={() => nav('dashboard')}>
          I&apos;ll Slow Down
        </button>
      </div>
    </motion.div>
  )
}

/* ============================================================
   6. REST STOP SUGGESTION
============================================================ */
interface NearbyStop {
  name: string
  distance: string
  time: string
  type: string
  lat: number
  lon: number
}

function haversineDist(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function getStopType(tags: Record<string, string>): string {
  if (tags.amenity === 'fuel') return 'Fuel Station'
  if (tags.amenity === 'cafe') return 'Cafe'
  if (tags.amenity === 'restaurant') return 'Restaurant'
  if (tags.amenity === 'fast_food') return 'Fast Food'
  if (tags.highway === 'rest_area' || tags.highway === 'services') return 'Rest Area'
  if (tags.amenity === 'parking') return 'Parking'
  if (tags.amenity === 'hospital') return 'Hospital'
  if (tags.amenity === 'pharmacy') return 'Pharmacy'
  if (tags.amenity === 'bank') return 'Bank'
  if (tags.amenity === 'place_of_worship') return 'Place of Worship'
  if (tags.amenity === 'school') return 'School'
  if (tags.shop === 'convenience') return 'Shop'
  return tags.amenity || tags.shop || 'Rest Stop'
}

// overpass-api.de is a free, shared community server that occasionally rate-limits
// or times out under load — fall back to a mirror instead of failing outright.
// Each attempt gets its own short timeout so a hung mirror can't stall the whole chain.
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
]

async function fetchOverpass(query: string): Promise<any> {
  let lastErr: unknown
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: `data=${encodeURIComponent(query)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new Error(`${endpoint} responded ${res.status}`)
      return await res.json()
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr
}

/* ============================================================
   6b. GPS INFO — full live GPS diagnostics
============================================================ */
export function GPSInfoScreen({ nav, geo }: { nav: Nav; geo: GeoState }) {
  const statusMeta: Record<GeoState['gpsStatus'], { label: string; color: string; bg: string; border: string }> = {
    off:       { label: 'GPS Off',       color: '#94A3B8', bg: 'rgba(148,163,184,0.12)', border: 'rgba(148,163,184,0.25)' },
    acquiring: { label: 'Acquiring GPS…', color: '#FBBF24', bg: 'rgba(251,191,36,0.12)',  border: 'rgba(251,191,36,0.30)' },
    good:      { label: 'GPS Locked',    color: '#34D399', bg: 'rgba(52,211,153,0.12)',   border: 'rgba(52,211,153,0.30)' },
    poor:      { label: 'Weak Signal',   color: '#FB923C', bg: 'rgba(251,146,60,0.12)',   border: 'rgba(251,146,60,0.30)' },
  }
  const meta = statusMeta[geo.gpsStatus]

  const rows: { label: string; value: string }[] = [
    { label: 'Latitude', value: geo.lat != null ? geo.lat.toFixed(6) : '—' },
    { label: 'Longitude', value: geo.lng != null ? geo.lng.toFixed(6) : '—' },
    { label: 'Accuracy', value: geo.accuracy != null ? `±${Math.round(geo.accuracy)} m` : '—' },
    { label: 'Heading', value: geo.heading != null ? `${Math.round(geo.heading)}°` : '—' },
    { label: 'Current Speed', value: `${Math.round(geo.speed)} km/h` },
    { label: 'Speed Source', value: geo.speedSource === 'gps' ? 'GPS Doppler' : geo.speedSource === 'calculated' ? 'GPS Calculated' : 'Simulated' },
    { label: 'Top Speed', value: `${Math.round(geo.topSpeed)} km/h` },
    { label: 'Average Speed', value: `${Math.round(geo.avgSpeed)} km/h` },
    { label: 'Distance Tracked', value: `${geo.distance.toFixed(1)} km` },
  ]

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('dashboard')} className="flex items-center gap-1 text-safora-500 text-sm mb-4 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Dashboard
        </button>
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-safora-50 flex items-center justify-center">
            <Navigation size={20} className="text-safora-600" style={geo.heading != null ? { transform: `rotate(${geo.heading}deg)` } : {}} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-safora-800" style={{ fontFamily: 'Poppins, sans-serif' }}>GPS</h2>
            <p className="text-safora-400 text-xs">Live location diagnostics</p>
          </div>
        </div>

        <div className="rounded-2xl p-4 mb-4 flex items-center gap-2" style={{ background: meta.bg, border: `1px solid ${meta.border}` }}>
          {geo.gpsStatus === 'acquiring'
            ? <Loader2 size={16} className="animate-spin" style={{ color: meta.color }} />
            : <Navigation size={16} style={{ color: meta.color }} />}
          <span className="text-sm font-semibold" style={{ color: meta.color }}>{meta.label}</span>
          {geo.error && <span className="text-xs text-safora-400 ml-auto">{geo.error}</span>}
        </div>

        <div className="bg-white rounded-2xl border border-safora-100 shadow-sm divide-y divide-safora-50">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between px-4 py-3">
              <span className="text-safora-500 text-xs">{r.label}</span>
              <span className="text-safora-800 text-sm font-mono font-medium">{r.value}</span>
            </div>
          ))}
        </div>
      </div>
      <BottomNav active="dashboard" onNavigate={(s) => nav(s)} />
    </motion.div>
  )
}

/* ============================================================
   7. CRASH / ACCIDENT DETECTION â€” wired to emergency API
============================================================ */
export function CrashDetectionScreen({ nav, onTriggerSOS, impactG = 0 }: { nav: Nav; onTriggerSOS?: () => void; impactG?: number }) {
  const [countdown, setCountdown] = useState(15)
  const firedRef = useRef(false)

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(c => c - 1), 1000)
      return () => clearTimeout(t)
    }
    // Auto-fire SOS exactly once when countdown hits 0
    if (firedRef.current) return
    firedRef.current = true
    if (onTriggerSOS) onTriggerSOS()
    nav('no-response')
  }, [countdown]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center"
      style={{ background: 'linear-gradient(180deg, #7C2D12 0%, #991B1B 40%, #DC2626 100%)' }}>
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <button onClick={() => nav('dashboard')} className="absolute top-6 left-6 flex items-center gap-1 text-white/50 text-sm hover:text-white/80 transition-colors z-10">
          <ArrowLeft size={16} /> Dashboard
        </button>
        <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.8, repeat: Infinity }}
          className="w-28 h-28 rounded-full bg-white/15 flex items-center justify-center mb-6 relative">
          <Car size={52} className="text-white" />
          <div className="absolute inset-[-8px] rounded-full border-2 border-white/20 animate-ping" style={{ animationDuration: '1.5s' }} />
        </motion.div>
        <h2 className="text-2xl font-bold text-white mb-2 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>Crash Detected!</h2>
        <p className="text-white/60 text-sm mb-2 text-center">An impact has been detected.<br />Are you okay?</p>
        {impactG > 0 && (
          <p className="text-red-200 text-xs mb-4 font-mono">Impact force: {impactG.toFixed(1)}G</p>
        )}
        <div className="relative w-20 h-20 mb-4">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="6" />
            <circle cx="50" cy="50" r="42" fill="none" stroke="white" strokeWidth="6"
              strokeDasharray={264} strokeDashoffset={264 * (1 - countdown / 15)} strokeLinecap="round" className="transition-all duration-1000" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-3xl font-bold text-white">{countdown}</span>
          </div>
        </div>
        <p className="text-white/50 text-xs mb-8">Emergency services will be contacted<br />automatically if no response</p>
        <div className="w-full space-y-3">
          <button className="btn-primary !bg-white !text-red-600 !shadow-xl font-bold" onClick={() => nav('dashboard')}>
            I&apos;m Okay
          </button>
          <button className="w-full py-3.5 bg-white/15 border border-white/20 text-white rounded-2xl font-semibold text-sm hover:bg-white/25 transition-colors" onClick={() => nav('emergency-call')}>
            Call Emergency Now
          </button>
        </div>
      </div>
    </motion.div>
  )
}

// Crash detection hook â€” uses DeviceMotionEvent accelerometer
export function useCrashDetection(enabled: boolean, onCrashDetected: (impactG: number) => void) {
  const lastAccel = useRef({ x: 0, y: 0, z: 0 })
  const highGCount = useRef(0)

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    // Guard for browsers/contexts that don't expose DeviceMotionEvent at all
    // (some Android Chrome configs, desktop, insecure origins on certain builds).
    // `typeof <bare identifier>` is the only safe way to test an undeclared global.
    if (typeof DeviceMotionEvent === 'undefined') return

    const IMPACT_THRESHOLD = 3.0 // G-force threshold for potential crash
    const CONSECUTIVE_REQUIRED = 2  // Need 2 consecutive high-G readings

    const handleMotion = (event: DeviceMotionEvent) => {
      const accel = event.accelerationIncludingGravity
      if (!accel || accel.x === null || accel.y === null || accel.z === null) return

      const x = accel.x || 0
      const y = accel.y || 0
      const z = accel.z || 0

      // Calculate delta acceleration (jerk)
      const dx = x - lastAccel.current.x
      const dy = y - lastAccel.current.y
      const dz = z - lastAccel.current.z

      lastAccel.current = { x, y, z }

      // Total G-force of the jerk
      const gForce = Math.sqrt(dx * dx + dy * dy + dz * dz) / 9.81

      if (gForce > IMPACT_THRESHOLD) {
        highGCount.current++
        if (highGCount.current >= CONSECUTIVE_REQUIRED) {
          onCrashDetected(gForce)
          highGCount.current = 0
        }
      } else {
        highGCount.current = 0
      }
    }

    // Request permission on iOS 13+ (only iOS Safari has requestPermission).
    const DME = DeviceMotionEvent as any
    if (typeof DME.requestPermission === 'function') {
      DME.requestPermission()
        .then((state: string) => {
          if (state === 'granted') {
            window.addEventListener('devicemotion', handleMotion)
          }
        })
        .catch(() => { /* permission flow rejected; nothing to do */ })
    } else {
      window.addEventListener('devicemotion', handleMotion)
    }

    return () => {
      window.removeEventListener('devicemotion', handleMotion)
    }
  }, [enabled, onCrashDetected])
}

/* ============================================================
   8. LIVE LOCATION SHARING â€” wired to contacts API
============================================================ */
export function LiveLocationScreen({ nav }: { nav: Nav }) {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [address, setAddress] = useState('Getting location...')
  const [nearby, setNearby] = useState<NearbyStop[]>([])
  const [nearbyLoading, setNearbyLoading] = useState(true)
  const [nearbyError, setNearbyError] = useState('')
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const markerRef = useRef<any>(null)
  const nearbyFetchedRef = useRef(false)

  // Fetch nearby places once we have a first GPS fix (fires once, not on every update)
  useEffect(() => {
    if (!location || nearbyFetchedRef.current) return
    nearbyFetchedRef.current = true
    const { lat, lng } = location
    ;(async () => {
      try {
        const radius = 3000
        const query = `[out:json][timeout:10];(
          node["amenity"="fuel"](around:${radius},${lat},${lng});
          node["amenity"="cafe"](around:${radius},${lat},${lng});
          node["amenity"="restaurant"](around:${radius},${lat},${lng});
          node["amenity"="hospital"](around:${radius},${lat},${lng});
          node["amenity"="pharmacy"](around:${radius},${lat},${lng});
          node["amenity"="parking"](around:${radius},${lat},${lng});
          node["amenity"="bank"](around:${radius},${lat},${lng});
          node["amenity"="place_of_worship"](around:${radius},${lat},${lng});
          node["amenity"="school"](around:${radius},${lat},${lng});
        );out body 40;`
        const data = await fetchOverpass(query)
        const results: NearbyStop[] = data.elements
          .map((el: any) => {
            const dist = haversineDist(lat, lng, el.lat, el.lon)
            const driveMin = Math.max(1, Math.round(dist / 0.6))
            const type = getStopType(el.tags)
            return {
              name: el.tags?.name || type,
              distance: dist < 1 ? `${Math.round(dist * 1000)} m` : `${Math.round(dist * 10) / 10} km`,
              time: `${driveMin} min`,
              type,
              lat: el.lat,
              lon: el.lon,
            }
          })
          .sort((a: NearbyStop, b: NearbyStop) => parseFloat(a.distance) - parseFloat(b.distance))
          .slice(0, 15)
        setNearby(results)
      } catch (err) {
        console.error('[nearby] fetch failed:', err)
        setNearbyError('Could not fetch nearby locations')
      }
      setNearbyLoading(false)
    })()
  }, [location])

  const handleNavigateToNearby = (stop: NearbyStop) => {
    const hasOrigin = location != null
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
    const isIOS = /iPad|iPhone|iPod/.test(ua) ||
      (ua.includes('Macintosh') && typeof (navigator as any).maxTouchPoints === 'number' && (navigator as any).maxTouchPoints > 1)

    let url: string
    if (isIOS) {
      const params = new URLSearchParams({ daddr: `${stop.lat},${stop.lon}`, dirflg: 'd' })
      if (hasOrigin) params.set('saddr', `${location!.lat},${location!.lng}`)
      url = `https://maps.apple.com/?${params.toString()}`
    } else {
      const params = new URLSearchParams({ api: '1', destination: `${stop.lat},${stop.lon}`, travelmode: 'driving' })
      if (hasOrigin) params.set('origin', `${location!.lat},${location!.lng}`)
      url = `https://www.google.com/maps/dir/?${params.toString()}`
    }
    try { window.location.assign(url) } catch { window.open(url, '_blank', 'noopener,noreferrer') }
  }

  // Live Leaflet map (OpenStreetMap tiles â€” free, no API key)
  useEffect(() => {
    if (!location || !mapContainerRef.current) return
    let cancelled = false
    ;(async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !mapContainerRef.current) return
      if (!mapRef.current) {
        mapRef.current = L.map(mapContainerRef.current, {
          center: [location.lat, location.lng],
          zoom: 16,
          zoomControl: false,
          attributionControl: false,
        })
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(mapRef.current)
        const pulseIcon = L.divIcon({
          className: '',
          html: '<div style="position:relative;width:22px;height:22px"><span style="position:absolute;inset:0;border-radius:9999px;background:#1A8FA6;opacity:0.35;animation:pulse 1.6s ease-in-out infinite"></span><span style="position:absolute;top:5px;left:5px;width:12px;height:12px;border-radius:9999px;background:#0F6E82;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4)"></span></div>',
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        })
        markerRef.current = L.marker([location.lat, location.lng], { icon: pulseIcon }).addTo(mapRef.current)
        // ensure tiles render after the container has its final size
        setTimeout(() => mapRef.current?.invalidateSize(), 200)
      } else {
        markerRef.current?.setLatLng([location.lat, location.lng])
        mapRef.current.setView([location.lat, location.lng], mapRef.current.getZoom())
      }
    })()
    return () => { cancelled = true }
  }, [location])

  // Tear down the map on unmount
  useEffect(() => () => { mapRef.current?.remove(); mapRef.current = null }, [])

  // The Nearby Locations list loading in below shifts page layout — Leaflet caches
  // its container size at creation, so it needs to be told to redraw or it can go
  // blank/misaligned once that content pushes things around.
  useEffect(() => {
    if (nearbyLoading) return
    const t = setTimeout(() => mapRef.current?.invalidateSize(), 100)
    return () => clearTimeout(t)
  }, [nearbyLoading])

  // Get real GPS location for the map + nearby-locations search
  useEffect(() => {
    if (!navigator.geolocation) {
      setAddress('Geolocation not supported')
      return
    }
    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        setLocation({ lat: latitude, lng: longitude })
        // Reverse geocode using OpenStreetMap Nominatim (free)
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&zoom=16`)
          const data = await res.json()
          const parts = []
          if (data.address?.road) parts.push(data.address.road)
          if (data.address?.suburb || data.address?.neighbourhood) parts.push(data.address.suburb || data.address.neighbourhood)
          if (data.address?.city || data.address?.town) parts.push(data.address.city || data.address.town)
          setAddress(parts.length > 0 ? parts.join(', ') : data.display_name?.split(',').slice(0, 3).join(',') || 'Location found')
        } catch {
          setAddress(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`)
        }
      },
      () => setAddress('Location permission denied'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('dashboard')} className="flex items-center gap-1 text-safora-500 text-sm mb-4 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Dashboard
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-5" style={{ fontFamily: 'Poppins, sans-serif' }}>Live Location</h2>
        {/* Live map (Leaflet + OpenStreetMap) */}
        <div className="relative w-full h-56 rounded-2xl overflow-hidden mb-3 border border-safora-200 shadow-sm">
          <div ref={mapContainerRef} className="absolute inset-0 z-0" />
          {!location && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-br from-safora-100 to-safora-200">
              <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 50% 50%, #1A8FA6 1px, transparent 1px)', backgroundSize: '25px 25px' }} />
              <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 2, repeat: Infinity }} className="z-10">
                <Navigation size={36} className="text-safora-600" />
              </motion.div>
              <p className="text-safora-600 text-xs font-medium mt-2 z-10">Locating youâ€¦</p>
              <p className="text-safora-400 text-[10px] z-10">{address}</p>
            </div>
          )}
          {location && (
            <div className="absolute left-3 bottom-3 z-10 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur border border-safora-100 shadow-sm max-w-[85%]">
              <p className="text-safora-700 text-[11px] font-medium truncate flex items-center gap-1"><MapPin size={11} className="text-safora-500 shrink-0" /> {address}</p>
            </div>
          )}
        </div>

        <h3 className="text-sm font-semibold text-safora-700 mb-3">Nearby Locations</h3>
        {nearbyLoading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={20} className="animate-spin text-safora-500" />
            <span className="ml-2 text-safora-400 text-sm">Searching nearby...</span>
          </div>
        )}
        {!nearbyLoading && nearbyError && (
          <div className="p-4 bg-red-50 rounded-xl border border-red-100 text-center mb-3">
            <p className="text-red-500 text-xs">{nearbyError}</p>
          </div>
        )}
        {!nearbyLoading && !nearbyError && nearby.length === 0 && (
          <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 mb-3">
            <p className="text-amber-600 text-xs text-center">No nearby locations found within 3 km</p>
          </div>
        )}
        <div className="space-y-2.5">
          {nearby.map((stop, i) => (
            <motion.div key={i} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.04 }}
              className="p-3.5 bg-white rounded-xl border border-safora-100 shadow-sm">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1 mr-2">
                  <p className="text-sm font-semibold text-safora-800">{stop.name}</p>
                  <p className="text-xs text-safora-400">{stop.type}</p>
                </div>
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-safora-50 shrink-0">
                  <Fuel size={10} className="text-safora-500" />
                  <span className="text-xs font-medium text-safora-600">{stop.type.split(' ')[0]}</span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex gap-3">
                  <span className="text-xs text-safora-500 flex items-center gap-1"><MapPin size={12} />{stop.distance}</span>
                  <span className="text-xs text-safora-500 flex items-center gap-1"><Clock size={12} />{stop.time}</span>
                </div>
                <button onClick={() => handleNavigateToNearby(stop)} className="px-3 py-1.5 bg-safora-600 text-white text-xs rounded-lg font-medium hover:bg-safora-700 active:scale-95 transition-all flex items-center gap-1">
                  <Navigation size={10} /> Navigate
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
      <BottomNav active="dashboard" onNavigate={(s) => nav(s)} />
    </motion.div>
  )
}

/* ============================================================
   9. HELP & SUPPORT
============================================================ */
export function HelpScreen({ nav, lang = 'en' }: { nav: Nav; lang?: string }) {
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const faqs = [
    { q: 'How does drowsiness detection work?', a: 'SAFORA uses your phone camera to monitor your facial expressions and eye movements. When signs of fatigue are detected, it sends an immediate alert.' },
    { q: 'How do emergency contacts work?', a: 'You can add up to 5 emergency contacts. When a crash is detected or you trigger SOS, they receive an automatic call and your live location.' },
    { q: 'Does SAFORA work offline?', a: 'Core features like drowsiness detection and speed monitoring work offline. Emergency calls and location sharing require an internet connection.' },
    { q: 'How accurate is crash detection?', a: 'SAFORA uses accelerometer and GPS data to detect sudden impacts with 95% accuracy. You always get a countdown to cancel false alarms.' },
  ]

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('settings')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> {t('settings', lang)}
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-5" style={{ fontFamily: 'Poppins, sans-serif' }}>{t('help', lang)}</h2>
        <div className="bg-gradient-to-r from-safora-700 to-safora-500 rounded-2xl p-4 mb-5">
          <p className="text-white font-semibold text-sm mb-1">{t('needHelp', lang)}</p>
          <p className="text-white/60 text-xs mb-3">{t('supportAvailable', lang)}</p>
          <div className="flex gap-2">
            <button onClick={() => nav('ai-chat')} className="flex-1 py-2.5 bg-white/20 rounded-xl text-white text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-white/30 transition-colors">
              <MessageCircle size={14} /> {t('liveChat', lang)}
            </button>
            <button onClick={() => window.open('tel:+921234567890')} className="flex-1 py-2.5 bg-white/20 rounded-xl text-white text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-white/30 transition-colors">
              <Phone size={14} /> {t('callUs', lang)}
            </button>
          </div>
        </div>
        <h3 className="text-sm font-semibold text-safora-700 mb-3">{t('faq', lang)}</h3>
        <div className="space-y-2.5">
          {faqs.map((faq, i) => (
            <motion.div key={i} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}
              className="bg-white rounded-xl border border-safora-100 overflow-hidden">
              <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="w-full flex items-center justify-between p-4 text-left">
                <span className="text-sm font-medium text-safora-800 pr-2">{faq.q}</span>
                <ChevronDown size={16} className={`text-safora-400 transition-transform flex-shrink-0 ${openFaq === i ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === i && (
                <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} className="px-4 pb-4">
                  <p className="text-xs text-safora-500 leading-relaxed">{faq.a}</p>
                </motion.div>
              )}
            </motion.div>
          ))}
        </div>
      </div>
      <BottomNav active="settings" onNavigate={(s) => nav(s)} lang={lang} />
    </motion.div>
  )
}

/* ============================================================
   10. ABOUT APP
============================================================ */
export function AboutScreen({ nav, lang = 'en' }: { nav: Nav; lang?: string }) {
  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('settings')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> {t('settings', lang)}
        </button>
        <div className="flex flex-col items-center mb-8">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-safora-100 to-safora-200 flex items-center justify-center mb-4 shadow-lg border border-safora-200">
            <LogoIcon size={70} variant="dark" />
          </div>
          <Logo size="md" variant="dark" />
          <p className="text-safora-400 text-xs mt-1">{t('version', lang)} 1.0.0</p>
        </div>
        <p className="text-safora-500 text-sm text-center mb-8 leading-relaxed">
          {t('saforaDesc', lang)}
        </p>
        <div className="space-y-2.5">
          {[
            { label: t('privacyPolicy', lang), icon: FileText, action: () => nav('privacy-policy') },
            { label: t('termsOfService', lang), icon: FileText, action: () => nav('terms-of-service') },
            { label: t('openSourceLicenses', lang), icon: ExternalLink, action: () => window.open('https://github.com/search?q=safora&type=repositories', '_blank') },
            { label: t('rateApp', lang), icon: Star, action: () => { if (typeof window !== 'undefined') { try { (window as any).open('market://details?id=com.safora.app', '_blank') } catch { /* no store available */ } } } },
          ].map((item, i) => (
            <button key={i} onClick={item.action} className="w-full flex items-center gap-4 p-4 bg-white rounded-xl border border-safora-100 shadow-sm hover:shadow-md transition-shadow">
              <item.icon size={18} className="text-safora-500" />
              <span className="flex-1 text-left text-sm font-medium text-safora-800">{item.label}</span>
              <ChevronRight size={16} className="text-safora-300" />
            </button>
          ))}
        </div>
      </div>
      <BottomNav active="settings" onNavigate={(s) => nav(s)} />
    </motion.div>
  )
}

/* ============================================================
   11. CHANGE PASSWORD â€” wired to real API
============================================================ */
export function ChangePasswordScreen({ nav }: { nav: Nav }) {
  const [show, setShow] = useState({ old: false, new1: false, new2: false })
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')

  const handleSubmit = async () => {
    setError('')
    if (newPw !== confirmPw) {
      setError('New passwords do not match')
      return
    }
    if (newPw.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/user/change-password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      })
      const data = await res.json()
      if (data.success) {
        setSaved(true)
      } else {
        setError(data.error || 'Failed to change password')
      }
    } catch {
      setError('Network error')
    }
    setLoading(false)
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col px-8 pt-6">
        <button onClick={() => nav('settings')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Settings
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-6" style={{ fontFamily: 'Poppins, sans-serif' }}>Change Password</h2>

        {!saved ? (
          <div className="space-y-4">
            {error && <p className="text-emergency text-xs font-medium text-center bg-red-50 py-2 rounded-lg">{error}</p>}
            <div>
              <label className="text-xs font-medium text-safora-500 mb-1.5 block">Current Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
                <input type={show.old ? 'text' : 'password'} placeholder="Enter current password" className="safora-input" value={currentPw} onChange={e => setCurrentPw(e.target.value)} />
                <button onClick={() => setShow({ ...show, old: !show.old })} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-safora-400">
                  {show.old ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-safora-500 mb-1.5 block">New Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
                <input type={show.new1 ? 'text' : 'password'} placeholder="Enter new password" className="safora-input" value={newPw} onChange={e => setNewPw(e.target.value)} />
                <button onClick={() => setShow({ ...show, new1: !show.new1 })} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-safora-400">
                  {show.new1 ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-safora-500 mb-1.5 block">Confirm New Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
                <input type={show.new2 ? 'text' : 'password'} placeholder="Confirm new password" className="safora-input" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} />
                <button onClick={() => setShow({ ...show, new2: !show.new2 })} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-safora-400">
                  {show.new2 ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button className="btn-primary mt-2 flex items-center justify-center gap-2" onClick={handleSubmit} disabled={loading}>
              {loading ? <Loader2 size={18} className="animate-spin" /> : null} Update Password
            </button>
          </div>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center mt-10">
            <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-4">
              <CheckCircle2 size={44} className="text-accent" />
            </div>
            <h3 className="text-xl font-bold text-safora-800 mb-2">Password Updated!</h3>
            <p className="text-safora-500 text-sm mb-6">Your password has been changed successfully</p>
            <button className="btn-primary" onClick={() => nav('settings')}>Back to Settings</button>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

/* ============================================================
   12. LANGUAGE SELECTION â€” wired to settings API
============================================================ */
export function LanguageScreen({ nav, settings, onSave }: { nav: Nav; settings?: IUserSettings | null; onSave?: (data: Partial<IUserSettings>) => Promise<any> }) {
  const [selected, setSelected] = useState(settings?.language || 'en')
  const currentLang = selected || settings?.language || 'en'

  const languages = [
    { code: 'en', name: 'English', native: 'English', flag: '🇬🇧' },
    { code: 'ur', name: 'Urdu', native: 'اردو', flag: '🇵🇰' },
  ]

  const handleSave = async () => {
    if (onSave) {
      await onSave({ language: selected })
    }
    // Persist for layout to read on next render and apply RTL
    if (typeof document !== 'undefined') {
      document.cookie = `safora_lang=${selected}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`
    }
    // Reload to re-render <html dir> from server
    if (typeof window !== 'undefined') {
      window.location.reload()
      return
    }
    nav('settings')
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('settings')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> {t('settings', currentLang)}
        </button>
        <div className="flex items-center gap-3 mb-6">
          <Globe size={22} className="text-safora-600" />
          <h2 className="text-xl font-bold text-safora-800" style={{ fontFamily: 'Poppins, sans-serif' }}>{t('language', currentLang)}</h2>
        </div>
        <div className="space-y-2.5">
          {languages.map((lang, i) => (
            <motion.button key={lang.code} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}
              onClick={() => setSelected(lang.code)}
              className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all ${selected === lang.code
                  ? 'bg-safora-50 border-safora-500 shadow-sm'
                  : 'bg-white border-safora-100 hover:border-safora-200'
                }`}>
              <span className="text-2xl">{lang.flag}</span>
              <div className="flex-1 text-left">
                <p className="text-sm font-medium text-safora-800">{lang.name}</p>
                <p className="text-xs text-safora-400">{lang.native}</p>
              </div>
              {selected === lang.code && (
                <CheckCircle2 size={20} className="text-safora-600" />
              )}
            </motion.button>
          ))}
        </div>
        <button className="btn-primary mt-6" onClick={handleSave}>{t('save', currentLang)}</button>
      </div>
      <BottomNav active="settings" onNavigate={(s) => nav(s)} lang={currentLang} />
    </motion.div>
  )
}

/* ============================================================
   13. HIGH SPEED ALERT (Critical - 150+ km/h)
============================================================ */
export function HighSpeedAlertScreen({ nav, currentSpeed = 0, speedLimit = 80, onTriggerSOS }: { nav: Nav; currentSpeed?: number; speedLimit?: number; onTriggerSOS?: () => void }) {
  const [countdown, setCountdown] = useState(5)
  const overBy = Math.max(0, currentSpeed - speedLimit)
  const riskLevel = currentSpeed > 150 ? 'CRITICAL' : currentSpeed > 120 ? 'HIGH' : 'WARNING'

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(c => c - 1), 1000)
      return () => clearTimeout(t)
    } else if (onTriggerSOS) {
      onTriggerSOS()
    }
  }, [countdown]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center"
      style={{ background: 'linear-gradient(180deg, #450A0A 0%, #7F1D1D 30%, #DC2626 70%, #EF4444 100%)' }}>
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <button onClick={() => nav('dashboard')} className="absolute top-6 left-6 flex items-center gap-1 text-white/50 text-sm hover:text-white/80 transition-colors z-10">
          <ArrowLeft size={16} /> Dashboard
        </button>
        <motion.div animate={{ scale: [1, 1.2, 1], opacity: [1, 0.7, 1] }} transition={{ duration: 0.6, repeat: Infinity }}
          className="w-28 h-28 rounded-full bg-white/20 flex items-center justify-center mb-4 backdrop-blur-sm border-4 border-white/30">
          <AlertTriangle size={56} className="text-white" />
        </motion.div>
        <motion.h2 animate={{ opacity: [1, 0.5, 1] }} transition={{ duration: 0.8, repeat: Infinity }}
          className="text-4xl font-black text-white mb-2 text-center tracking-wide" style={{ fontFamily: 'Poppins, sans-serif' }}>
          DANGER!
        </motion.h2>
        <p className="text-white/80 text-base font-semibold mb-2">Extremely High Speed</p>
        <p className="text-7xl font-black text-white mb-0" style={{ fontFamily: 'Poppins, sans-serif' }}>{currentSpeed}</p>
        <p className="text-white/50 text-sm mb-6">km/h</p>
        <div className="w-full grid grid-cols-3 gap-2 mb-6">
          <div className="bg-white/10 backdrop-blur rounded-xl p-3 text-center border border-white/10">
            <p className="text-white/50 text-[10px]">Speed Limit</p>
            <p className="text-white text-lg font-bold">{speedLimit}</p>
          </div>
          <div className="bg-white/10 backdrop-blur rounded-xl p-3 text-center border border-white/10">
            <p className="text-white/50 text-[10px]">Over By</p>
            <p className="text-red-200 text-lg font-bold">+{overBy}</p>
          </div>
          <div className="bg-white/10 backdrop-blur rounded-xl p-3 text-center border border-white/10">
            <p className="text-white/50 text-[10px]">Risk Level</p>
            <p className="text-red-300 text-lg font-bold">{riskLevel}</p>
          </div>
        </div>
        <div className="bg-white/10 backdrop-blur rounded-2xl p-4 w-full mb-6 border border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-500/30 flex items-center justify-center">
              <Phone size={18} className="text-white" />
            </div>
            <div className="flex-1">
              <p className="text-white text-xs font-semibold">Emergency contacts will be notified</p>
              <p className="text-white/40 text-[10px]">in {countdown} seconds if speed not reduced</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
              <span className="text-white text-lg font-bold">{countdown}</span>
            </div>
          </div>
        </div>
        <button className="btn-primary !bg-white !text-red-700 !shadow-xl !font-black !text-lg" onClick={() => nav('dashboard')}>
          I&apos;ll Slow Down Now
        </button>
      </div>
    </motion.div>
  )
}

/* ============================================================
   14. ADD EMERGENCY CONTACT â€” wired to real API
============================================================ */
export function AddContactScreen({ nav, editingContact, onSave, loading }: { nav: Nav; editingContact?: IEmergencyContact | null; onSave?: (data: Partial<IEmergencyContact>) => Promise<void>; loading?: boolean }) {
  const [saved, setSaved] = useState(false)
  const [name, setName] = useState(editingContact?.name || '')
  const [phone, setPhone] = useState(editingContact?.phone || '')
  const [alertSms, setAlertSms] = useState(editingContact?.alertSms ?? true)
  const [phoneError, setPhoneError] = useState('')

  useEffect(() => {
    if (editingContact) {
      setName(editingContact.name || '')
      setPhone(editingContact.phone || '')
      setAlertSms(editingContact.alertSms ?? true)
    } else {
      setName('')
      setPhone('')
      setAlertSms(true)
    }
  }, [editingContact])

  const handleSave = async () => {
    if (!name.trim()) return
    // Validate phone: 9â€“13 digits once non-digits are stripped (local or international)
    const digits = phone.replace(/\D/g, '').replace(/^0+/, '')
    if (digits.length < 9 || digits.length > 13) {
      setPhoneError('Enter a valid phone number (e.g. 3XX XXXXXXX)')
      return
    }
    setPhoneError('')
    // Store as +92 local number unless already international; server re-normalizes to E.164
    const normalized = phone.trim().startsWith('+') ? phone.trim() : `+92${digits}`
    try {
      if (onSave) {
        await onSave({ name, phone: normalized, alertSms })
      }
      setSaved(true)
    } catch {
      setPhoneError('Could not save contact. Please try again.')
    }
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('contact-list')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Contact List
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-6" style={{ fontFamily: 'Poppins, sans-serif' }}>
          {editingContact ? 'Edit Contact' : 'Add Emergency Contact'}
        </h2>

        {!saved ? (
          <div className="space-y-4">
            <div className="flex justify-center mb-4">
              <div className="w-20 h-20 rounded-full bg-safora-100 flex items-center justify-center border-2 border-dashed border-safora-300">
                <Phone size={28} className="text-safora-400" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-safora-500 mb-1.5 block">Contact Name</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
                <input type="text" placeholder="e.g. Brother, Friend" className="safora-input" value={name} onChange={e => setName(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-safora-500 mb-1.5 block">Phone Number</label>
              <div className="flex gap-2">
                <div className="flex items-center px-3 py-3 bg-white rounded-xl border border-safora-200 text-sm text-safora-600">+92</div>
                <div className="relative flex-1">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
                  <input type="tel" inputMode="numeric" maxLength={15} placeholder="3XX XXXXXXX" className="safora-input !pl-10" value={phone} onChange={e => { setPhone(e.target.value); if (phoneError) setPhoneError('') }} />
                </div>
              </div>
              {phoneError && <p className="text-red-500 text-xs mt-1.5">{phoneError}</p>}
            </div>
            <div className="space-y-3 mt-2">
              <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-safora-100">
                <div className="flex items-center gap-3">
                  <AlertTriangle size={16} className="text-safora-600" />
                  <span className="text-sm font-medium text-safora-800">Send Alert SMS</span>
                </div>
                <button onClick={() => setAlertSms(!alertSms)} className={`toggle-track ${alertSms ? 'active' : ''}`}><div className="toggle-thumb" /></button>
              </div>
            </div>
            <button className="btn-primary mt-4 flex items-center justify-center gap-2" onClick={handleSave} disabled={loading || !name.trim() || !phone.trim()}>
              {loading ? <Loader2 size={18} className="animate-spin" /> : null} {editingContact ? 'Update Contact' : 'Save Contact'}
            </button>
          </div>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center mt-10">
            <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-4">
              <CheckCircle2 size={44} className="text-accent" />
            </div>
            <h3 className="text-xl font-bold text-safora-800 mb-2">Contact {editingContact ? 'Updated' : 'Saved'}!</h3>
            <p className="text-safora-500 text-sm mb-6">Emergency contact {editingContact ? 'updated' : 'added'} successfully</p>
            <div className="w-full space-y-3">
              <button className="btn-primary" onClick={() => nav('contact-list')}>View Contacts</button>
              {!editingContact && (
                <button className="btn-secondary" onClick={() => { setSaved(false); setName(''); setPhone(''); setRelationship('') }}>Add Another</button>
              )}
            </div>
          </motion.div>
        )}
      </div>
      <BottomNav active="contact-list" onNavigate={(s) => nav(s)} />
    </motion.div>
  )
}

