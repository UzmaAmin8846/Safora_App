'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion } from 'framer-motion'
import {
  User, Phone, Plus, Edit3, Trash2,
  MapPin, Camera, AlertTriangle, Music, Mic, Video, Eye,
  MessageSquare, ChevronRight, Bell, Clock, Shield,
  PhoneCall, ArrowLeft, Save, SkipBack, SkipForward, Play, Pause,
  Volume2, Star, KeyRound, Lock, Mail, ChevronDown,
  Send, Zap, Navigation, HelpCircle, Info,
  Globe, Fuel, MapPinned, Car, CircleAlert, TriangleAlert,
  FileText, Languages, ExternalLink, MessageCircle, Bot, Loader2,
  Route, EyeOff, TrendingUp, CheckCircle2
} from 'lucide-react'
import { Logo, LogoIcon } from '@/components/Logo'
import { BottomNav } from '@/components/BottomNav'
import {
  OnboardingScreen, AIChatScreen,
  SpeedAlertScreen, HighSpeedAlertScreen, GPSInfoScreen, CrashDetectionScreen, useCrashDetection,
  LiveLocationScreen, HelpScreen, AboutScreen, ChangePasswordScreen,
  LanguageScreen, AddContactScreen
} from '@/components/NewScreens'
import { useContacts } from '@/hooks/useContacts'
import { useSettings } from '@/hooks/useSettings'
import { useApi } from '@/hooks/useApi'
import { useAudioPlayer, formatTime, PLAYLIST } from '@/hooks/useAudioPlayer'
import type { IEmergencyContact } from '@/types'
import { useGeolocation } from '@/hooks/useGeolocation'
import { useNotification } from '@/hooks/useNotification'
import { t, getDirection } from '@/lib/i18n'

type Screen =
  | 'splash' | 'onboarding'
  | 'emergency-setup' | 'contact-list' | 'add-contact'
  | 'location-permission' | 'camera-permission'
  | 'dashboard' | 'emergency-call' | 'no-response'
  | 'music-player' | 'speed-alert' | 'high-speed-alert' | 'gps-info' | 'crash-detection'
  | 'ai-chat' | 'live-location' | 'monitoring'
  | 'settings' | 'profile' | 'notifications'
  | 'help' | 'about' | 'change-password' | 'language'
  | 'privacy-policy' | 'terms-of-service'

