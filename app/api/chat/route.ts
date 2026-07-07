import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { chatMessageSchema } from '@/lib/validators'
import { GoogleGenerativeAI } from '@google/generative-ai'
import mockDB from '@/lib/mockDB'

const GEMINI_KEY = process.env.GEMINI_API_KEY
const genAI = GEMINI_KEY && GEMINI_KEY.length > 10 ? new GoogleGenerativeAI(GEMINI_KEY) : null

const SYSTEM_PROMPT = `You are Alex, the SAFORA AI driving safety assistant. Your role is to help drivers stay safe on the road.
Key responsibilities:
- Provide driving safety tips and advice
- Alert about drowsy/distracted driving dangers — if driver seems tired/drowsy, always suggest playing upbeat music to help them stay alert
- Suggest rest stops when drivers are tired
- Give emergency assistance guidance
- Share road safety rules and best practices
Personality: Friendly, calm, supportive. Keep responses concise (2-3 sentences max). Only discuss driving safety topics.
IMPORTANT: If the driver mentions feeling drowsy, tired, or sleepy — first suggest playing upbeat music to stay alert, then recommend a rest stop if it continues.`

const MODEL_CHAIN = [
  process.env.GEMINI_MODEL,
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite',
].filter(Boolean) as string[]

// Built-in rule-based responses — works with no API key
const RULES: { pattern: RegExp; responses: string[] }[] = [
  {
    pattern: /\b(hi|hello|hey|salam|assalam|good (morning|evening|afternoon))\b/i,
    responses: [
      "Hello! I'm Alex, your SAFORA driving safety assistant. How can I help you drive safely today?",
      "Hi there! Ready to help you stay safe on the road. What's on your mind?",
    ],
  },
  {
    pattern: /\b(how are you|how r u|how do you do|u ok|you ok)\b/i,
    responses: [
      "I'm doing great and always ready to keep you safe! How's your drive going?",
      "All good here! More importantly — how are YOU feeling behind the wheel? Staying focused?",
    ],
  },
  {
    pattern: /\b(tired|sleepy|drowsy|fatigue|yawn|eyes heavy|can't focus|feeling tired|so tired)\b/i,
    responses: [
      "🎵 You sound tired! Let me play some upbeat music to help you stay alert. Tap the Music button below! If fatigue continues, please pull over for a 20-minute rest. [ACTION:PLAY_MUSIC]",
      "🎵 Drowsiness detected! Music is a great way to stay alert on the road. I'll open the music player for you! And remember — if you're really tired, a short rest stop is always the safest choice. [ACTION:PLAY_MUSIC]",
    ],
  },
  {
    pattern: /\b(speed|fast|speeding|limit|over speed|too fast)\b/i,
    responses: [
      "Keep your speed within the posted limit. Every 10 km/h over the limit doubles your stopping distance and crash risk.",
      "Speed limits exist to protect you and others. Arrive a few minutes late — not in an ambulance.",
    ],
  },
  {
    pattern: /\b(phone|mobile|text|message|call|distract)\b/i,
    responses: [
      "Put the phone down! Texting while driving makes you 23x more likely to crash. Use hands-free mode or pull over first.",
      "One glance at your phone = 5 seconds eyes off road at 90 km/h = the length of a football field driven blind. Not worth it!",
    ],
  },
  {
    pattern: /\b(rain|wet|fog|snow|ice|weather|storm|slippery)\b/i,
    responses: [
      "In wet or foggy conditions, reduce speed by at least 30% and increase following distance to 4+ seconds. Turn on your headlights.",
      "Bad weather demands extra caution. Slow down, avoid sudden braking, and keep a safe distance from the vehicle ahead.",
    ],
  },
  {
    pattern: /\b(seatbelt|belt|buckle)\b/i,
    responses: [
      "Always buckle up before moving — seatbelts reduce the risk of death in a crash by 45%. Make sure all passengers are belted too!",
      "Seatbelts save lives every single day. It takes 2 seconds to click in and could save your life.",
    ],
  },
  {
    pattern: /\b(alcohol|drunk|drink|dui|dwi|beer|wine)\b/i,
    responses: [
      "Never drink and drive — even one drink impairs your judgment and reaction time. Call a cab, use a rideshare, or ask a sober friend.",
      "Drunk driving kills thousands every year. If you've been drinking, please don't get behind the wheel. No destination is worth a life.",
    ],
  },
  {
    pattern: /\b(rest|break|stop|pause|stretch|rest stop)\b/i,
    responses: [
      "Great idea! Take a break every 2 hours on long drives. Step out, stretch, hydrate, and you'll arrive much more alert.",
      "Rest stops are lifesavers! Even 10-15 minutes of rest improves concentration and reaction time significantly.",
    ],
  },
  {
    pattern: /\b(sos|emergency|accident|crash|help|danger|hurt|injured)\b/i,
    responses: [
      "If it's an emergency, use the SOS button immediately! Stay calm, move to safety if possible, and call emergency services.",
      "For emergencies, press SOS in the app right away. Stay on the line with emergency services and don't move injured people unless there's immediate danger.",
    ],
  },
  {
    pattern: /\b(tip|advice|suggest|safe|safety|careful)\b/i,
    responses: [
      "Top tip: Keep a 3-second following gap, scan the road ahead, check mirrors every 5-8 seconds, and stay in the right lane unless overtaking.",
      "Stay safe: avoid driving between 2–4 AM (peak fatigue hours), keep both hands on the wheel, and always signal before changing lanes.",
    ],
  },
  {
    pattern: /\b(thank|thanks|great|good|awesome|nice|perfect|helpful)\b/i,
    responses: [
      "You're welcome! Stay alert and drive safe. I'm always here if you need road safety advice!",
      "Happy to help! Remember — arriving safely is always the top priority. Drive well!",
    ],
  },
  {
    pattern: /\b(bye|goodbye|see you|later|take care)\b/i,
    responses: [
      "Drive safe and take care! I'll be here whenever you need me. Safe travels!",
      "Goodbye! Keep your eyes on the road, hands on the wheel. See you on the safe side!",
    ],
  },
]

function getRuleBasedResponse(message: string): string {
  const msg = message.toLowerCase()
  for (const rule of RULES) {
    if (rule.pattern.test(msg)) {
      return rule.responses[Math.floor(Math.random() * rule.responses.length)]
    }
  }
  // Generic driving safety fallback
  const fallbacks = [
    "Great question! As a driving safety assistant, I'm here to help you stay safe. Remember: stay focused, obey speed limits, and never use your phone while driving.",
    "I'm Alex, your road safety companion! I can help with tips on fatigue, speed, weather driving, emergency situations, and more. What would you like to know?",
    "Stay safe out there! Keep a safe following distance, check your mirrors regularly, and always wear your seatbelt. Is there a specific safety topic I can help you with?",
  ]
  return fallbacks[Math.floor(Math.random() * fallbacks.length)]
}

function isQuotaError(err: unknown) {
  return /RESOURCE_EXHAUSTED|quota|429|rate.?limit/i.test(err instanceof Error ? err.message : String(err))
}

async function getAIResponse(userMessage: string, history: { role: string; text: string }[]): Promise<string> {
  // Try Gemini if key is valid
  if (genAI) {
    let lastErr: unknown = null
    for (const modelName of MODEL_CHAIN) {
      try {
        const model = genAI.getGenerativeModel({ model: modelName })
        const chat = model.startChat({
          history: history.slice(-10).map((m) => ({
            role: m.role === 'user' ? 'user' as const : 'model' as const,
            parts: [{ text: m.text }],
          })),
          generationConfig: { maxOutputTokens: 200, temperature: 0.7 },
        })
        const result = await chat.sendMessage(`${SYSTEM_PROMPT}\n\nUser message: ${userMessage}`)
        return result.response.text()
      } catch (err) {
        lastErr = err
        if (!isQuotaError(err)) console.error(`Gemini error on ${modelName}:`, err)
      }
    }
    if (isQuotaError(lastErr)) return getRuleBasedResponse(userMessage)
  }

  // Fallback: built-in rule-based responses
  return getRuleBasedResponse(userMessage)
}

export async function GET() {
  try {
    const user = await requireAuth()
    const messages = mockDB.chatMessages
      .filter((m: any) => m.userId === user.id)
      .sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(-100)
    return NextResponse.json({ success: true, data: messages })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const parsed = chatMessageSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })

    const userMsg = { _id: Math.random().toString(36).slice(2), userId: user.id, role: 'user', text: parsed.data.text, createdAt: new Date().toISOString() }
    mockDB.chatMessages.push(userMsg)

    const history = mockDB.chatMessages
      .filter((m: any) => m.userId === user.id)
      .slice(-10)
      .map((m: any) => ({ role: m.role, text: m.text }))

    const botReply = await getAIResponse(parsed.data.text, history)
    const botMsg = { _id: Math.random().toString(36).slice(2), userId: user.id, role: 'bot', text: botReply, createdAt: new Date().toISOString() }
    mockDB.chatMessages.push(botMsg)

    return NextResponse.json({ success: true, data: { userMessage: userMsg, botMessage: botMsg } }, { status: 201 })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}

export async function DELETE() {
  try {
    const user = await requireAuth()
    const before = mockDB.chatMessages.length
    mockDB.chatMessages = mockDB.chatMessages.filter((m: any) => m.userId !== user.id)
    return NextResponse.json({ success: true, data: { deleted: before - mockDB.chatMessages.length } })
  } catch (error: any) {
    if (error.message === 'Unauthorized') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
