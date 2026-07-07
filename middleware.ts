import { NextResponse, NextRequest } from 'next/server'

// Paths that must stay reachable without the access-code gate (the gate itself).
const PUBLIC_PATHS = ['/gate', '/api/gate']

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next()
  }

  // No code configured — gate is disabled (e.g. local dev without opting in).
  if (!process.env.SITE_ACCESS_CODE) {
    return NextResponse.next()
  }

  const gated = req.cookies.get('safora_gate')?.value === '1'
  if (gated) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ success: false, error: 'Access code required' }, { status: 401 })
  }

  const url = req.nextUrl.clone()
  url.pathname = '/gate'
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon|manifest).*)'],
}