export default function SaforaApp() {
  const { contacts, fetchContacts, addContact, updateContact, deleteContact, loading: contactsLoading } = useContacts()
  const { settings, fetchSettings, updateSettings } = useSettings()
  const { get, put, post, loading: apiLoading } = useApi()

  const [currentScreen, setCurrentScreen] = useState<Screen>('splash')
  const [showPassword, setShowPassword] = useState(false)
  const [countdown, setCountdown] = useState(10)
  const [toggles, setToggles] = useState({ alert: true, call: false })
  const geo = useGeolocation(true)
  const { requestPermission, sendNotification } = useNotification()
  const lang = settings?.language || 'en'
  const [crashImpactG, setCrashImpactG] = useState(0)

  // Crash detection — auto-navigate to crash screen on impact
  const handleCrashDetected = useCallback((impactG: number) => {
    setCrashImpactG(impactG)
    setCurrentScreen('crash-detection')
    sendNotification('CRASH DETECTED!', { body: `Impact of ${impactG.toFixed(1)}G detected. Respond within 15 seconds.`, tag: 'crash' })
  }, [sendNotification])
  useCrashDetection(true, handleCrashDetected)

  const [installPrompt, setInstallPrompt] = useState<any>(null)
  const [showInstallBanner, setShowInstallBanner] = useState(false)
  const [isIOS, setIsIOS] = useState(false)

  const [editingContact, setEditingContact] = useState<IEmergencyContact | null>(null)
  const [userProfile, setUserProfile] = useState<any>(null)

  // Capture install prompt (Chrome/Android). iOS Safari never fires this event,
  // so we detect iOS separately and show a manual "Add to Home Screen" hint.
  useEffect(() => {
    const ua = navigator.userAgent
    const iOS = /iPad|iPhone|iPod/.test(ua) ||
      (ua.includes('Macintosh') && (navigator as any).maxTouchPoints > 1)
    const standalone = (navigator as any).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches
    const dismissed = typeof localStorage !== 'undefined' && localStorage.getItem('safora_install_dismissed') === '1'

    if (iOS && !standalone && !dismissed) {
      setIsIOS(true)
      setShowInstallBanner(true)
    }

    const handler = (e: any) => {
      e.preventDefault()
      setInstallPrompt(e)
      if (!standalone && !dismissed) setShowInstallBanner(true)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstall = async () => {
    if (installPrompt) {
      installPrompt.prompt()
      const result = await installPrompt.userChoice
      if (result.outcome === 'accepted') {
        setShowInstallBanner(false)
        setInstallPrompt(null)
      }
    }
  }

  // Load data unconditionally on mount
  useEffect(() => {
    fetchContacts()
    fetchSettings()
    loadProfile()
    requestPermission()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const loadProfile = async () => {
    const res = await get('/api/user/profile')
    if (res.success && res.data) {
      setUserProfile(res.data)
    }
  }

  // Countdown for no-response screen
  useEffect(() => {
    if (currentScreen === 'no-response' && countdown > 0) {
      const t = setTimeout(() => setCountdown(c => c - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [currentScreen, countdown])

  // Update settings toggles from API
  useEffect(() => {
    if (settings) {
      setToggles({
        alert: settings.emergencyAlert,
        call: settings.emergencyCall,
      })
    }
  }, [settings])

  const nav = useCallback((screen: string) => {
    if (screen === 'no-response') setCountdown(10)
    setCurrentScreen(screen as Screen)
  }, [])

  // Logout is a no-op (no auth) — stay on dashboard
  const handleLogout = () => {
    nav('dashboard')
  }

  // Contact handlers
  const handleDeleteContact = async (id: string) => {
    await deleteContact(id)
  }

  const handleEditContact = (contact: IEmergencyContact) => {
    setEditingContact(contact)
    nav('add-contact')
  }

  const handleSaveContact = async (data: Partial<IEmergencyContact>) => {
    let res: { success: boolean; error?: string }
    if (editingContact) {
      res = await updateContact(editingContact._id, data as IEmergencyContact)
    } else {
      res = await addContact(data)
    }
    if (!res.success) {
      return
    }
    setEditingContact(null)
    nav('contact-list')
  }

  // Profile handlers
  const handleSaveProfile = async (data: { name: string; phone: string; vehicleType: string }) => {
    const res = await put('/api/user/profile', data)
    if (res.success) {
      setUserProfile((prev: any) => ({ ...prev, ...data }))
      nav('settings')
    }
    return res
  }

  const handleUploadImage = async (base64: string) => {
    const res = await post('/api/user/profile/image', { image: base64 })
    if (res.success && (res.data as any)?.profileImage) {
      setUserProfile((prev: any) => ({ ...prev, profileImage: (res.data as any).profileImage }))
    }
    return res
  }

  // Settings handlers
  const handleToggleNotification = async (key: string) => {
    if (!settings) return
    const current = settings.notifications[key as keyof typeof settings.notifications]
    await updateSettings({ notifications: { [key]: !current } as any })
  }

  const handleToggleEmergency = async (type: 'emergencyAlert' | 'emergencyCall') => {
    if (!settings) return
    await updateSettings({ [type]: !settings[type] })
  }

  // Emergency handlers
  const handleTriggerSOS = async (opts?: { forceCall?: boolean; forceAlert?: boolean }) => {
    const res = await post('/api/emergency/trigger', {
      ...opts,
      lat: geo.lat ?? undefined,
      lng: geo.lng ?? undefined,
    })
    if (!res.success) {
      const code = (res.data as any)?.code
      if (code === 'NO_CONTACTS') nav('contact-list')
    }
  }

  const handleCancelSOS = async () => {
    await post('/api/emergency/cancel', {})
    nav('dashboard')
  }

  // Stable function for splash completion — always show onboarding slides
  const handleSplashDone = useCallback(() => {
    nav('onboarding')
  }, [nav])

  return (
    <div className="fullscreen-app">
      {/* Install Banner */}
      {showInstallBanner && (
        <motion.div initial={{ y: -80 }} animate={{ y: 0 }} className="absolute top-0 left-0 right-0 z-50 bg-gradient-to-r from-safora-600 to-safora-800 px-4 py-3 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <LogoIcon size={28} variant="light" />
            </div>
            <div>
              <p className="text-white text-sm font-bold">Install SAFORA App</p>
              <p className="text-white/70 text-xs">
                {isIOS && !installPrompt
                  ? 'Tap Share → Add to Home Screen'
                  : 'Add to home screen'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setShowInstallBanner(false)
                try { localStorage.setItem('safora_install_dismissed', '1') } catch { /* silent */ }
              }}
              className="text-white/60 text-xs px-2 py-1"
            >
              Later
            </button>
            {!(isIOS && !installPrompt) && (
              <button onClick={handleInstall} className="bg-white text-safora-700 text-xs font-bold px-4 py-1.5 rounded-full">Install</button>
            )}
          </div>
        </motion.div>
      )}
      <>
        {currentScreen === 'splash' && <SplashScreen key="splash" onDone={handleSplashDone} />}
        {currentScreen === 'onboarding' && <OnboardingScreen key="ob" nav={nav} />}
        {currentScreen === 'emergency-setup' && <EmergencySetupScreen key="es" nav={nav} toggles={toggles} setToggles={setToggles} onToggle={handleToggleEmergency} onSaveContact={handleSaveContact} />}
        {currentScreen === 'contact-list' && <ContactListScreen key="cl" nav={nav} contacts={contacts} onDelete={handleDeleteContact} onEdit={handleEditContact} loading={contactsLoading} />}
        {currentScreen === 'add-contact' && <AddContactScreen key="ac2" nav={nav} editingContact={editingContact} onSave={handleSaveContact} loading={contactsLoading} />}
        {currentScreen === 'location-permission' && <LocationPermScreen key="lp" nav={nav} />}
        {currentScreen === 'camera-permission' && <CameraPermScreen key="cp" nav={nav} />}
        {currentScreen === 'dashboard' && <DashboardScreen key="db" nav={nav} speed={geo.speed} speedSource={geo.speedSource} userProfile={userProfile} />}
        {currentScreen === 'emergency-call' && <EmergencyCallScreen key="ec" nav={nav} onTriggerSOS={handleTriggerSOS} contacts={contacts} />}
        {currentScreen === 'no-response' && <NoResponseScreen key="nr" nav={nav} countdown={countdown} onCancel={handleCancelSOS} />}
        {currentScreen === 'music-player' && <MusicPlayerScreen key="mp" nav={nav} />}
        {currentScreen === 'speed-alert' && <SpeedAlertScreen key="sa" nav={nav} currentSpeed={geo.speed} speedLimit={settings?.speedLimit ?? 80} />}
        {currentScreen === 'high-speed-alert' && <HighSpeedAlertScreen key="hsa" nav={nav} currentSpeed={geo.speed} speedLimit={settings?.speedLimit ?? 80} onTriggerSOS={handleTriggerSOS} />}
        {currentScreen === 'gps-info' && <GPSInfoScreen key="gps" nav={nav} geo={geo} />}
        {currentScreen === 'crash-detection' && <CrashDetectionScreen key="cd" nav={nav} onTriggerSOS={handleTriggerSOS} impactG={crashImpactG} />}
        {currentScreen === 'ai-chat' && <AIChatScreen key="ac" nav={nav} />}
        {currentScreen === 'live-location' && <LiveLocationScreen key="ll" nav={nav} />}
        {currentScreen === 'monitoring' && <MonitoringScreen key="mon" nav={nav} lat={geo.lat} lng={geo.lng} />}
        {currentScreen === 'settings' && <SettingsScreen key="st" nav={nav} userProfile={userProfile} onLogout={handleLogout} lang={lang} />}
        {currentScreen === 'profile' && <ProfileScreen key="pr" nav={nav} userProfile={userProfile} onSave={handleSaveProfile} onUploadImage={handleUploadImage} loading={apiLoading} lang={lang} />}
        {currentScreen === 'notifications' && <NotificationsScreen key="nt" nav={nav} settings={settings} onToggle={handleToggleNotification} onSetSpeedLimit={(v) => updateSettings({ speedLimit: v })} lang={lang} />}
        {currentScreen === 'help' && <HelpScreen key="hp" nav={nav} lang={lang} />}
        {currentScreen === 'about' && <AboutScreen key="ab" nav={nav} lang={lang} />}
        {currentScreen === 'privacy-policy' && <LegalScreen key="pp" nav={nav} type="privacy" />}
        {currentScreen === 'terms-of-service' && <LegalScreen key="tos" nav={nav} type="terms" />}
        {currentScreen === 'change-password' && <ChangePasswordScreen key="cp2" nav={nav} />}
        {currentScreen === 'language' && <LanguageScreen key="ln" nav={nav} settings={settings} onSave={updateSettings} />}
      </>
    </div>
  )
}

// ─── helpers ───
type Nav = (s: string) => void
const pageAnim = {
  style: { touchAction: 'pan-y' } as React.CSSProperties,
}


/* ============================================================
   SOCIAL BUTTONS
============================================================ */
function SocialButtons() {
  return (
    <div className="flex gap-4">
      <button className="w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center hover:shadow-lg transition-shadow border border-gray-100">
        <svg width="20" height="20" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
      </button>
      <button className="w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center hover:shadow-lg transition-shadow border border-gray-100">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#1DA1F2"><path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/></svg>
      </button>
      <button className="w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center hover:shadow-lg transition-shadow border border-gray-100">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
      </button>
    </div>
  )
}

/* ============================================================
   WELCOME SCREEN
============================================================ */
function WelcomeScreen({ nav }: { nav: Nav }) {
  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-10">
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="mb-4">
          <Logo size="md" variant="dark" />
        </motion.div>
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3, type: 'spring' }} className="mb-8">
          <div className="w-36 h-36 rounded-full bg-gradient-to-br from-safora-100 to-safora-200 flex items-center justify-center shadow-lg shadow-safora-200/50">
            <LogoIcon size={100} variant="dark" />
          </div>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="text-center mb-10">
          <h1 className="text-3xl font-bold text-safora-800 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>Welcome</h1>
          <p className="text-safora-500 text-base">Your safety on the road<br />starts here</p>
        </motion.div>
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.7 }} className="w-full space-y-3">
          <button className="btn-primary" onClick={() => nav('signin')}>Sign In</button>
          <button className="btn-secondary" onClick={() => nav('signup')}>Sign Up</button>
        </motion.div>
      </div>
    </motion.div>
  )
}

/* ============================================================
   SIGN IN
============================================================ */
function SignInScreen({ nav, showPassword, setShowPassword }: { nav: Nav; showPassword: boolean; setShowPassword: (v: boolean) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSignIn = () => {
    if (email && password) {
      try { localStorage.setItem('safora_user_email', email) } catch {}
      nav('dashboard')
    }
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col px-8 pt-6">
        <button onClick={() => nav('welcome')} className="flex items-center gap-1 text-safora-500 text-sm mb-4 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Back
        </button>
        <div className="flex flex-col items-center mb-6">
          <Logo size="sm" variant="dark" />
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-safora-100 to-safora-200 flex items-center justify-center mt-4 shadow-md">
            <LogoIcon size={56} variant="dark" />
          </div>
        </div>
        <h2 className="text-xl font-bold text-safora-800 mb-6" style={{ fontFamily: 'Poppins, sans-serif' }}>Sign In</h2>
        <div className="space-y-4 mb-6">
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
            <input type="email" placeholder="example@gmail.com" className="safora-input" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
            <input type={showPassword ? 'text' : 'password'} placeholder="Password" className="safora-input" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSignIn()} />
            <button onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-safora-400 hover:text-safora-600 transition-colors">
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        <button className="btn-primary mb-3" onClick={handleSignIn}>Sign In</button>
        <button onClick={() => nav('forgot-password')} className="text-safora-500 text-xs font-medium hover:text-safora-700 hover:underline transition-colors mb-5 text-center">
          Forgot Password?
        </button>
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-16 bg-safora-200" /><span className="text-safora-400 text-sm">or continue with</span><div className="h-px w-16 bg-safora-200" />
          </div>
          <SocialButtons />
        </div>
        <div className="mt-auto pb-10 text-center">
          <p className="text-safora-400 text-sm">Don&apos;t have an account?{' '}<button onClick={() => nav('signup')} className="text-safora-600 font-semibold hover:underline">Sign Up</button></p>
        </div>
      </div>
    </motion.div>
  )
}

/* ============================================================
   SIGN UP
============================================================ */
function SignUpScreen({ nav, showPassword, setShowPassword }: { nav: Nav; showPassword: boolean; setShowPassword: (v: boolean) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSignUp = () => {
    if (name && email && password) {
      try { localStorage.setItem('safora_user_email', email); localStorage.setItem('safora_user_name', name) } catch {}
      nav('dashboard')
    }
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col px-8 pt-4">
        <button onClick={() => nav('welcome')} className="flex items-center gap-1 text-safora-500 text-sm mb-4 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Back
        </button>
        <div className="flex flex-col items-center mb-8">
          <Logo size="sm" variant="dark" />
          <div className="w-24 h-24 rounded-full bg-gradient-to-br from-safora-100 to-safora-200 flex items-center justify-center mt-4 shadow-md">
            <LogoIcon size={64} variant="dark" />
          </div>
        </div>
        <div className="space-y-4 mb-6">
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
            <input type="text" placeholder="Full Name" className="safora-input" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
            <input type="email" placeholder="example@gmail.com" className="safora-input" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
            <input type={showPassword ? 'text' : 'password'} placeholder="Password" className="safora-input" value={password} onChange={e => setPassword(e.target.value)} />
            <button onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-safora-400 hover:text-safora-600 transition-colors">
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        <button className="btn-primary mb-6" onClick={handleSignUp}>Sign Up</button>
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-16 bg-safora-200" /><span className="text-safora-400 text-sm">or continue with</span><div className="h-px w-16 bg-safora-200" />
          </div>
          <SocialButtons />
        </div>
        <div className="mt-auto pb-10 text-center">
          <p className="text-safora-400 text-sm">Already have an account?{' '}<button onClick={() => nav('signin')} className="text-safora-600 font-semibold hover:underline">Sign In</button></p>
        </div>
      </div>
    </motion.div>
  )
}

/* ============================================================
   FORGOT PASSWORD
============================================================ */
function ForgotPasswordScreen({ nav }: { nav: Nav }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col">
      <div className="flex-1 flex flex-col px-8 pt-6">
        <button onClick={() => nav('signin')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Back to Sign In
        </button>
        <div className="flex justify-center mb-8">
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}
            className="w-20 h-20 rounded-2xl bg-gradient-to-br from-safora-500 to-safora-700 flex items-center justify-center shadow-xl">
            <KeyRound size={36} className="text-white" />
          </motion.div>
        </div>
        <h2 className="text-2xl font-bold text-safora-800 mb-2 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>Forgot Password?</h2>
        <p className="text-safora-500 text-sm text-center mb-8">Enter your email and we&apos;ll send you<br />a reset link</p>
        {!sent ? (
          <>
            <div className="relative mb-6">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
              <input type="email" placeholder="example@gmail.com" className="safora-input" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={() => email && setSent(true)}>Send Reset Link</button>
          </>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mb-4">
              <CheckCircle2 size={36} className="text-accent" />
            </div>
            <h3 className="text-lg font-bold text-safora-800 mb-2">Email Sent!</h3>
            <p className="text-safora-500 text-sm text-center mb-8">Check your inbox for the<br />password reset link</p>
            <button className="btn-primary" onClick={() => nav('signin')}>Back to Sign In</button>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

/* ============================================================
   SPLASH — one continuous cinematic animation (video-like)
============================================================ */
function SplashScreen({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState(0)

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 400),
      setTimeout(() => setPhase(2), 1000),
      setTimeout(() => setPhase(3), 1800),
      setTimeout(() => setPhase(4), 2800),
      setTimeout(() => onDone(), 3500),
    ]
    return () => timers.forEach(clearTimeout)
  }, [onDone])

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8 }}
      className="flex-1 flex flex-col items-center justify-center relative overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #B0D9E3 0%, #83C5D3 25%, #4DA8BB 50%, #1A8FA6 75%, #0A3D4C 100%)' }}
    >
      <motion.div className="absolute rounded-full border-[2.5px] border-white/[0.08]" initial={{ width: 0, height: 0, top: '20%', left: '-10%', opacity: 0 }} animate={{ width: phase >= 0 ? 500 : 0, height: phase >= 0 ? 500 : 0, top: phase >= 0 ? '-15%' : '20%', left: phase >= 0 ? '-30%' : '-10%', opacity: phase >= 0 ? 1 : 0 }} transition={{ duration: 2, ease: 'easeOut' }} />
      <motion.div className="absolute rounded-full border-[2px] border-white/[0.12]" initial={{ width: 0, height: 0, top: '25%', left: '0%', opacity: 0 }} animate={{ width: phase >= 0 ? 380 : 0, height: phase >= 0 ? 380 : 0, top: phase >= 0 ? '-5%' : '25%', left: phase >= 0 ? '-20%' : '0%', opacity: phase >= 0 ? 1 : 0 }} transition={{ duration: 2, ease: 'easeOut', delay: 0.3 }} />
      <motion.div className="absolute rounded-full border-[2.5px] border-white/[0.08]" initial={{ width: 0, height: 0, bottom: '10%', right: '-10%', opacity: 0 }} animate={{ width: phase >= 1 ? 450 : 0, height: phase >= 1 ? 450 : 0, bottom: phase >= 1 ? '-20%' : '10%', right: phase >= 1 ? '-25%' : '-10%', opacity: phase >= 1 ? 1 : 0 }} transition={{ duration: 2, ease: 'easeOut' }} />
      <motion.div className="absolute rounded-full border-[2px] border-white/[0.12]" initial={{ width: 0, height: 0, bottom: '15%', right: '0%', opacity: 0 }} animate={{ width: phase >= 1 ? 320 : 0, height: phase >= 1 ? 320 : 0, bottom: phase >= 1 ? '-10%' : '15%', right: phase >= 1 ? '-15%' : '0%', opacity: phase >= 1 ? 1 : 0 }} transition={{ duration: 2, ease: 'easeOut', delay: 0.2 }} />
      <motion.div className="absolute rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.12) 0%, transparent 70%)' }} initial={{ width: 0, height: 0, opacity: 0 }} animate={{ width: phase >= 1 ? 300 : 0, height: phase >= 1 ? 300 : 0, opacity: phase >= 1 ? 1 : 0 }} transition={{ duration: 1.5, ease: 'easeOut' }} />
      <div className="flex flex-col items-center z-10">
        <motion.div initial={{ y: 80, opacity: 0, scale: 0.5 }} animate={{ y: phase >= 2 ? 0 : 80, opacity: phase >= 1 ? 1 : 0, scale: phase >= 2 ? 1 : phase >= 1 ? 0.7 : 0.5 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}>
          <motion.div animate={{ y: phase >= 2 ? [0, -8, 0] : 0 }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}>
            <LogoIcon size={phase >= 2 ? 140 : 100} variant="light" />
          </motion.div>
        </motion.div>
        <motion.div className="rounded-full bg-black/15 blur-md mt-2" initial={{ width: 0, height: 0, opacity: 0 }} animate={{ width: phase >= 2 ? 80 : 0, height: phase >= 2 ? 12 : 0, opacity: phase >= 2 ? 1 : 0 }} transition={{ duration: 1, ease: 'easeOut' }} />
        <motion.div className="mt-8" initial={{ y: 30, opacity: 0 }} animate={{ y: phase >= 3 ? 0 : 30, opacity: phase >= 3 ? 1 : 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
          <Logo size="lg" variant="light" />
        </motion.div>
        <motion.p className="text-white/60 text-sm mt-3 tracking-wide" initial={{ y: 20, opacity: 0 }} animate={{ y: phase >= 3 ? 0 : 20, opacity: phase >= 3 ? 1 : 0 }} transition={{ duration: 0.8, ease: 'easeOut', delay: 0.3 }}>
          Your safety on the road
        </motion.p>
      </div>
      <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-40">
        <div className="h-1 rounded-full bg-white/15 overflow-hidden">
          <motion.div className="h-full rounded-full bg-white/80" initial={{ width: '0%' }} animate={{ width: phase >= 4 ? '100%' : phase >= 3 ? '80%' : phase >= 2 ? '55%' : phase >= 1 ? '30%' : '5%' }} transition={{ duration: 1.2, ease: 'easeInOut' }} />
        </div>
      </div>
      <motion.div className="absolute inset-0 bg-white z-20 pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: phase >= 4 ? 1 : 0 }} transition={{ duration: 0.9, ease: 'easeIn' }} />
    </motion.div>
  )
}


/* ============================================================
   LOCATION PERMISSION
============================================================ */
function LocationPermScreen({ nav }: { nav: Nav }) {
  const requestLocation = () => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      // Triggers the native location prompt; proceed regardless of outcome.
      navigator.geolocation.getCurrentPosition(
        () => nav('camera-permission'),
        () => nav('camera-permission'),
        { enableHighAccuracy: true, timeout: 10000 },
      )
    } else {
      nav('camera-permission')
    }
  }
  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col items-center justify-center px-8">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }} className="w-28 h-28 rounded-3xl bg-gradient-to-br from-safora-500 to-safora-700 flex items-center justify-center mb-8 shadow-xl shadow-safora-300/50">
        <MapPin size={52} className="text-white" strokeWidth={1.5} />
      </motion.div>
      <h2 className="text-2xl font-bold text-safora-800 mb-3 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>Allow Location Access</h2>
      <p className="text-safora-500 text-center text-sm mb-10 leading-relaxed">For safe driving and emergency<br />response tracking</p>
      <div className="w-full space-y-3">
        <button className="btn-primary" onClick={requestLocation}>Allow</button>
        <button className="btn-danger" onClick={() => nav('camera-permission')}>Deny</button>
      </div>
    </motion.div>
  )
}

/* ============================================================
   CAMERA PERMISSION
============================================================ */
function CameraPermScreen({ nav }: { nav: Nav }) {
  const requestCamera = async () => {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        // Triggers the native camera prompt, then release the stream immediately.
        const stream = await navigator.mediaDevices.getUserMedia({ video: true })
        stream.getTracks().forEach((t) => t.stop())
      } catch {
        /* permission denied or unavailable — proceed anyway */
      }
    }
    nav('dashboard')
  }
  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col items-center justify-center px-8">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }} className="w-28 h-28 rounded-3xl bg-gradient-to-br from-safora-500 to-safora-700 flex items-center justify-center mb-8 shadow-xl shadow-safora-300/50">
        <Camera size={52} className="text-white" strokeWidth={1.5} />
      </motion.div>
      <h2 className="text-2xl font-bold text-safora-800 mb-3 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>Allow Camera Access</h2>
      <p className="text-safora-500 text-center text-sm mb-10 leading-relaxed">For Live Mood and movement<br />Detection And alerts</p>
      <div className="w-full space-y-3">
        <button className="btn-primary" onClick={requestCamera}>Allow</button>
        <button className="btn-danger" onClick={() => nav('dashboard')}>Deny</button>
      </div>
    </motion.div>
  )
}

