import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import mockDB from '@/lib/mockDB'
import { sendSMS } from '@/lib/twilio'
import { normalizePhone } from '@/lib/phone'

export async function POST() {
  try {
    const user = await requireAuth()
    const contacts = mockDB.contacts.filter((c: any) => c.userId === user.id && c.alertSms)
    for (const contact of contacts) {
      await sendSMS({
        to: normalizePhone(contact.phone),
        body: `✅ SAFORA: ${user.name} has cancelled the emergency alert. They are safe.`,
      })
    }
    return NextResponse.json({
      success: true,
      data: { message: 'SOS cancelled', contactsNotified: contacts.length },
    })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
