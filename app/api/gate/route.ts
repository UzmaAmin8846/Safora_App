import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const { code } = await req.json().catch(() => ({}))
  const expected = process.env.SITE_ACCESS_CODE

  if (!expected) {
    // No code configured — treat the gate as disabled rather than locking everyone out.
    return NextResponse.json({ success: true })
  }
  if (code !== expected) {
    return NextResponse.json({ success: false, error: 'Incorrect access code' }, { status: 401 })
  }

  const res = NextResponse.json({ success: true })
  res.cookies.set('safora_gate', '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  })
  return res
}
