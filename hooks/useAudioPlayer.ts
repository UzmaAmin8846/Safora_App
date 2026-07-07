import { useState, useEffect, useRef, useCallback } from 'react'

export interface Track {
  id: string
  title: string
  artist: string
  src: string
  duration?: number
}

export const PLAYLIST: Track[] = [
  { id: 'wa1',  title: 'Music 1',  artist: 'My Music', src: '/audio/whatsapp-audio.mp3' },
  { id: 'wa2',  title: 'Music 2',  artist: 'My Music', src: '/audio/wa2.mp3' },
  { id: 'wa3',  title: 'Music 3',  artist: 'My Music', src: '/audio/wa3.mp3' },
  { id: 'wa4',  title: 'Music 4',  artist: 'My Music', src: '/audio/wa4.mp3' },
  { id: 'wa5',  title: 'Music 5',  artist: 'My Music', src: '/audio/wa5.mp3' },
  { id: 'wa6',  title: 'Music 6',  artist: 'My Music', src: '/audio/wa6.mp3' },
  { id: 'wa7',  title: 'Music 7',  artist: 'My Music', src: '/audio/wa7.mp3' },
  { id: 'wa8',  title: 'Music 8',  artist: 'My Music', src: '/audio/wa8.mp3' },
  { id: 'wa9',  title: 'Music 9',  artist: 'My Music', src: '/audio/wa9.mp3' },
  { id: 'wa10', title: 'Music 10', artist: 'My Music', src: '/audio/wa10.mp3' },
]

export function useAudioPlayer() {
  const audioRef      = useRef<HTMLAudioElement | null>(null)
  const playIntentRef = useRef(false)

  const [currentIndex, setCurrentIndex] = useState(0)
  const [playing, setPlaying]           = useState(false)
  const [currentTime, setCurrentTime]   = useState(0)
  const [duration, setDuration]         = useState(0)
  const [volume, setVolume]             = useState(0.7)

  const track = PLAYLIST[currentIndex] ?? PLAYLIST[0]

  useEffect(() => {
    const audio = document.createElement('audio')
    audio.preload = 'metadata'
    audio.style.cssText = 'position:fixed;width:0;height:0;opacity:0;pointer-events:none'
    document.body.appendChild(audio)
    audioRef.current = audio
    return () => {
      audio.pause()
      audio.src = ''
      try { document.body.removeChild(audio) } catch {}
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !track) return

    const shouldPlay = playIntentRef.current
    playIntentRef.current = false

    audio.pause()
    audio.src = track.src
    audio.volume = volume
    audio.load()

    const onLoaded     = () => setDuration(audio.duration)
    const onTimeUpdate = () => setCurrentTime(audio.currentTime)
    const onEnded      = () => { setPlaying(false); setCurrentIndex(prev => (prev + 1) % PLAYLIST.length) }
    const onError      = () => setPlaying(false)

    audio.addEventListener('loadedmetadata', onLoaded)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)

    if (shouldPlay) {
      audio.play()
        .then(() => setPlaying(true))
        .catch(err => { if (err?.name !== 'AbortError') setPlaying(false) })
    }

    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded)
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, track?.src])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume
  }, [volume])

  const togglePlay = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      setPlaying(false)
    } else {
      audio.play()
        .then(() => setPlaying(true))
        .catch(() => {})
    }
  }, [playing])

  const skipNext = useCallback(() => {
    playIntentRef.current = true
    setPlaying(false)
    setCurrentIndex(prev => (prev + 1) % PLAYLIST.length)
  }, [])

  const skipPrev = useCallback(() => {
    const audio = audioRef.current
    if (audio && audio.currentTime > 3) { audio.currentTime = 0; return }
    playIntentRef.current = true
    setPlaying(false)
    setCurrentIndex(prev => (prev - 1 + PLAYLIST.length) % PLAYLIST.length)
  }, [])

  const seekTo = useCallback((percent: number) => {
    const audio = audioRef.current
    if (!audio || !duration) return
    audio.currentTime = (percent / 100) * duration
    setCurrentTime(audio.currentTime)
  }, [duration])

  const playTrack = useCallback((index: number) => {
    if (index === currentIndex) { togglePlay(); return }
    playIntentRef.current = true
    setPlaying(false)
    setCurrentIndex(index)
  }, [currentIndex, togglePlay])

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0

  return {
    track,
    playing,
    currentTime,
    duration,
    progress,
    volume,
    currentIndex,
    totalTracks: PLAYLIST.length,
    allTracks: PLAYLIST,
    togglePlay,
    skipNext,
    skipPrev,
    seekTo,
    setVolume,
    playTrack,
  }
}

export function formatTime(seconds: number): string {
  if (!seconds || !isFinite(seconds)) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}
