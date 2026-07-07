import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { contactSchema } from '@/lib/validators'
import mockDB from '@/lib/mockDB'

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const parsed = contactSchema.partial().safeParse(body)
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })

    const idx = mockDB.contacts.findIndex((c: any) => c._id === params.id && c.userId === user.id)
    if (idx === -1) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })

    mockDB.contacts[idx] = { ...mockDB.contacts[idx], ...parsed.data }
    return NextResponse.json({ success: true, data: mockDB.contacts[idx] })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth()
    const idx = mockDB.contacts.findIndex((c: any) => c._id === params.id && c.userId === user.id)
    if (idx === -1) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })

    mockDB.contacts.splice(idx, 1)
    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