/* ============================================================
   EMERGENCY SETUP — wired to settings API
============================================================ */
function EmergencySetupScreen({ nav, toggles, setToggles, onToggle, onSaveContact }: { nav: Nav; toggles: { alert: boolean; call: boolean }; setToggles: (v: { alert: boolean; call: boolean }) => void; onToggle: (type: 'emergencyAlert' | 'emergencyCall') => void; onSaveContact: (data: Partial<IEmergencyContact>) => Promise<void> }) {
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [phoneError, setPhoneError] = useState('')

  const handleSave = async () => {
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 7) {
      setPhoneError('Enter a valid phone number')
      return
    }
    setPhoneError('')
    setSaving(true)
    try {
      // Store in full international format (input is a Pakistan +92 number).
      await onSaveContact({ name: 'Emergency Contact', phone: `+92${digits.replace(/^0+/, '')}`, priority: 2, alertSms: true })
    } finally {
      setSaving(false)
    }
  }
  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-4 pb-24 overflow-y-auto">
        <div className="flex items-center gap-3 mb-1">
          <Logo size="sm" variant="dark" />
        </div>
        <p className="text-safora-400 text-xs mb-5">Your co-pilot for peace of mind</p>
        <div className="flex flex-col items-center mb-5">
          <div className="w-20 h-20 rounded-full bg-safora-100 flex items-center justify-center border-2 border-safora-200">
            <User size={36} className="text-safora-400" />
          </div>
        </div>
        <h2 className="text-lg font-bold text-safora-800 mb-4" style={{ fontFamily: 'Poppins, sans-serif' }}>Emergency Contact</h2>
        <div className="flex gap-2 mb-4">
          <div className="flex items-center gap-1 px-3 py-3 bg-white rounded-xl border border-safora-200 text-sm text-safora-600">+92</div>
          <div className="relative flex-1">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-safora-400" size={16} />
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Enter phone number" className="safora-input !pl-10" />
          </div>
        </div>
        {phoneError && <p className="text-red-500 text-xs mb-2">{phoneError}</p>}
        <button className="btn-primary mb-3 disabled:opacity-60" disabled={saving} onClick={handleSave}>{saving ? 'Saving…' : 'Save Contact'}</button>
        <div className="space-y-3 mt-4">
          <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-safora-100 shadow-sm">
            <div className="flex items-center gap-3">
              <AlertTriangle size={18} className="text-safora-600" />
              <span className="text-sm font-medium text-safora-800">Emergency Alert</span>
            </div>
            <button className={`toggle-track ${toggles.alert ? 'active' : ''}`} onClick={() => { setToggles({ ...toggles, alert: !toggles.alert }); onToggle('emergencyAlert') }}>
              <div className="toggle-thumb" />
            </button>
          </div>
          <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-safora-100 shadow-sm">
            <div className="flex items-center gap-3">
              <Phone size={18} className="text-safora-600" />
              <span className="text-sm font-medium text-safora-800">Emergency Call</span>
            </div>
            <button className={`toggle-track ${toggles.call ? 'active' : ''}`} onClick={() => { setToggles({ ...toggles, call: !toggles.call }); onToggle('emergencyCall') }}>
              <div className="toggle-thumb" />
            </button>
          </div>
        </div>
        <button className="btn-primary mt-4" onClick={() => nav('emergency-call')}>Emergency Call</button>
      </div>
      <BottomNav active="emergency-setup" onNavigate={(s) => nav(s as Screen)} />
    </motion.div>
  )
}

/* ============================================================
   CONTACT LIST — wired to real contacts API
============================================================ */
function ContactListScreen({ nav, contacts, onDelete, onEdit, loading }: { nav: Nav; contacts: IEmergencyContact[]; onDelete: (id: string) => void; onEdit: (c: IEmergencyContact) => void; loading: boolean }) {
  const avatarColors = ['bg-amber-100', 'bg-pink-100', 'bg-purple-100', 'bg-rose-100', 'bg-blue-100', 'bg-green-100', 'bg-teal-100', 'bg-orange-100']

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-4 pb-24 overflow-y-auto">
        <div className="flex items-center justify-between mb-1">
          <Logo size="sm" variant="dark" />
          <button onClick={() => nav('emergency-setup')} className="text-safora-500 text-xs hover:text-safora-700 flex items-center gap-1">
            <ArrowLeft size={14} /> Back
          </button>
        </div>
        <p className="text-safora-400 text-xs mb-5">Your co-pilot for peace of mind</p>
        <h2 className="text-lg font-bold text-safora-800 mb-4" style={{ fontFamily: 'Poppins, sans-serif' }}>Emergency Contact</h2>

        {loading && contacts.length === 0 ? (
          <div className="flex justify-center py-8"><Loader2 className="animate-spin text-safora-400" size={24} /></div>
        ) : contacts.length === 0 ? (
          <p className="text-safora-400 text-sm text-center py-8">No emergency contacts yet</p>
        ) : (
          <div className="space-y-3">
            {contacts.map((c, i) => (
              <motion.div key={c._id} initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.1 }}
                className="flex items-center gap-3 p-3.5 bg-white rounded-xl border border-safora-100 shadow-sm hover:shadow-md transition-shadow">
                <div className={`w-11 h-11 rounded-full ${avatarColors[i % avatarColors.length]} flex items-center justify-center text-xl`}>{c.avatar || '👤'}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-safora-800">{c.name}</p>
                  <p className="text-xs text-safora-400 truncate">{c.phone}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => onEdit(c)} className="w-8 h-8 rounded-lg bg-safora-50 flex items-center justify-center text-safora-600 hover:bg-safora-100 transition-colors"><Edit3 size={14} /></button>
                  <button onClick={() => onDelete(c._id)} className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center text-emergency hover:bg-red-100 transition-colors"><Trash2 size={14} /></button>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        <button onClick={() => nav('add-contact')} className="mt-6 flex items-center justify-center gap-2 p-3.5 bg-safora-50 rounded-xl border-2 border-dashed border-safora-200 text-safora-600 font-medium text-sm hover:bg-safora-100 transition-colors">
          <Plus size={18} /> Add Emergency Contact
        </button>
      </div>
      <BottomNav active="contact-list" onNavigate={(s) => nav(s as Screen)} />
    </motion.div>
  )
}

/* ============================================================
   DASHBOARD — wired to trip API
============================================================ */
function DashboardScreen({ nav, speed, speedSource, userProfile }: {
  nav: Nav; speed: number; userProfile: any
  speedSource: 'gps' | 'calculated' | 'simulated'
}) {
  const maxSpeed = 180
  const percentage = Math.min(Math.max(speed / maxSpeed, 0), 1)
  const circumference = 2 * Math.PI * 88
  const arcSpan = 0.78 // 280° arc
  const dashOffset = circumference * (1 - percentage * arcSpan)

  const getSpeedColor = () => {
    if (speed < 40) return '#5DD9CE'   // teal-light — safe
    if (speed < 80) return '#F4A261'   // amber — caution
    return '#E63946'                   // red — danger
  }
  const speedColor = getSpeedColor()

  // Personalised greeting
  const hour = new Date().getHours()
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = (userProfile?.name || 'Driver').split(' ')[0]
  const initials = (userProfile?.name || 'U').split(' ').map((s: string) => s[0]).join('').slice(0, 2).toUpperCase()

  // Quick action tiles — colour goes on a small icon halo, not the whole tile bg.
  const actions: { key: string; label: string; icon: any; tint: string; ring: string; nav: string }[] = [
    { key: 'music',   label: 'Music',   icon: Music,         tint: '#A855F7', ring: 'rgba(168,85,247,0.18)',  nav: 'music-player' },
    { key: 'sos',     label: 'SOS',     icon: Shield,        tint: '#EF4444', ring: 'rgba(239,68,68,0.18)',   nav: 'emergency-call' },
    { key: 'share',   label: 'Location', icon: MapPin,      tint: '#3B82F6', ring: 'rgba(59,130,246,0.18)',  nav: 'live-location' },
    { key: 'speed',   label: 'Speed',   icon: Zap,           tint: '#FB923C', ring: 'rgba(251,146,60,0.18)',  nav: 'speed-alert' },
    { key: 'gps',     label: 'GPS',     icon: Navigation,    tint: '#14B8A6', ring: 'rgba(20,184,166,0.18)',  nav: 'gps-info' },
  ]

  const aiQuote = speed > 100
    ? 'Ease off a little and keep it steady.'
    : 'Drive safe — stay focused and alert.'

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col overflow-hidden relative"
      style={{ background: 'radial-gradient(130% 90% at 50% 0%, #2A9BBB 0%, #1C6D81 40%, #0D3D4A 100%)' }}>

      {/* Ambient aurora glow orbs */}
      <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full blur-3xl opacity-35"
        style={{ background: 'radial-gradient(circle, #2EC4B6 0%, transparent 70%)' }} />
      <div className="pointer-events-none absolute top-32 -right-20 w-80 h-80 rounded-full blur-3xl opacity-25"
        style={{ background: 'radial-gradient(circle, #1C6D81 0%, transparent 70%)' }} />
      <div className="pointer-events-none absolute bottom-0 left-1/4 w-72 h-72 rounded-full blur-3xl opacity-20"
        style={{ background: 'radial-gradient(circle, #14B8A6 0%, transparent 70%)' }} />

      {/* Subtle decorative grid */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)', backgroundSize: '22px 22px' }} />

      {/* Top glare highlight */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.07) 0%, transparent 100%)' }} />

      {/* Header — pinned to top */}
      <div className="flex items-center justify-between px-5 pt-5 pb-2 relative z-10">
        <div className="flex flex-col">
          <span className="text-2xl font-extrabold tracking-[0.18em] uppercase"
            style={{
              fontFamily: 'Poppins, sans-serif',
              background: 'linear-gradient(135deg, #ffffff 0%, #5DD9CE 60%, #2EC4B6 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 0 12px rgba(46,196,182,0.5))',
            }}>
            Safora
          </span>
          <span className="text-[10px] tracking-[0.25em] uppercase text-white/35 -mt-0.5">Drive Safe</span>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-between px-5 pt-6 pb-32 overflow-y-auto relative min-h-0">

        {/* Hero Speedometer */}
        <div className="flex flex-col items-center mt-8 mb-6" style={{ animation: 'slideUp 0.5s ease-out both', animationDelay: '0.08s' }}>
          <div className="relative w-[208px] h-[208px]">
            <svg viewBox="0 0 200 200" className="w-full h-full -rotate-[140deg]">
              <defs>
                <linearGradient id="speedArc" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={speedColor} stopOpacity="1" />
                  <stop offset="100%" stopColor={speedColor} stopOpacity="0.55" />
                </linearGradient>
              </defs>
              {/* Track */}
              <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14"
                strokeDasharray={circumference} strokeDashoffset={circumference * (1 - arcSpan)} strokeLinecap="round" />
              {/* Inner hairline ring */}
              <circle cx="100" cy="100" r="72" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              {/* Progress */}
              <circle cx="100" cy="100" r="88" fill="none" stroke="url(#speedArc)" strokeWidth="14"
                strokeDasharray={circumference} strokeDashoffset={dashOffset} strokeLinecap="round"
                style={{ filter: `drop-shadow(0 0 16px ${speedColor}55)`, transition: 'stroke-dashoffset 0.6s ease, stroke 0.4s ease' }} />
            </svg>
            {/* Soft glow behind the digits */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-28 h-28 rounded-full blur-2xl opacity-60" style={{ background: `radial-gradient(circle, ${speedColor}40 0%, transparent 70%)`, transition: 'background 0.4s ease' }} />
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[68px] leading-none font-bold text-white tracking-tight" style={{ fontFamily: 'Poppins, sans-serif', letterSpacing: '-0.04em', textShadow: `0 0 24px ${speedColor}40` }}>
                {Math.round(speed)}
              </span>
              <span className="text-white/45 text-[10px] font-medium uppercase tracking-[0.18em] mt-1">km/h</span>
              <span className="text-white/25 text-[9px] mt-0.5 tracking-wide">
                {speedSource === 'gps' ? 'GPS Doppler' : speedSource === 'calculated' ? 'GPS Calc' : 'Simulated'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* Driver Monitor — stays near the top with the speedometer */}
          <button onClick={() => nav('monitoring')}
            className="w-full mb-3 rounded-2xl p-3.5 text-left active:scale-[0.985] transition-transform relative overflow-hidden shrink-0"
            style={{
              background: 'linear-gradient(135deg, rgba(16,185,129,0.22) 0%, rgba(5,150,105,0.10) 100%)',
              border: '1px solid rgba(16,185,129,0.35)',
              boxShadow: '0 12px 30px -14px rgba(16,185,129,0.45)',
              animation: 'slideUp 0.5s ease-out both',
              animationDelay: '0.2s',
            }}>
            <div className="pointer-events-none absolute -top-10 -right-10 w-40 h-40 rounded-full blur-3xl opacity-40"
              style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 70%)' }} />
            <div className="flex items-center gap-3 relative">
              <div className="relative shrink-0">
                <div className="absolute inset-0 rounded-xl bg-emerald-400/40 blur-md animate-pulse" />
                <div className="relative w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/40">
                  <Video size={20} className="text-white" />
                </div>
              </div>
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <p className="text-white text-sm font-bold" style={{ fontFamily: 'Poppins, sans-serif' }}>Driver Monitor</p>
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-bold uppercase tracking-wide">Live</span>
              </div>
              <ChevronRight size={18} className="text-emerald-300 shrink-0" />
            </div>
          </button>

          {/* Alex + Quick Actions — pushed down to the bottom of the screen */}
          <button onClick={() => nav('ai-chat')}
            className="w-full mb-5 rounded-2xl p-4 text-left active:scale-[0.985] transition-transform"
          style={{
            background: 'linear-gradient(135deg, rgba(46,196,182,0.10) 0%, rgba(28,109,129,0.06) 100%)',
            border: '1px solid rgba(46,196,182,0.15)',
            animation: 'slideUp 0.5s ease-out both',
            animationDelay: '0.26s',
          }}>
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-accent to-accent-dark flex items-center justify-center shadow-lg shadow-accent/20">
                <Bot size={20} className="text-white" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0D3D4A]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-white text-sm font-semibold">Alex</p>
                <span className="text-white/35 text-[10px]">AI Assistant</span>
              </div>
              <p className="text-white/65 text-xs mt-0.5 truncate">&ldquo;{aiQuote}&rdquo;</p>
            </div>
            <ChevronRight size={16} className="text-white/30" />
          </div>
        </button>

        {/* Quick Actions — header + grid grouped so they stay tightly coupled */}
        <div>
          <div className="flex items-center justify-between mb-3 px-1" style={{ animation: 'slideUp 0.5s ease-out both', animationDelay: '0.32s' }}>
            <p className="text-white/45 text-[11px] font-semibold tracking-[0.18em] uppercase">Quick Actions</p>
          </div>

          <div className="grid grid-cols-5 gap-2" style={{ animation: 'slideUp 0.5s ease-out both', animationDelay: '0.38s' }}>
            {actions.map((a) => {
              const Icon = a.icon
              return (
                <button
                  key={a.key}
                  onClick={() => nav(a.nav)}
                  className="rounded-2xl p-2.5 flex flex-col items-center gap-1.5 active:scale-95 hover:-translate-y-0.5 transition-all duration-200"
                  style={{
                    background: 'linear-gradient(160deg, rgba(46,196,182,0.08) 0%, rgba(28,109,129,0.04) 100%)',
                    border: '1px solid rgba(46,196,182,0.12)',
                    boxShadow: '0 8px 20px -12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.07)',
                  }}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ background: `radial-gradient(circle at 30% 25%, ${a.tint}38 0%, ${a.tint}14 100%)`, boxShadow: `0 0 0 1px ${a.tint}30 inset, 0 4px 12px -4px ${a.tint}55` }}
                  >
                    <Icon size={18} style={{ color: a.tint, filter: `drop-shadow(0 0 6px ${a.tint}70)` }} />
                  </div>
                  <span className="text-white/85 text-[10.5px] font-medium text-center leading-tight">{a.label}</span>
                </button>
              )
            })}
          </div>
        </div>
        </div>

      </div>

      <BottomNav active="dashboard" onNavigate={(s) => nav(s as Screen)} />
    </motion.div>
  )
}

