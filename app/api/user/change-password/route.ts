import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'

export async function PUT(_req: NextRequest) {
  try {
    await requireAuth()
    // In mock mode passwords are not stored — always succeed
    return NextResponse.json({ success: true, data: { message: 'Password updated' } })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
