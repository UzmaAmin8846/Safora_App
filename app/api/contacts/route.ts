import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { contactSchema } from '@/lib/validators'
import { normalizePhone } from '@/lib/phone'
import mockDB from '@/lib/mockDB'

export async function GET() {
  try {
    const user = await requireAuth()
    const contacts = mockDB.contacts.filter((c: any) => c.userId === user.id)
    return NextResponse.json({ success: true, data: contacts })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const parsed = contactSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })

    const newContact = {
      ...parsed.data,
      phone: normalizePhone(parsed.data.phone),
      userId: user.id,
      _id: Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString()
    }
    
    mockDB.contacts.push(newContact)
    return NextResponse.json({ success: true, data: newContact }, { status: 201 })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