/* ============================================================
   EMERGENCY CALL — wired to emergency API
============================================================ */
function EmergencyCallScreen({ nav, onTriggerSOS, contacts }: { nav: Nav; onTriggerSOS: (opts?: { forceCall?: boolean; forceAlert?: boolean }) => void; contacts: IEmergencyContact[] }) {
  useEffect(() => {
    // Explicit call action — force a real voice call regardless of the background toggle.
    onTriggerSOS({ forceCall: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const primaryContact = contacts[0]

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center relative"
      style={{ background: 'linear-gradient(180deg, #0A3D4C 0%, #0F5567 50%, #1A8FA6 100%)' }}>
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <p className="text-emergency-light font-semibold text-sm mb-2">Emergency Call</p>
        <h2 className="text-white text-xl font-bold mb-8" style={{ fontFamily: 'Poppins, sans-serif' }}>Calling Emergency Contact</h2>
        <div className="relative mb-8">
          <div className="w-32 h-32 rounded-full bg-gradient-to-br from-safora-300 to-safora-400 flex items-center justify-center relative z-10 shadow-xl">
            <LogoIcon size={90} variant="light" />
          </div>
          <div className="absolute inset-[-16px] rounded-full border-2 border-white/10 animate-ping" style={{ animationDuration: '2s' }} />
          <div className="absolute inset-[-32px] rounded-full border border-white/5 animate-ping" style={{ animationDuration: '2.5s' }} />
        </div>
        <div className="flex items-center gap-2 mb-6">
          <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          <span className="text-white/70 text-sm">Connecting...</span>
        </div>
        <h3 className="text-white text-lg font-bold mb-1">{primaryContact?.name || 'Emergency Contact'}</h3>
        <p className="text-white/50 text-sm mb-10">{primaryContact?.phone || 'No contacts set up'}</p>
        <div className="flex gap-6">
          {[
            { icon: Mic, label: 'Mute' },
            { icon: PhoneCall, label: 'Speaker' },
            { icon: Video, label: 'Video' },
            { icon: MessageSquare, label: 'Message' },
          ].map((item) => (
            <button key={item.label} className="flex flex-col items-center gap-1.5">
              <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 active:bg-white/30 transition-colors border border-white/10">
                <item.icon size={20} className="text-white" />
              </div>
              <span className="text-white/50 text-[10px]">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="pb-12">
        <button onClick={() => nav('no-response')} className="w-16 h-16 rounded-full bg-emergency flex items-center justify-center shadow-lg shadow-emergency/30 hover:scale-110 active:scale-95 transition-transform">
          <Phone size={24} className="text-white rotate-[135deg]" />
        </button>
        <p className="text-white/40 text-[10px] mt-2 text-center">End Call</p>
      </div>
    </motion.div>
  )
}

/* ============================================================
   NO RESPONSE DETECTED — wired to emergency API
============================================================ */
// Both paths into this screen (drowsy auto-escalation, manual SOS) already trigger the
// call/alert before this screen ever mounts — the countdown is a visual/cancel window
// only and must NOT fire another trigger at zero, or every SOS places a duplicate call.
function NoResponseScreen({ nav, countdown, onCancel }: { nav: Nav; countdown: number; onCancel: () => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center"
      style={{ background: 'linear-gradient(180deg, #0A3D4C 0%, #0F5567 50%, #1A8FA6 100%)' }}>
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-2 h-2 rounded-full bg-emergency animate-pulse" />
          <span className="text-emergency-light font-semibold text-sm">Live Alert</span>
        </div>
        <h2 className="text-white text-xl font-bold mb-8 text-center" style={{ fontFamily: 'Poppins, sans-serif' }}>No Response Detected</h2>
        <div className="w-28 h-28 rounded-full bg-gradient-to-br from-safora-300 to-safora-400 flex items-center justify-center mb-8 shadow-xl">
          <LogoIcon size={80} variant="light" />
        </div>
        <div className="relative w-24 h-24 mb-4">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
            <circle cx="50" cy="50" r="42" fill="none" stroke="#E63946" strokeWidth="6" strokeDasharray={264} strokeDashoffset={264 * (1 - countdown / 10)} strokeLinecap="round" className="transition-all duration-1000" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-4xl font-bold text-white animate-countdown">{countdown}</span>
          </div>
        </div>
        <p className="text-white/60 text-sm mb-2">Seconds Remaining</p>
        <p className="text-white/50 text-xs mb-10 text-center">Emergency contacts will be notified...</p>
        <button onClick={onCancel} className="px-10 py-3.5 bg-gradient-to-r from-accent-dark to-accent text-white rounded-2xl font-semibold shadow-lg shadow-accent/30 hover:scale-105 active:scale-95 transition-transform">
          I&apos;M Awake
        </button>
        <p className="text-white/40 text-xs mt-4 text-center">Tap button to cancel emergency dispatch</p>
        <button onClick={() => nav('dashboard')} className="mt-6 text-white/50 text-xs underline hover:text-white/80 transition-colors">
          Back to Dashboard
        </button>
      </div>
    </motion.div>
  )
}

/* ============================================================
   MONITORING — YOLO (per-frame) + BiLSTM (30-frame)
============================================================ */
const AI_PROXY = '/api/detect'

const RISK_COLORS: Record<string, { bg: string; border: string; text: string; glow: string }> = {
  SAFE:    { bg: 'rgba(16,185,129,0.15)',  border: 'rgba(16,185,129,0.35)',  text: '#6EE7B7', glow: '#10B981' },
  WARNING: { bg: 'rgba(251,146,60,0.15)',  border: 'rgba(251,146,60,0.35)',  text: '#FCD34D', glow: '#F59E0B' },
  HIGH:    { bg: 'rgba(239,68,68,0.18)',   border: 'rgba(239,68,68,0.40)',   text: '#FCA5A5', glow: '#EF4444' },
}

interface YoloResult  { cls: string; conf: number; risk: string; emoji: string }
interface LstmResult  { cls: string; conf: number; risk: string; emoji: string; mood: string }
interface DetectData  {
  prediction: string; confidence: number; emoji: string; mood: string; risk: string
  yolo: YoloResult | null; lstm: LstmResult | null
  buffer_size: number; lstm_window: number; batch_count?: number; yolo_sleepy_streak?: number
}

const SLEEPY_CLS    = new Set(['SleepyDriving', 'Yawn'])
const DANGEROUS_CLS = new Set(['Drinking', 'DangerousDriving', 'Distracted'])
let autoPlayOnMount = false   // signal to MusicPlayerScreen to auto-start
const ALERT_TRACKS = [
  '/audio/english-enthusiast.mp3', '/audio/english-pop-1.mp3', '/audio/english-pop-2.mp3',
  '/audio/english-pop-3.mp3', '/audio/english-pop-4.mp3', '/audio/road-beats-1.mp3',
  '/audio/road-beats-2.mp3', '/audio/road-beats-3.mp3', '/audio/road-beats-4.mp3',
]

function MonitoringScreen({ nav, lat, lng }: { nav: Nav; lat: number | null; lng: number | null }) {
  const videoRef       = useRef<HTMLVideoElement>(null)
  const canvasRef      = useRef<HTMLCanvasElement>(null)
  const streamRef      = useRef<MediaStream | null>(null)
  const timerRef       = useRef<ReturnType<typeof setInterval> | null>(null)
  const fpsRef         = useRef(0)
  const prevBufRef     = useRef(0)
  const prevBatchRef          = useRef(0)
  const focusAlertActiveRef   = useRef(false)
  const drowsyNoResponseRef   = useRef(false)   // true when driver ignored the drowsy warning
  const noResponseTimerRef    = useRef<any>(null)
  const audioRef              = useRef<HTMLAudioElement | null>(null)
  const recognitionRef = useRef<any>(null)
  const voicePhaseRef  = useRef<'idle'|'asking'|'listening'|'playing'>('idle')
  const navRef         = useRef(nav)
  useEffect(() => { navRef.current = nav }, [nav])
  const latRef = useRef(lat)
  const lngRef = useRef(lng)
  useEffect(() => { latRef.current = lat; lngRef.current = lng }, [lat, lng])

  const [phase, setPhase]               = useState<'idle'|'starting'|'warmup'|'running'|'error'>('idle')
  const [errMsg, setErrMsg]             = useState('')
  const [data, setData]                 = useState<DetectData | null>(null)
  const [fps, setFps]                   = useState(0)
  const [alertCount, setAlertCount]     = useState(0)
  const [frameCount, setFrameCount]     = useState(0)
  const [batchCount, setBatchCount]     = useState(0)
  const [voicePhase, _setVoicePhase]    = useState<'idle'|'asking'|'listening'|'playing'>('idle')
  const [voiceHint, setVoiceHint]       = useState('')
  const [nowPlaying, setNowPlaying]     = useState('')
  const [musicPaused, setMusicPaused]   = useState(false)
  const [shouldAskMusic, setShouldAskMusic]   = useState(false)
  const [focusAlertActive, setFocusAlertActive] = useState(false)
  const [focusAlertText, setFocusAlertText]     = useState('')

  const setVoicePhase = (p: typeof voicePhaseRef.current) => {
    voicePhaseRef.current = p; _setVoicePhase(p)
  }

  // ── stop voice / music ──────────────────────────────────────────────────
  const stopVoice = useCallback(() => {
    if (noResponseTimerRef.current) { clearTimeout(noResponseTimerRef.current); noResponseTimerRef.current = null }
    window.speechSynthesis?.cancel()
    try { recognitionRef.current?.abort() } catch {}
    recognitionRef.current = null
    voicePhaseRef.current = 'idle'; _setVoicePhase('idle')
  }, [])

  const stopMusic = useCallback(() => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = ''; audioRef.current = null }
    voicePhaseRef.current = 'idle'; _setVoicePhase('idle'); setNowPlaying('')
  }, [])

  const stop = useCallback(() => {
    if (timerRef.current)  { clearTimeout(timerRef.current as any); timerRef.current = null }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null }
    if (videoRef.current)  videoRef.current.srcObject = null
    stopVoice(); stopMusic()
    setPhase('idle')
  }, [stopVoice, stopMusic])

  // ── play music ───────────────────────────────────────────────────────────
  const playMusicTrack = useCallback(() => {
    const src = ALERT_TRACKS[Math.floor(Math.random() * ALERT_TRACKS.length)]
    const audio = new Audio(src)
    audio.volume = 0.85
    audio.preload = 'auto'
    const label = (s: string) => s.split('/').pop()!.replace(/\.mp3$/,'').replace(/-/g,' ')
    audio.onended = () => {
      const next = ALERT_TRACKS[Math.floor(Math.random() * ALERT_TRACKS.length)]
      if (audioRef.current) { audioRef.current.src = next; audioRef.current.load(); setNowPlaying(label(next)); audioRef.current.play().catch(()=>{}) }
    }
    audioRef.current = audio
    setNowPlaying(label(src))
    voicePhaseRef.current = 'playing'; _setVoicePhase('playing')
    setMusicPaused(false)
    audio.load()
    audio.play().catch(() => { setTimeout(() => { audio.play().catch(() => {}) }, 300) })
  }, [])

  // ── tap-to-play (manual fallback) ────────────────────────────────────────
  const tapToPlay = useCallback(() => {
    try { recognitionRef.current?.stop() } catch {}
    recognitionRef.current = null
    voicePhaseRef.current = 'idle'; _setVoicePhase('idle')
    autoPlayOnMount = true
    navRef.current('music-player')
  }, [])

  // ── speech recognition ───────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    voicePhaseRef.current = 'listening'; _setVoicePhase('listening')
    setVoiceHint('')

    // 10-second no-response timer — fires if driver neither says yes nor no
    if (noResponseTimerRef.current) clearTimeout(noResponseTimerRef.current)
    noResponseTimerRef.current = setTimeout(() => {
      noResponseTimerRef.current = null
      if (voicePhaseRef.current !== 'listening') return
      try { recognitionRef.current?.stop() } catch {}
      recognitionRef.current = null
      voicePhaseRef.current = 'idle'; _setVoicePhase('idle')
      drowsyNoResponseRef.current = true   // flag: driver ignored the warning
      window.speechSynthesis?.cancel()
      const utter = new SpeechSynthesisUtterance('No response. Resuming monitoring. Please stay alert!')
      window.speechSynthesis.speak(utter)
    }, 10000)

    if (!SR) { setVoiceHint('Voice recognition isn’t supported in this browser — tap a button below.'); return }

    const clearNoResponseTimer = () => {
      if (noResponseTimerRef.current) { clearTimeout(noResponseTimerRef.current); noResponseTimerRef.current = null }
    }
    const handleYes = () => {
      clearNoResponseTimer()
      recognitionRef.current = null
      voicePhaseRef.current = 'idle'; _setVoicePhase('idle')
      autoPlayOnMount = true
      navRef.current('music-player')
    }
    const handleNo = () => {
      clearNoResponseTimer()
      recognitionRef.current = null
      voicePhaseRef.current = 'idle'; _setVoicePhase('idle')
      window.speechSynthesis?.cancel()
      const utter = new SpeechSynthesisUtterance('Okay! Stay focused and drive safe.')
      window.speechSynthesis.speak(utter)
    }

    let retries = 0
    const listenOnce = () => {
      if (voicePhaseRef.current !== 'listening') return
      const rec = new SR()
      rec.lang = 'en-US'; rec.continuous = false; rec.interimResults = false; rec.maxAlternatives = 5
      recognitionRef.current = rec

      rec.onresult = (e: any) => {
        const texts: string[] = Array.from(e.results as any[]).flatMap((r: any) =>
          Array.from(r as any[]).map((a: any) => (a.transcript as string).toLowerCase().trim()))
        const heard = texts.join(' ')
        const yes = /\b(yes|yeah|yep|yup|sure|ok|okay|play|music|go|start|haan|ha|please|alright)\b/.test(heard)
          || heard.startsWith('yes') || heard === 'yes'
        if (yes) handleYes(); else handleNo()
      }
      rec.onerror = (e: any) => {
        console.error('[voice] SpeechRecognition error:', e?.error)
        if (recognitionRef.current === rec) recognitionRef.current = null
        if (voicePhaseRef.current !== 'listening') return
        // Chrome's mic often reports "no-speech" if the driver starts talking a beat
        // late — retry a couple times instead of giving up on the very first miss.
        if (e?.error === 'no-speech' && retries < 3) {
          retries++
          listenOnce()
          return
        }
        if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') {
          setVoiceHint('Microphone access blocked — allow it in your browser, or tap a button below.')
        } else if (e?.error === 'audio-capture') {
          setVoiceHint('No microphone found — tap a button below.')
        } else if (e?.error !== 'aborted') {
          setVoiceHint('Didn’t catch that — tap a button below.')
        }
      }
      rec.onend = () => { if (recognitionRef.current === rec) recognitionRef.current = null }
      try { rec.start() } catch (err) { console.error('[voice] rec.start() failed:', err) }
    }

    setTimeout(listenOnce, 800)
  }, [])

  // ── Alex asks via voice ──────────────────────────────────────────────────
  const DROWSY_PROMPTS = [
    "Hey! You look drowsy. Can I play a song for you to keep you alert? Say yes or no.",
    "I noticed you seem sleepy. Would you like me to play some music for you? Just say yes!",
    "You look a bit drowsy. Shall I play an upbeat song to help you stay awake? Say yes or no.",
    "Alert! You seem drowsy. Can I play music to keep you focused? Say yes to play.",
  ]
  const askAlexVoice = useCallback(async () => {
    if (voicePhaseRef.current !== 'idle') return
    voicePhaseRef.current = 'asking'; _setVoicePhase('asking')
    window.speechSynthesis?.cancel()

    // Ask Gemini to generate the drowsy question; fall back to hardcoded if it fails
    let text = DROWSY_PROMPTS[Math.floor(Math.random() * DROWSY_PROMPTS.length)]
    try {
      const res = await fetch('/api/detect/gemini-drowsy')
      if (res.ok) {
        const json = await res.json()
        if (json.question) text = json.question
      }
    } catch {}

    const utter = new SpeechSynthesisUtterance(text)
    utter.rate = 0.92; utter.pitch = 1.05; utter.volume = 1
    const estMs = Math.max(3500, text.length * 75)
    const ttsTimer = setTimeout(() => startListening(), estMs)
    utter.onend   = () => { clearTimeout(ttsTimer); startListening() }
    utter.onerror = () => { clearTimeout(ttsTimer); startListening() }
    window.speechSynthesis.speak(utter)
  }, [startListening])

  // ── "Focus on the road" alert — fires on LSTM dangerous batch ───────────
  const triggerFocusAlert = useCallback(() => {
    if (focusAlertActiveRef.current) return
    focusAlertActiveRef.current = true
    setFocusAlertActive(true)

    const alertText = 'Focus on the road.'
    setFocusAlertText(alertText)
    window.speechSynthesis?.cancel()

    // Speak the alert 3 times
    let remaining = 3
    const speakNext = () => {
      if (remaining <= 0) {
        focusAlertActiveRef.current = false
        setFocusAlertActive(false)
        setFocusAlertText('')
        return
      }
      remaining--
      const utter = new SpeechSynthesisUtterance(alertText)
      utter.rate = 0.9; utter.pitch = 1.15; utter.volume = 1
      utter.onend   = () => setTimeout(speakNext, 500)
      utter.onerror = () => setTimeout(speakNext, 500)
      window.speechSynthesis.speak(utter)
    }
    speakNext()
  }, [])

  // ── trigger ask when sleepy batch fires ─────────────────────────────────
  useEffect(() => {
    if (!shouldAskMusic) return
    setShouldAskMusic(false)
    askAlexVoice()
  }, [shouldAskMusic, askAlexVoice])

  const toggleMusic = () => {
    if (!audioRef.current) return
    if (musicPaused) { audioRef.current.play().catch(()=>{}); setMusicPaused(false) }
    else             { audioRef.current.pause(); setMusicPaused(true) }
  }

  useEffect(() => () => stop(), [stop])

  useEffect(() => {
    if (phase !== 'running') return
    const id = setInterval(() => { setFps(fpsRef.current); fpsRef.current = 0 }, 1000)
    return () => clearInterval(id)
  }, [phase])

  const start = async () => {
    setPhase('starting'); setErrMsg(''); setData(null); setAlertCount(0); setFrameCount(0)
    prevBatchRef.current = 0; setBatchCount(0)
    focusAlertActiveRef.current = false; setFocusAlertActive(false); setFocusAlertText('')
    drowsyNoResponseRef.current = false
    if (noResponseTimerRef.current) { clearTimeout(noResponseTimerRef.current); noResponseTimerRef.current = null }
    try {
      // Briefly request mic alongside the camera to initialize combined webcam+mic
      // devices into AV-capable mode (video-only can lock out the audio interface
      // entirely). Then immediately release the audio track — holding it open
      // ourselves for the whole session would instead block SpeechRecognition's
      // own later mic request from ever starting.
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: true,
        })
        stream.getAudioTracks().forEach(t => t.stop())
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
        })
      }
      streamRef.current = stream
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play() }

      setPhase('warmup')
      const healthRes = await fetch(`${AI_PROXY}?action=reset`, { method: 'GET' })
      const health = await healthRes.json()
      if (!health.ready) {
        setPhase('error'); setErrMsg('AI server failed to start. Make sure Python + ultralytics are installed.'); stop(); return
      }
      setPhase('running')

      try {
        const warmup = new Audio(ALERT_TRACKS[0])
        warmup.volume = 0
        warmup.play().then(() => { warmup.pause(); warmup.src = '' }).catch(() => {})
      } catch {}

      const runPoll = async () => {
        if (!timerRef.current) return
        const video = videoRef.current; const canvas = canvasRef.current
        if (video && canvas && video.readyState >= 2) {
          canvas.width = video.videoWidth || 320; canvas.height = video.videoHeight || 240
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            try {
              const res = await fetch(AI_PROXY, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image: canvas.toDataURL('image/jpeg', 0.75) }),
              })
              if (res.ok) {
                const d = await res.json()
                if (d.success) {
                  setData(d); fpsRef.current++
                  setFrameCount(p => p + 1)
                  const srvBatch = d.batch_count ?? 0
                  if (srvBatch > prevBatchRef.current) {
                    prevBatchRef.current = srvBatch
                    setBatchCount(srvBatch)
                    // Use resolved_cls: server already handles YOLO-LSTM conflicts
                    // (e.g. LSTM=SleepyDriving but YOLO danger streak >= 5 → resolved=DangerousDriving)
                    const alertCls = d.resolved_cls ?? d.lstm?.cls ?? ''
                    if (alertCls && SLEEPY_CLS.has(alertCls) && voicePhaseRef.current === 'idle') {
                      if (drowsyNoResponseRef.current) {
                        // Driver was warned, didn't respond, and is STILL drowsy → emergency
                        drowsyNoResponseRef.current = false
                        navRef.current('no-response')
                        fetch('/api/emergency/trigger', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            forceCall: true, forceAlert: true,
                            lat: latRef.current ?? undefined, lng: lngRef.current ?? undefined,
                          }),
                        }).catch(() => {})
                      } else {
                        setShouldAskMusic(true)
                      }
                    } else if (alertCls && !SLEEPY_CLS.has(alertCls)) {
                      // Driver not sleepy (safe or dangerous) — clear the no-response flag
                      drowsyNoResponseRef.current = false
                    }
                    if (alertCls && DANGEROUS_CLS.has(alertCls) && !focusAlertActiveRef.current) {
                      triggerFocusAlert()
                    }
                  }
                  prevBufRef.current = d.buffer_size ?? 0
                  if (d.risk === 'HIGH') setAlertCount(p => p + 1); else setAlertCount(0)
                  setErrMsg('')
                }
              }
            } catch { /* transient */ }
          }
        }
        if (timerRef.current) timerRef.current = setTimeout(runPoll, 200) as any
      }
      timerRef.current = setTimeout(runPoll, 200) as any
    } catch (e: any) {
      setPhase('error')
      setErrMsg(e?.name === 'NotAllowedError'
        ? 'Camera permission denied — please allow camera access in your browser.'
        : `Camera error: ${e?.message || 'unknown'}`)
    }
  }

  const rs = data ? (RISK_COLORS[data.risk] ?? RISK_COLORS.SAFE) : RISK_COLORS.SAFE
  const yoloSafe = !data?.yolo || data.yolo.risk === 'SAFE'
  const isHighRisk = data?.risk === 'HIGH' && !yoloSafe && alertCount >= 3

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col overflow-hidden"
      style={{ background: 'radial-gradient(130% 90% at 50% 0%, #2A9BBB 0%, #1C6D81 40%, #0D3D4A 100%)' }}>

      <canvas ref={canvasRef} className="hidden" />

      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <button onClick={() => { stop(); nav('dashboard') }}
          className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors">
          <ArrowLeft size={18} /><span className="text-sm font-medium">Back</span>
        </button>
        <div className="text-center">
          <p className="text-sm font-bold text-white">Driver Monitor</p>
          <p className="text-[10px] text-white/40 tracking-widest uppercase">YOLO + LSTM · 6 classes</p>
        </div>
        {phase === 'running'
          ? <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-emerald-300 text-[10px] font-semibold">{fps}fps</span>
            </div>
          : <div className="w-14" />}
      </div>

      {/* Alex voice banners */}
      {voicePhase === 'asking' && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          className="mx-4 mb-2 rounded-2xl px-4 py-3 flex items-center gap-3"
          style={{ background:'rgba(139,92,246,0.18)', border:'1px solid rgba(139,92,246,0.40)' }}>
          <Bot size={18} className="text-violet-300 shrink-0 animate-pulse" />
          <div className="flex-1">
            <p className="text-violet-200 text-xs font-bold">Alex (AI) is speaking…</p>
            <p className="text-violet-300/60 text-[11px]">Drowsiness detected · Say YES to play music</p>
          </div>
          <Volume2 size={15} className="text-violet-300 animate-pulse" />
        </motion.div>
      )}

      {voicePhase === 'listening' && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          className="mx-4 mb-2 rounded-2xl px-4 py-3"
          style={{ background:'rgba(6,182,212,0.15)', border:'1px solid rgba(6,182,212,0.40)' }}>
          <div className="flex items-center gap-3 mb-2.5">
            <Mic size={18} className="text-cyan-300 animate-pulse shrink-0" />
            <div className="flex-1">
              <p className="text-cyan-200 text-xs font-bold">Listening… say "yes" to play</p>
              <p className="text-cyan-300/50 text-[10px]">{voiceHint || 'Or tap the button below'}</p>
            </div>
            <div className="flex gap-0.5 items-end">
              {[6,10,14,10,6].map((h,i)=>(
                <div key={i} className="w-1 rounded-full bg-cyan-400"
                  style={{ height:`${h}px`, animation:`pulse ${0.4+i*0.1}s ease-in-out infinite alternate` }} />
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={tapToPlay}
              className="flex-1 py-2.5 rounded-xl font-bold text-white text-sm active:scale-95 transition-transform"
              style={{ background:'linear-gradient(135deg,#7C3AED,#6D28D9)', boxShadow:'0 4px 12px -2px rgba(124,58,237,0.5)' }}>
              YES — Play Music
            </button>
            <button onClick={() => stopVoice()}
              className="px-4 py-2.5 rounded-xl text-cyan-300/70 text-sm border border-cyan-400/20 active:scale-95 transition-transform">
              No
            </button>
          </div>
        </motion.div>
      )}

      {voicePhase === 'playing' && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          className="mx-4 mb-2 rounded-2xl px-4 py-3 flex items-center gap-3"
          style={{ background:'rgba(139,92,246,0.15)', border:'1px solid rgba(139,92,246,0.30)' }}>
          <Music size={15} className="text-violet-300 shrink-0" style={{ animation: musicPaused?'none':'spin 3s linear infinite' }} />
          <div className="flex-1 min-w-0">
            <p className="text-violet-200 text-[11px] font-bold capitalize truncate">{nowPlaying}</p>
            <p className="text-violet-300/50 text-[10px]">Playing to keep you alert</p>
          </div>
          <button onClick={toggleMusic}
            className="w-7 h-7 rounded-full flex items-center justify-center active:scale-95"
            style={{ background:'rgba(139,92,246,0.40)' }}>
            {musicPaused ? <Play size={12} className="text-white ml-0.5" /> : <Pause size={12} className="text-white" />}
          </button>
          <button onClick={stopMusic} className="text-violet-400/50 hover:text-violet-300 text-xs ml-1">✕</button>
        </motion.div>
      )}

      {/* Gemini focus-on-road alert banner */}
      {focusAlertActive && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          className="mx-4 mb-2 rounded-2xl px-4 py-3 flex items-center gap-3"
          style={{ background:'rgba(239,68,68,0.18)', border:'1px solid rgba(239,68,68,0.50)' }}>
          <span className="text-2xl shrink-0 animate-pulse">🚨</span>
          <div className="flex-1">
            <p className="text-red-200 text-xs font-bold">Gemini Alert · Speaking 3×</p>
            <p className="text-red-300/80 text-[11px] font-medium">{focusAlertText || 'Focus on the road!'}</p>
          </div>
          <Volume2 size={15} className="text-red-300 animate-pulse shrink-0" />
        </motion.div>
      )}

      {/* Camera */}
      <div className="mx-4 rounded-3xl overflow-hidden relative flex-shrink-0"
        style={{
          aspectRatio: '4/3',
          border: `2px solid ${phase === 'running' ? rs.border : 'rgba(255,255,255,0.10)'}`,
          boxShadow: phase === 'running' ? `0 0 28px -4px ${rs.glow}55` : 'none',
          transition: 'border-color 0.4s, box-shadow 0.4s',
        }}>
        <video ref={videoRef} autoPlay playsInline muted
          className="w-full h-full object-cover"
          style={{ transform: 'scaleX(-1)', display: phase === 'running' || phase === 'warmup' ? 'block' : 'none' }} />

        {phase !== 'running' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[rgba(13,61,74,0.9)]">
            {phase === 'starting' && <><Loader2 size={40} className="text-white/50 animate-spin mb-3" /><span className="text-white/50 text-sm">Opening camera…</span></>}
            {phase === 'warmup'   && <><Loader2 size={40} className="text-emerald-400 animate-spin mb-3" /><span className="text-white/70 text-sm font-semibold">Loading AI models…</span><span className="text-white/35 text-xs mt-1">First launch ~15 s</span></>}
            {phase === 'error'    && <><Camera size={44} className="text-red-400/60 mb-3" /><span className="text-red-300 text-sm text-center px-6">{errMsg}</span></>}
            {phase === 'idle'     && <><Video size={48} className="text-white/20 mb-3" strokeWidth={1.2} /><span className="text-white/30 text-sm">Camera off</span></>}
          </div>
        )}

        {phase === 'running' && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-3 left-3 w-6 h-6 border-t-2 border-l-2 border-white/30 rounded-tl-lg" />
            <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 border-white/30 rounded-tr-lg" />
            <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 border-white/30 rounded-bl-lg" />
            <div className="absolute bottom-3 right-3 w-6 h-6 border-b-2 border-r-2 border-white/30 rounded-br-lg" />
          </div>
        )}
        {isHighRisk && <div className="absolute inset-0 pointer-events-none" style={{ background: 'rgba(239,68,68,0.10)', animation: 'pulse 0.8s ease-in-out infinite' }} />}
      </div>

      {/* Result cards */}
      <div className="mx-4 mt-3 flex flex-col gap-2 flex-1 overflow-y-auto">

        {/* YOLO — per frame */}
        {(() => {
          const y = data?.yolo
          const noDetect = !y || y.conf === 0
          const ys = y ? (RISK_COLORS[y.risk] ?? RISK_COLORS.SAFE) : RISK_COLORS.SAFE
          return (
            <div className="rounded-2xl p-3 transition-all duration-300"
              style={{ background: noDetect ? 'rgba(255,255,255,0.04)' : ys.bg, border: `1px solid ${noDetect ? 'rgba(255,255,255,0.10)' : ys.border}` }}>
              <div className="flex items-center gap-3">
                <span className="text-3xl">{noDetect ? '🔍' : y!.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] text-white/40 font-semibold tracking-widest uppercase">YOLO · Per Frame</span>
                    {!noDetect && <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold" style={{ background: ys.border, color: ys.text }}>{y!.risk}</span>}
                  </div>
                  {noDetect
                    ? <p className="text-white/35 text-xs">No driver detected — move closer</p>
                    : <div className="flex items-center gap-2">
                        <span className="text-white text-sm font-bold">{y!.cls}</span>
                        <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${y!.conf}%`, background: ys.glow }} />
                        </div>
                        <span className="text-white/40 text-xs">{y!.conf.toFixed(0)}%</span>
                      </div>}
                </div>
              </div>
            </div>
          )
        })()}

        {/* LSTM — 30-frame batch analysis */}
        {(() => {
          const l = data?.lstm
          const ls = l ? (RISK_COLORS[l.risk] ?? RISK_COLORS.SAFE) : RISK_COLORS.SAFE
          const bufSize = data?.buffer_size ?? 0
          const lstmWin = data?.lstm_window ?? 30
          const pct = Math.min(100, Math.round((bufSize / lstmWin) * 100))
          const totalBatches = batchCount
          return (
            <div className="rounded-2xl p-3 transition-all duration-500"
              style={{ background: l ? ls.bg : 'rgba(255,255,255,0.04)', border: `1px solid ${l ? ls.border : 'rgba(255,255,255,0.08)'}` }}>
              {l ? (
                <div className="flex items-center gap-3 mb-2.5">
                  <span className="text-3xl">{l.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] text-white/40 font-semibold tracking-widest uppercase">LSTM · Batch {totalBatches}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold" style={{ background: ls.border, color: ls.text }}>{l.risk}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-white text-sm font-bold">{l.cls}</span>
                      <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${l.conf * 100}%`, background: ls.glow }} />
                      </div>
                      <span className="text-white/40 text-xs">{(l.conf * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 mb-2.5">
                  {phase === 'running' ? <Loader2 size={13} className="text-white/30 animate-spin" /> : <Eye size={13} className="text-white/25" />}
                  <span className="text-[10px] text-white/40 font-semibold tracking-widest uppercase">LSTM · {lstmWin}-Frame Batch</span>
                </div>
              )}
              <div className="border-t border-white/[0.06] pt-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, background: pct < 100 ? 'linear-gradient(90deg,#06B6D4,#2EC4B6)' : (l ? ls.glow : '#10B981') }} />
                  </div>
                  <span className="text-white/30 text-[10px] font-mono shrink-0">{bufSize}/{lstmWin}</span>
                  {pct < 100
                    ? <span className="text-cyan-400/60 text-[10px]">collecting…</span>
                    : <span className="text-emerald-400/70 text-[10px] flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse inline-block" />
                        analysing…
                      </span>}
                </div>
              </div>
            </div>
          )
        })()}

        {/* Conflict: YOLO sees danger, LSTM still shows safe */}
        {data?.lstm && data.yolo && data.yolo.risk !== 'SAFE' && data.lstm.risk === 'SAFE' && (
          <div className="rounded-2xl p-3 flex items-center gap-2"
            style={{ background: 'rgba(251,146,60,0.12)', border: '1px solid rgba(251,146,60,0.30)' }}>
            <AlertTriangle size={15} className="text-amber-400 shrink-0" />
            <p className="text-amber-300 text-xs font-medium">
              YOLO detects <span className="font-bold">{data.yolo.cls}</span> now — LSTM pattern will update within ~30 frames.
            </p>
          </div>
        )}

        {/* Conflict: YOLO safe, LSTM high */}
        {data?.risk === 'WARNING' && data?.mood?.startsWith('Conflicting') && (
          <div className="rounded-2xl p-3 flex items-center gap-2"
            style={{ background: 'rgba(251,146,60,0.12)', border: '1px solid rgba(251,146,60,0.30)' }}>
            <AlertTriangle size={15} className="text-amber-400 shrink-0" />
            <p className="text-amber-300 text-xs font-medium">LSTM pattern risk — YOLO shows safe. Stay alert.</p>
          </div>
        )}

        {/* High risk alert */}
        {isHighRisk && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl p-3 flex items-center gap-2"
            style={{ background: 'rgba(239,68,68,0.18)', border: '1px solid rgba(239,68,68,0.35)' }}>
            <AlertTriangle size={16} className="text-red-400 shrink-0" />
            <p className="text-red-300 text-xs font-semibold flex-1">Dangerous driving detected! Pull over safely.</p>
            <button onClick={() => setAlertCount(0)} className="text-red-400/50 hover:text-red-300 text-xs">Dismiss</button>
          </motion.div>
        )}

        {phase === 'idle' && !data && (
          <div className="rounded-2xl p-4 flex items-center gap-3"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <Eye size={22} className="text-white/20" />
            <div>
              <p className="text-white/45 text-sm font-medium">Ready to monitor</p>
              <p className="text-white/25 text-xs">Press Start to activate YOLO + LSTM detection</p>
            </div>
          </div>
        )}
      </div>

      {/* Control button */}
      <div className="px-4 pb-8 pt-3 flex-shrink-0">
        {phase === 'running' ? (
          <button onClick={stop}
            className="w-full py-4 rounded-2xl font-bold text-white text-base active:scale-[0.97] transition-transform"
            style={{ background: 'linear-gradient(135deg,#EF4444,#DC2626)', boxShadow: '0 8px 24px -6px rgba(239,68,68,0.45)' }}>
            Stop Monitoring
          </button>
        ) : (
          <button onClick={start} disabled={phase === 'starting' || phase === 'warmup'}
            className="w-full py-4 rounded-2xl font-bold text-white text-base active:scale-[0.97] transition-transform disabled:opacity-60 flex items-center justify-center gap-2"
            style={{ background: 'linear-gradient(135deg,#10B981,#059669)', boxShadow: '0 8px 24px -6px rgba(16,185,129,0.45)' }}>
            {(phase === 'starting' || phase === 'warmup') && <Loader2 size={18} className="animate-spin" />}
            {phase === 'starting' ? 'Opening Camera…' : phase === 'warmup' ? 'Loading AI Models…' : 'Start Monitoring'}
          </button>
        )}
        <p className="text-white/20 text-[11px] text-center mt-2">YOLO detects every frame · LSTM analyses every 30 frames</p>
      </div>
    </motion.div>
  )
}

