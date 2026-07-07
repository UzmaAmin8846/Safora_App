import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import mockDB from '@/lib/mockDB'

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { lat, lng } = await req.json()
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return NextResponse.json({ success: false, error: 'lat and lng required' }, { status: 400 })
    }
    const activeTrip = mockDB.trips.find((t: any) => t.userId === user.id && t.status === 'active')
    if (activeTrip) {
      activeTrip.locations = [...(activeTrip.locations || []), { lat, lng, timestamp: new Date().toISOString() }].slice(-500)
    }
    return NextResponse.json({ success: true, data: { updated: !!activeTrip, tripId: activeTrip?._id || null } })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function GET() {
  try {
    const user = await requireAuth()
    const settings = mockDB.settings[user.id]
    return NextResponse.json({ success: true, data: { locationSharing: settings?.locationSharing ?? false } })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { locationSharing } = await req.json()
    if (mockDB.settings[user.id]) mockDB.settings[user.id].locationSharing = !!locationSharing
    return NextResponse.json({ success: true, data: { locationSharing: !!locationSharing } })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
