'use client'

import { useState, useEffect, useRef, useCallback } from 'react'

export interface GeoState {
  speed: number           // km/h — smoothed
  rawSpeed: number        // km/h — unsmoothed, direct from GPS
  distance: number        // km total since tracking started
  topSpeed: number        // km/h
  avgSpeed: number        // km/h
  lat: number | null
  lng: number | null
  accuracy: number | null // metres — lower = better
  heading: number | null  // degrees 0-360
  active: boolean
  gpsStatus: 'off' | 'acquiring' | 'good' | 'poor'
  error: string | null
  speedSource: 'gps' | 'calculated' | 'simulated'
}

// Haversine distance between two GPS points (km)
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Exponential moving average — smooths noisy GPS speed spikes
function ema(prev: number, next: number, alpha = 0.35): number {
  return Math.round(alpha * next + (1 - alpha) * prev)
}

const INITIAL: GeoState = {
  speed: 0, rawSpeed: 0, distance: 0, topSpeed: 0, avgSpeed: 0,
  lat: null, lng: null, accuracy: null, heading: null,
  active: false, gpsStatus: 'off', error: null, speedSource: 'gps',
}

export function useGeolocation(enabled: boolean = false) {
  const [state, setState] = useState<GeoState>(INITIAL)
  const [simulate, setSimulate] = useState(false)

  const prevPos  = useRef<{ lat: number; lng: number; time: number } | null>(null)
  const totalDist = useRef(0)
  const speedBuf  = useRef<number[]>([])  // rolling window for avg
  const smoothSpd = useRef(0)             // EMA-smoothed speed
  const watchId   = useRef<number | null>(null)
  const simTick   = useRef(0)

  const reset = useCallback(() => {
    totalDist.current = 0
    speedBuf.current = []
    smoothSpd.current = 0
    prevPos.current = null
    simTick.current = 0
    setState(s => ({ ...s, distance: 0, topSpeed: 0, avgSpeed: 0, speed: 0, rawSpeed: 0 }))
  }, [])

  useEffect(() => {
    if (!enabled) {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current)
        watchId.current = null
      }
      setState(s => ({ ...s, active: false, gpsStatus: 'off' }))
      return
    }

    // ── Simulation mode ────────────────────────────────────────────────────
    if (simulate) {
      setState(s => ({ ...s, gpsStatus: 'good', active: true, speedSource: 'simulated' }))
      const id = setInterval(() => {
        simTick.current += 1
        const t = simTick.current
        const raw = Math.max(0, Math.round(60 + 30 * Math.sin(t / 12) + 10 * Math.sin(t / 3)))
        smoothSpd.current = ema(smoothSpd.current, raw)
        totalDist.current += raw / 3600
        speedBuf.current.push(raw)
        if (speedBuf.current.length > 60) speedBuf.current.shift()
        const avg = Math.round(speedBuf.current.reduce((a, b) => a + b, 0) / speedBuf.current.length)
        setState(prev => ({
          speed: smoothSpd.current,
          rawSpeed: raw,
          distance: Math.round(totalDist.current * 10) / 10,
          topSpeed: Math.max(prev.topSpeed, raw),
          avgSpeed: avg,
          lat: prev.lat ?? 24.8607,
          lng: prev.lng ?? 67.0011,
          accuracy: 4,
          heading: ((t * 3) % 360),
          active: true,
          gpsStatus: 'good',
          error: null,
          speedSource: 'simulated',
        }))
      }, 1000)
      return () => clearInterval(id)
    }

    // ── Real GPS ───────────────────────────────────────────────────────────
    if (!navigator?.geolocation) {
      setState(s => ({ ...s, error: 'GPS not supported in this browser', active: false, gpsStatus: 'off' }))
      return
    }

    // Show acquiring state immediately
    setState(s => ({ ...s, gpsStatus: 'acquiring', active: false, error: null }))

    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, speed: gpsSpd, accuracy, heading } = pos.coords
        const now = Date.now()

        // GPS quality: good < 20m, poor 20-80m, ignore > 80m
        const quality: GeoState['gpsStatus'] = accuracy == null
          ? 'poor'
          : accuracy < 20 ? 'good' : accuracy < 80 ? 'poor' : 'poor'

        // Ignore very inaccurate fixes (> 100m) for speed/distance
        const tooInaccurate = accuracy != null && accuracy > 100

        let rawSpeed = 0
        let speedSource: GeoState['speedSource'] = 'gps'

        // 1. Prefer native GPS speed (already Doppler-based, very accurate)
        if (!tooInaccurate && gpsSpd != null && gpsSpd >= 0) {
          rawSpeed = Math.round(gpsSpd * 3.6) // m/s → km/h
          speedSource = 'gps'
        }

        // 2. Fallback: calculate from position delta
        if (prevPos.current) {
          const dt = (now - prevPos.current.time) / 1000  // seconds
          const dist = haversine(prevPos.current.lat, prevPos.current.lng, lat, lng)

          // Filter GPS jitter: movement must exceed accuracy noise floor
          const minMove = Math.max(0.003, (accuracy ?? 15) / 1000) // km
          const maxJump = 0.3  // 300m per update = ~1080 km/h, clearly wrong
          const validMove = dist > minMove && dist < maxJump && dt > 0

          if (validMove) {
            totalDist.current += dist

            // Use haversine speed only when GPS native speed unavailable
            if (gpsSpd == null || gpsSpd < 0) {
              rawSpeed = Math.round((dist / dt) * 3600)
              speedSource = 'calculated'
            }
          } else if (!validMove && dist < minMove) {
            // Standing still — don't let noise accumulate
            rawSpeed = 0
          }
        }
        prevPos.current = { lat, lng, time: now }

        // Floor: below 2 km/h is stationary noise
        if (rawSpeed < 2) rawSpeed = 0

        // Smooth with EMA (α=0.4 — responsive but not jittery)
        smoothSpd.current = ema(smoothSpd.current, rawSpeed, 0.4)

        // Rolling 60-sample average
        if (rawSpeed > 0 || speedBuf.current.length > 0) {
          speedBuf.current.push(rawSpeed)
          if (speedBuf.current.length > 60) speedBuf.current.shift()
        }
        const avgSpd = speedBuf.current.length
          ? Math.round(speedBuf.current.reduce((a, b) => a + b, 0) / speedBuf.current.length)
          : 0

        setState(prev => ({
          speed: smoothSpd.current,
          rawSpeed,
          distance: Math.round(totalDist.current * 10) / 10,
          topSpeed: Math.max(prev.topSpeed, rawSpeed),
          avgSpeed: avgSpd,
          lat, lng,
          accuracy: accuracy ?? null,
          heading: heading ?? null,
          active: true,
          gpsStatus: tooInaccurate ? 'poor' : quality,
          error: null,
          speedSource,
        }))
      },
      (err) => {
        const msg =
          err.code === 1 ? 'Location permission denied. Enable GPS in browser settings.' :
          err.code === 2 ? 'GPS signal unavailable. Move to open sky.' :
          'GPS timeout — retrying…'
        setState(s => ({ ...s, error: msg, active: false, gpsStatus: 'off' }))
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,     // always use fresh fix
        timeout: 15000,
      }
    )

    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current)
        watchId.current = null
      }
    }
  }, [enabled, simulate])

  return { ...state, reset, simulate, setSimulate }
}
