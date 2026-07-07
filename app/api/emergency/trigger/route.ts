import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import mockDB from '@/lib/mockDB'
import { sendSMS, makeCall } from '@/lib/twilio'
import { rateLimit } from '@/lib/rateLimit'
import { normalizePhone } from '@/lib/phone'

export async function POST(req: Request) {
  try {
    const user = await requireAuth()
    let forceCall = false
    let forceAlert = false
    let lat: number | null = null
    let lng: number | null = null
    try {
      const body = await req.json()
      forceCall = body?.forceCall === true
      forceAlert = body?.forceAlert === true
      if (typeof body?.lat === 'number' && typeof body?.lng === 'number') {
        lat = body.lat
        lng = body.lng
      }
    } catch { /* no body */ }

    const locationLine = lat != null && lng != null
      ? ` Current location: https://maps.google.com/?q=${lat},${lng}`
      : ''

    const rl = await rateLimit(user.id, 'sos', 5, 5 * 60 * 1000)
    if (!rl.ok) {
      return NextResponse.json(
        { success: false, error: 'Too many SOS triggers in a short window.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
      )
    }

    const contacts = mockDB.contacts.filter((c: any) => c.userId === user.id)
    const settings = mockDB.settings[user.id]
    const alertEnabled = forceAlert || (settings?.emergencyAlert ?? true)
    const callEnabled = forceCall || (settings?.emergencyCall ?? false)

    if (contacts.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No emergency contacts configured. Add at least one contact before triggering SOS.', code: 'NO_CONTACTS' },
        { status: 400 },
      )
    }

    // Log event for active trip
    const activeTrip = mockDB.trips.find((t: any) => t.userId === user.id && t.status === 'active')
    if (activeTrip) {
      mockDB.tripEvents.push({
        _id: Math.random().toString(36).slice(2),
        tripId: activeTrip._id, userId: user.id,
        type: 'manual_sos', severity: 'critical',
        message: 'SOS triggered by user',
        timestamp: new Date().toISOString(),
      })
    }

    const results: { contact: string; sms: boolean; call: boolean }[] = []
    for (const contact of contacts) {
      const phone = normalizePhone(contact.phone)
      const smsResult = alertEnabled && contact.alertSms
        ? await sendSMS({ to: phone, body: `🚨 SAFORA SOS ALERT! ${user.name} has triggered an emergency alert. Please check on them immediately.${locationLine}` })
        : false
      const callResult = callEnabled
        ? await makeCall({ to: phone, message: `Emergency alert from SAFORA app. Your contact ${user.name} needs help immediately.` })
        : false
      results.push({ contact: contact.name, sms: smsResult, call: callResult })
    }

    const contactsNotified = results.filter((r) => r.sms || r.call).length
    return NextResponse.json({
      success: true,
      data: { message: contactsNotified > 0 ? 'SOS triggered' : 'SOS recorded, but no contacts were notified — enable Emergency Alert or Emergency Call in settings.', contactsNotified, channels: { alert: alertEnabled, call: callEnabled }, results },
    })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
