import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { settingsSchema } from '@/lib/validators'
import mockDB from '@/lib/mockDB'

export async function GET() {
  try {
    const user = await requireAuth()
    if (!mockDB.settings[user.id]) {
      mockDB.settings[user.id] = {
        _id: `settings_${user.id}`,
        userId: user.id,
        notifications: { drowsiness: true, speed: true, emergency: true, tips: true, updates: true, sound: true },
        emergencyAlert: true,
        emergencyCall: false,
        language: 'en',
        locationSharing: false,
        speedLimit: 80,
      }
    }
    return NextResponse.json({ success: true, data: mockDB.settings[user.id] })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const parsed = settingsSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })

    if (!mockDB.settings[user.id]) {
      mockDB.settings[user.id] = {
        _id: `settings_${user.id}`, userId: user.id,
        notifications: { drowsiness: true, speed: true, emergency: true, tips: true, updates: true, sound: true },
        emergencyAlert: true, emergencyCall: false, language: 'en', locationSharing: false, speedLimit: 80,
      }
    }

    const { notifications, ...rest } = parsed.data
    if (notifications) {
      mockDB.settings[user.id].notifications = { ...mockDB.settings[user.id].notifications, ...notifications }
    }
    Object.entries(rest).forEach(([k, v]) => { if (v !== undefined) mockDB.settings[user.id][k] = v })

    return NextResponse.json({ success: true, data: mockDB.settings[user.id] })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
