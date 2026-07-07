import { NextRequest, NextResponse } from 'next/server'
import { spawn, execSync, ChildProcess } from 'child_process'
import path from 'path'
import fs from 'fs'

const AI_PORT = 8000
const AI_BASE = `http://localhost:${AI_PORT}`

let aiProcess: ChildProcess | null = null
let serverReady = false
let starting = false

const REQUIRED_VERSION = '5.2'

async function checkHealth(): Promise<{ alive: boolean; ready: boolean }> {
  try {
    const r = await fetch(`${AI_BASE}/health`, { signal: AbortSignal.timeout(2500) })
    if (!r.ok) return { alive: false, ready: false }
    const d = await r.json()
    return {
      alive: true,
      // "ready" = both models loaded AND version matches (v4.0 with one-hot features)
      ready: Boolean(d.yolo_loaded) && Boolean(d.lstm_loaded) && d.version === REQUIRED_VERSION,
    }
  } catch {
    return { alive: false, ready: false }
  }
}

function killPort(port: number) {
  try {
    const out = execSync(`netstat -ano | findstr :${port}`,
      { shell: 'cmd.exe', stdio: ['ignore', 'pipe', 'ignore'] }).toString()
    const pids: string[] = []
    for (const line of out.split('\n')) {
      const parts = line.trim().split(/\s+/)
      const pid = parts[parts.length - 1]
      if (pid && /^\d+$/.test(pid) && pid !== '0' && !pids.includes(pid)) pids.push(pid)
    }
    for (const pid of pids) {
      try { execSync(`taskkill /F /PID ${pid}`, { shell: 'cmd.exe', stdio: 'ignore' }) } catch {}
    }
  } catch { /* no process on that port */ }
}

async function waitForReady(maxMs = 60000): Promise<boolean> {
  const deadline = Date.now() + maxMs
  while (Date.now() < deadline) {
    const h = await checkHealth()
    if (h.ready) return true
    await new Promise(r => setTimeout(r, 1000))
  }
  return false
}

async function spawnServer(): Promise<boolean> {
  if (starting) return waitForReady(55000)
  starting = true
  try {
    const script = path.join(process.cwd(), 'ai-server', 'server.py')
    if (!fs.existsSync(script)) {
      console.error('[detect] server.py not found:', script)
      return false
    }
    console.log('[detect] Spawning YOLO+LSTM server…')
    aiProcess = spawn('python', [script], {
      cwd: path.join(process.cwd(), 'ai-server'),
      detached: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    aiProcess.stdout?.on('data', (d: Buffer) => process.stdout.write(`[AI] ${d}`))
    aiProcess.stderr?.on('data', (d: Buffer) => process.stderr.write(`[AI] ${d}`))
    aiProcess.on('exit', code => {
      console.log(`[detect] AI server exited (${code})`)
      serverReady = false; aiProcess = null
    })
    serverReady = await waitForReady(60000)
    return serverReady
  } finally {
    starting = false
  }
}

async function ensureServer(): Promise<boolean> {
  if (serverReady) {
    const h = await checkHealth()
    if (h.ready) return true
    serverReady = false
  }

  const h = await checkHealth()
  if (h.ready) { serverReady = true; return true }

  if (h.alive) {
    // Old / stale server running — kill it
    console.log('[detect] Stale server detected — restarting…')
    if (aiProcess) { try { aiProcess.kill() } catch {} aiProcess = null }
    killPort(AI_PORT)
    await new Promise(r => setTimeout(r, 1200))
  }

  return spawnServer()
}

export async function GET(req: NextRequest) {
  const reset = req.nextUrl.searchParams.get('action') === 'reset'
  const ready = await ensureServer()
  if (ready && reset) {
    try { await fetch(`${AI_BASE}/reset`, { method: 'POST', signal: AbortSignal.timeout(2000) }) } catch {}
  }
  return NextResponse.json({ ready })
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const ready = await ensureServer()
  if (!ready) {
    return NextResponse.json(
      { success: false, error: 'AI server failed to start. Check Python, ultralytics, and torch are installed.' },
      { status: 503 },
    )
  }
  try {
    const res = await fetch(`${AI_BASE}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch (e: any) {
    serverReady = false
    return NextResponse.json({ success: false, error: String(e.message) }, { status: 500 })
  }
}
