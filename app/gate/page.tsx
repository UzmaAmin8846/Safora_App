'use client'

import { useState } from 'react'
import { Lock, Loader2, AlertCircle } from 'lucide-react'
import { Logo } from '@/components/Logo'

export default function GatePage() {
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!code) return
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await res.json()
      if (data.success) {
        window.location.href = '/'
      } else {
        setError(data.error || 'Incorrect access code')
      }
    } catch {
      setError('Network error. Please try again.')
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-safora-screen px-6">
      <div className="mb-8"><Logo size="lg" /></div>
      <div className="w-full max-w-sm bg-white rounded-2xl border border-safora-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-1">
          <Lock size={16} className="text-safora-600" />
          <h1 className="text-lg font-bold text-safora-800">Access Code Required</h1>
        </div>
        <p className="text-safora-400 text-xs mb-5">Enter the access code to continue to SAFORA.</p>
        <input
          type="password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="Access code"
          className="w-full px-4 py-3 rounded-xl border border-safora-200 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-safora-400"
          autoFocus
        />
        {error && (
          <div className="flex items-center gap-1.5 text-red-500 text-xs mb-3">
            <AlertCircle size={13} /> {error}
          </div>
        )}
        <button
          onClick={submit}
          disabled={loading || !code}
          className="w-full py-3 rounded-xl bg-safora-600 text-white text-sm font-semibold hover:bg-safora-700 active:scale-[0.99] transition disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : 'Continue'}
        </button>
      </div>
    </div>
  )
}
