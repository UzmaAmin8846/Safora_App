import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { profileUpdateSchema } from '@/lib/validators'
import mockDB from '@/lib/mockDB'

export async function GET() {
  try {
    const user = await requireAuth()
    return NextResponse.json({ success: true, data: mockDB.users[user.id] })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const parsed = profileUpdateSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })

    Object.entries(parsed.data).forEach(([k, v]) => { if (v !== undefined) mockDB.users[user.id][k] = v })
    return NextResponse.json({ success: true, data: mockDB.users[user.id] })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