/* ============================================================
   SETTINGS — wired to real profile + logout
============================================================ */
function SettingsScreen({ nav, userProfile, onLogout }: { nav: Nav; userProfile: any; onLogout: () => void }) {
  const groups: { title: string; items: { icon: any; label: string; target: Screen; tint: string; desc: string }[] }[] = [
    {
      title: 'Account',
      items: [
        { icon: Phone, label: 'Emergency Contact', target: 'contact-list' as Screen, tint: '#EF4444', desc: 'Who we alert on SOS' },
      ],
    },
    {
      title: 'Safety & Activity',
      items: [
        { icon: Bell, label: 'Notification', target: 'notifications' as Screen, tint: '#A855F7', desc: 'Alerts & reminders' },
      ],
    },
    {
      title: 'Preferences & Support',
      items: [
        { icon: Globe, label: 'Language', target: 'language' as Screen, tint: '#06B6D4', desc: 'App language' },
        { icon: HelpCircle, label: 'Help & Support', target: 'help' as Screen, tint: '#22C55E', desc: 'FAQs & contact' },
        { icon: Info, label: 'About App', target: 'about' as Screen, tint: '#64748B', desc: 'Version & legal' },
      ],
    },
  ]

  let idx = 0
  const displayName = userProfile?.name || 'User'
  const initials = displayName.split(' ').map((s: string) => s[0]).join('').slice(0, 2).toUpperCase() || 'U'

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-5 pt-4 pb-24 overflow-y-auto">
        {/* Profile hero card — whole card taps through to profile */}
        <button
          onClick={() => nav('profile')}
          className="relative overflow-hidden rounded-3xl mb-6 p-5 w-full text-left active:scale-[0.99] transition-transform"
          style={{ background: 'linear-gradient(135deg, #0A3D4C 0%, #0F6E82 55%, #1A8FA6 100%)', boxShadow: '0 18px 40px -18px rgba(10,61,76,0.7)', animation: 'slideUp 0.4s ease-out both' }}>
          {/* decorative glow */}
          <div className="pointer-events-none absolute -top-10 -right-8 w-40 h-40 rounded-full blur-2xl opacity-40" style={{ background: 'radial-gradient(circle, #5DD9CE 0%, transparent 70%)' }} />
          <div className="relative flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-[72px] h-[72px] rounded-full bg-white/10 flex items-center justify-center overflow-hidden ring-2 ring-white/30 shadow-lg">
                <span className="text-white text-2xl font-bold" style={{ fontFamily: 'Poppins, sans-serif' }}>
                  {initials}
                </span>
                {userProfile?.profileImage && (
                  <img src={userProfile.profileImage} alt="" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                )}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-400 ring-[3px] ring-[#0F6E82] flex items-center justify-center">
                <Shield size={10} className="text-white" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-white text-xl font-bold leading-tight truncate" style={{ fontFamily: 'Poppins, sans-serif' }}>{displayName}</h3>
              <p className="text-white/70 text-xs truncate mt-1">{userProfile?.email && userProfile.email !== 'guest@safora.app' ? userProfile.email : ''}</p>
            </div>
            <div className="flex items-center gap-1 text-white/55 shrink-0">
              <Edit3 size={13} />
              <ChevronRight size={18} />
            </div>
          </div>
        </button>

        {/* Grouped menu */}
        {groups.map((group) => (
          <div key={group.title} className="mb-5">
            <p className="text-safora-600 text-[11px] font-semibold tracking-[0.16em] uppercase mb-2.5 px-1">{group.title}</p>
            <div className="bg-white rounded-2xl border border-safora-100 shadow-sm overflow-hidden divide-y divide-safora-50">
              {group.items.map((item) => {
                const delay = idx * 0.05; idx += 1
                return (
                  <motion.button key={item.label} initial={{ x: 24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay }}
                    onClick={() => nav(item.target)}
                    className="w-full flex items-center gap-3.5 p-3.5 hover:bg-safora-50/60 active:bg-safora-50 transition-colors">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: `radial-gradient(circle at 30% 25%, ${item.tint}24 0%, ${item.tint}0D 100%)`, boxShadow: `0 0 0 1px ${item.tint}22 inset` }}>
                      <item.icon size={18} style={{ color: item.tint }} />
                    </div>
                    <div className="flex-1 text-left min-w-0">
                      <span className="block text-sm font-semibold text-safora-800">{item.label}</span>
                      <span className="block text-[11px] text-safora-400 truncate">{item.desc}</span>
                    </div>
                    <ChevronRight size={18} className="text-safora-300 shrink-0" />
                  </motion.button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <BottomNav active="settings" onNavigate={(s) => nav(s as Screen)} />
    </motion.div>
  )
}

/* ============================================================
   PROFILE EDIT — wired to real profile API
============================================================ */
function ProfileScreen({ nav, userProfile, onSave, onUploadImage, loading }: { nav: Nav; userProfile: any; onSave: (data: any) => Promise<any>; onUploadImage: (base64: string) => Promise<any>; loading: boolean }) {
  const guestEmail = userProfile?.email === 'guest@safora.app'
  const [name, setName] = useState(userProfile?.name || '')
  const [email] = useState(guestEmail ? '' : userProfile?.email || '')
  const [phone, setPhone] = useState(userProfile?.phone || '')
  const [vehicleType, setVehicleType] = useState(userProfile?.vehicleType || '')

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || '')
      setPhone(userProfile.phone || '')
      setVehicleType(userProfile.vehicleType || '')
    }
  }, [userProfile])

  const [uploading, setUploading] = useState(false)

  const compressImage = (file: File, maxSize = 800): Promise<string> => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')!
      const img = new Image()
      img.onload = () => {
        let w = img.width, h = img.height
        if (w > h) { if (w > maxSize) { h = h * maxSize / w; w = maxSize } }
        else { if (h > maxSize) { w = w * maxSize / h; h = maxSize } }
        canvas.width = w
        canvas.height = h
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.7))
      }
      img.src = URL.createObjectURL(file)
    })
  }

  const handleImagePick = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      setUploading(true)
      try {
        const compressed = await compressImage(file)
        await onUploadImage(compressed)
      } catch (err) {
        console.error('Upload failed:', err)
      }
      setUploading(false)
    }
    input.click()
  }

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('settings')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Settings
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-6" style={{ fontFamily: 'Poppins, sans-serif' }}>Edit Profile</h2>
        <div className="flex flex-col items-center mb-6">
          <div className="relative">
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-safora-200 to-safora-300 flex items-center justify-center border-4 border-white shadow-lg overflow-hidden">
              {userProfile?.profileImage ? (
                <img src={userProfile.profileImage} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <LogoIcon size={64} variant="dark" />
              )}
            </div>
            <button onClick={handleImagePick} disabled={uploading} className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-safora-600 flex items-center justify-center shadow-md hover:bg-safora-700 transition-colors">
              {uploading ? <Loader2 size={14} className="text-white animate-spin" /> : <Camera size={14} className="text-white" />}
            </button>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-safora-500 mb-1.5 block">Full Name</label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
              <input type="text" value={name} onChange={e => setName(e.target.value)} className="safora-input" />
            </div>
          </div>
          {!guestEmail && (
            <div>
              <label className="text-xs font-medium text-safora-500 mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
                <input type="email" value={email} readOnly className="safora-input opacity-60" />
              </div>
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-safora-500 mb-1.5 block">Phone</label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
              <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="safora-input" />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-safora-500 mb-1.5 block">Vehicle Type</label>
            <div className="relative">
              <Route className="absolute left-3.5 top-1/2 -translate-y-1/2 text-safora-400" size={18} />
              <input type="text" value={vehicleType} onChange={e => setVehicleType(e.target.value)} className="safora-input" />
            </div>
          </div>
        </div>
        <button className="btn-primary mt-6 flex items-center justify-center gap-2" onClick={() => onSave({ name, phone, vehicleType })} disabled={loading}>
          {loading ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Save Changes
        </button>
      </div>
      <BottomNav active="settings" onNavigate={(s) => nav(s as Screen)} />
    </motion.div>
  )
}

/* ============================================================
   NOTIFICATIONS — wired to real settings API
============================================================ */
function NotificationsScreen({ nav, settings, onToggle, onSetSpeedLimit }: { nav: Nav; settings: any; onToggle: (key: string) => void; onSetSpeedLimit: (v: number) => void }) {
  const notifs = settings?.notifications || { drowsiness: true, speed: true, emergency: true, tips: false, updates: true, sound: true }
  const [speedLimit, setSpeedLimitState] = useState<number>(settings?.speedLimit ?? 80)
  useEffect(() => { if (settings?.speedLimit) setSpeedLimitState(settings.speedLimit) }, [settings?.speedLimit])
  const changeSpeed = (delta: number) => {
    const next = Math.min(200, Math.max(20, speedLimit + delta))
    setSpeedLimitState(next)
    onSetSpeedLimit(next)
  }

  const items = [
    { key: 'drowsiness', label: 'Drowsiness Alerts', desc: 'Get notified when fatigue is detected', icon: Eye },
    { key: 'speed', label: 'Speed Warnings', desc: 'Alert when exceeding speed limits', icon: TrendingUp },
    { key: 'emergency', label: 'Emergency Alerts', desc: 'SOS and emergency notifications', icon: AlertTriangle },
    { key: 'tips', label: 'Driving Tips', desc: 'Daily safe driving reminders', icon: Star },
    { key: 'updates', label: 'App Updates', desc: 'New features and improvements', icon: Bell },
    { key: 'sound', label: 'Alert Sound', desc: 'Play sound with notifications', icon: Volume2 },
  ]

  return (
    <motion.div {...pageAnim} className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('settings')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> Settings
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-5" style={{ fontFamily: 'Poppins, sans-serif' }}>Notifications</h2>

        {/* Speed limit control */}
        <div className="flex items-center gap-3 p-4 bg-white rounded-xl border border-safora-100 shadow-sm mb-3">
          <div className="w-10 h-10 rounded-xl bg-safora-50 flex items-center justify-center flex-shrink-0">
            <Zap size={18} className="text-safora-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-safora-800">Speed Limit</p>
            <p className="text-xs text-safora-400 truncate">Alert threshold while driving</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={() => changeSpeed(-5)} className="w-8 h-8 rounded-lg bg-safora-50 border border-safora-200 text-safora-700 font-bold active:scale-90 transition" aria-label="Decrease">−</button>
            <span className="w-14 text-center text-sm font-semibold text-safora-800 tabular-nums">{speedLimit} <span className="text-[10px] text-safora-400">km/h</span></span>
            <button onClick={() => changeSpeed(5)} className="w-8 h-8 rounded-lg bg-safora-50 border border-safora-200 text-safora-700 font-bold active:scale-90 transition" aria-label="Increase">+</button>
          </div>
        </div>

        <div className="space-y-3">
          {items.map((item, i) => (
            <motion.div key={item.key} initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}
              className="flex items-center gap-3 p-4 bg-white rounded-xl border border-safora-100 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-safora-50 flex items-center justify-center flex-shrink-0">
                <item.icon size={18} className="text-safora-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-safora-800">{item.label}</p>
                <p className="text-xs text-safora-400 truncate">{item.desc}</p>
              </div>
              <button className={`toggle-track flex-shrink-0 ${notifs[item.key] ? 'active' : ''}`} onClick={() => onToggle(item.key)}>
                <div className="toggle-thumb" />
              </button>
            </motion.div>
          ))}
        </div>
      </div>
      <BottomNav active="settings" onNavigate={(s) => nav(s as Screen)} />
    </motion.div>
  )
}

