import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import mockDB from '@/lib/mockDB'

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { image } = await req.json()
    if (!image || typeof image !== 'string') {
      return NextResponse.json({ success: false, error: 'Image data required' }, { status: 400 })
    }
    // Store base64 image directly (no Cloudinary required in mock mode)
    mockDB.users[user.id].profileImage = image
    return NextResponse.json({ success: true, data: { profileImage: image } })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Upload failed' }, { status: 500 })
  }
}