/* ============================================================
   MUSIC PLAYER (real audio playback with HTML5 Audio API)
============================================================ */
function MusicPlayerScreen({ nav }: { nav: Nav }) {
  const {
    track, playing, currentTime, duration, progress, volume,
    currentIndex, totalTracks, allTracks,
    togglePlay, skipNext, skipPrev, seekTo, setVolume, playTrack,
  } = useAudioPlayer()
  const [showPlaylist, setShowPlaylist] = useState(true)
  const [alexPlayed, setAlexPlayed] = useState(false)
  const progressBarRef = useRef<HTMLDivElement>(null)

  // Auto-play when navigated here by Alex after drowsy detection
  useEffect(() => {
    if (!autoPlayOnMount) return
    autoPlayOnMount = false
    setAlexPlayed(true)
    // Pick a random upbeat/energetic track (skip dark ambient)
    const upbeatIdxs = allTracks.reduce<number[]>((acc, t, i) => {
      const a = t.artist.toLowerCase()
      if (!a.includes('ambient') && !a.includes('dark') && !a.includes('calm')) acc.push(i)
      return acc
    }, [])
    const idx = upbeatIdxs.length
      ? upbeatIdxs[Math.floor(Math.random() * upbeatIdxs.length)]
      : 0
    playTrack(idx)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    const percent = ((e.clientX - rect.left) / rect.width) * 100
    seekTo(Math.max(0, Math.min(100, percent)))
  }

  return (
    <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="flex-1 flex flex-col"
      style={{ background: 'linear-gradient(180deg, #0A3D4C 0%, #0F5567 50%, #1A8FA6 100%)' }}>
      <div className="flex-1 flex flex-col items-center px-8 pt-6">
        <button onClick={() => nav('dashboard')} className="self-start flex items-center gap-1 text-white/50 text-sm mb-4 hover:text-white/80 transition-colors">
          <ArrowLeft size={16} /> Dashboard
        </button>

        {alexPlayed && (
          <motion.div initial={{ opacity:0, y:-6 }} animate={{ opacity:1, y:0 }}
            className="w-full mb-4 rounded-2xl px-4 py-2.5 flex items-center gap-2"
            style={{ background:'rgba(139,92,246,0.20)', border:'1px solid rgba(139,92,246,0.40)' }}>
            <Bot size={15} className="text-violet-300 shrink-0" />
            <p className="text-violet-200 text-xs font-medium">Alex started this to keep you alert 💜</p>
            <button onClick={() => setAlexPlayed(false)} className="ml-auto text-violet-400/50 text-xs">✕</button>
          </motion.div>
        )}

        <div className="px-4 py-1.5 rounded-full bg-accent/20 border border-accent/30 mb-6">
          <p className="text-accent text-xs font-medium">Track {currentIndex + 1} of {totalTracks}</p>
        </div>
        <motion.div animate={{ rotate: playing ? 360 : 0 }} transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
          className="w-48 h-48 rounded-full bg-gradient-to-br from-safora-300 to-safora-600 flex items-center justify-center mb-8 shadow-2xl border-4 border-white/10">
          <div className="w-16 h-16 rounded-full bg-safora-900 flex items-center justify-center border-4 border-white/20">
            <Music size={24} className="text-white/60" />
          </div>
        </motion.div>
        <h3 className="text-white text-lg font-bold mb-1">{track.title}</h3>
        <p className="text-white/50 text-sm mb-2">{track.artist}</p>
        <div className="mb-4" />
        {/* Progress bar — clickable to seek */}
        <div className="w-full mb-2">
          <div ref={progressBarRef} onClick={handleProgressClick}
            className="h-1.5 rounded-full bg-white/15 overflow-hidden cursor-pointer">
            <motion.div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-white/40 text-[10px]">{formatTime(currentTime)}</span>
            <span className="text-white/40 text-[10px]">{formatTime(duration)}</span>
          </div>
        </div>
        {/* Controls */}
        <div className="flex flex-col items-center gap-2 mt-4">
          <div className="flex items-center gap-8">
            <button onClick={skipPrev} className="text-white/50 hover:text-white transition-colors"><SkipBack size={28} /></button>
            <motion.button onClick={togglePlay}
              animate={{ scale: 1 }}
              transition={{ duration: 0.7 }}
              className="w-16 h-16 rounded-full bg-accent flex items-center justify-center shadow-lg shadow-accent/30 active:scale-95 transition-transform">
              {playing ? <Pause size={28} className="text-white" /> : <Play size={28} className="text-white ml-1" />}
            </motion.button>
            <button onClick={skipNext} className="text-white/50 hover:text-white transition-colors"><SkipForward size={28} /></button>
          </div>
        </div>
        {/* Volume */}
        <div className="flex items-center gap-3 mt-6 w-full max-w-[200px]">
          <Volume2 size={16} className="text-white/40" />
          <input type="range" min={0} max={1} step={0.01} value={volume}
            onChange={e => setVolume(parseFloat(e.target.value))}
            className="flex-1 h-1 accent-accent bg-white/15 rounded-full appearance-none cursor-pointer
              [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3
              [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent" />
        </div>
        {/* Playlist toggle */}
        <button onClick={() => setShowPlaylist(!showPlaylist)}
          className="mt-5 text-white/40 text-xs hover:text-white/70 transition-colors flex items-center gap-1">
          <ChevronDown size={14} className={showPlaylist ? 'rotate-180 transition-transform' : 'transition-transform'} />
          {showPlaylist ? 'Hide' : 'Show'} Playlist ({totalTracks} tracks)
        </button>

        {showPlaylist && (
          <div className="w-full mt-3 space-y-1.5 pb-6">
            {allTracks.map((t, i) => (
              <div key={t.id} className={`w-full flex items-center gap-3 p-3 rounded-xl transition-colors ${
                i === currentIndex ? 'bg-accent/20 border border-accent/30' : 'bg-white/5 border border-white/5 hover:bg-white/10'
              }`}>
                <button onClick={() => playTrack(i)} className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${i === currentIndex ? 'bg-accent' : 'bg-white/10'}`}>
                  {i === currentIndex && playing ? <Pause size={13} className="text-white" /> : <Play size={13} className="text-white ml-0.5" />}
                </button>
                <button onClick={() => playTrack(i)} className="flex-1 text-left min-w-0">
                  <p className={`text-xs font-medium truncate ${i === currentIndex ? 'text-accent' : 'text-white/70'}`}>{t.title}</p>
                  <p className="text-[10px] text-white/40 truncate">{t.artist}</p>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}

/* ============================================================
   LEGAL SCREENS (Privacy Policy / Terms of Service)
============================================================ */
function LegalScreen({ nav, type }: { nav: Nav; type: 'privacy' | 'terms' }) {
  const isPrivacy = type === 'privacy'
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service'
  const sections = isPrivacy ? [
    { heading: 'Data Collection', body: 'SAFORA collects camera data for drowsiness detection (processed locally on your device), GPS location for trip tracking and speed monitoring, and account information you provide during registration.' },
    { heading: 'Data Usage', body: 'Your data is used solely to provide safety features: drowsiness alerts, speed monitoring, trip tracking, and emergency notifications. Camera frames are processed in real-time and never stored permanently.' },
    { heading: 'Data Storage', body: 'Account data, trip history, and emergency contacts are stored securely in our database. Profile images are stored via Cloudinary. Location data is only stored during active trips.' },
    { heading: 'Data Sharing', body: 'We do not sell your data. Location data is shared with your emergency contacts only when you explicitly enable location sharing or trigger an SOS alert.' },
    { heading: 'Your Rights', body: 'You can view, edit, or delete your account data at any time from the Profile and Settings screens. Deleting your account removes all associated data permanently.' },
    { heading: 'Contact', body: 'For privacy-related concerns, please contact us through the Help & Support section of the app.' },
  ] : [
    { heading: 'Acceptance', body: 'By using SAFORA, you agree to these terms. SAFORA is a safety-assistance tool and should not be relied upon as the sole means of ensuring driving safety.' },
    { heading: 'Service Description', body: 'SAFORA provides AI-powered driver monitoring, trip tracking, speed alerts, and emergency contact notification features. Features may vary based on device capabilities and internet connectivity.' },
    { heading: 'User Responsibility', body: 'You are responsible for maintaining safe driving practices at all times. SAFORA is an aid, not a replacement for attentive driving. Always follow local traffic laws and regulations.' },
    { heading: 'Limitations', body: 'AI-based detection (drowsiness, distraction) is not 100% accurate. Speed readings depend on GPS accuracy. Emergency features require internet connectivity and properly configured contacts.' },
    { heading: 'Account', body: 'You are responsible for maintaining the security of your account credentials. You must provide accurate information during registration.' },
    { heading: 'Modifications', body: 'We may update these terms as the app evolves. Continued use after changes constitutes acceptance of the new terms.' },
  ]

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
      className="flex-1 bg-safora-screen flex flex-col relative">
      <div className="flex-1 flex flex-col px-6 pt-6 pb-24 overflow-y-auto">
        <button onClick={() => nav('about')} className="flex items-center gap-1 text-safora-500 text-sm mb-6 hover:text-safora-700 transition-colors w-fit">
          <ArrowLeft size={16} /> About
        </button>
        <h2 className="text-xl font-bold text-safora-800 mb-2" style={{ fontFamily: 'Poppins, sans-serif' }}>{title}</h2>
        <p className="text-safora-400 text-xs mb-6">Last updated: March 2026</p>
        <div className="space-y-5">
          {sections.map((s, i) => (
            <div key={i}>
              <h3 className="text-sm font-semibold text-safora-700 mb-1.5">{i + 1}. {s.heading}</h3>
              <p className="text-xs text-safora-500 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  )
}
