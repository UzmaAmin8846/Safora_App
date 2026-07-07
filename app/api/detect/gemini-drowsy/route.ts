import { NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'

const GEMINI_KEY = process.env.GEMINI_API_KEY
const genAI = GEMINI_KEY && GEMINI_KEY.length > 10 ? new GoogleGenerativeAI(GEMINI_KEY) : null

const MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite',
]

const FALLBACKS = [
  "Hey! You seem drowsy. Can I play a song to keep you alert? Say yes or no.",
  "You look sleepy! Shall I play some upbeat music to help you stay awake? Say yes or no.",
  "I noticed you seem tired. Want me to play a song to keep you focused? Say yes or no.",
]

export async function GET() {
  const fallback = FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)]
  if (!genAI) return NextResponse.json({ question: fallback })

  const prompt = `You are Alex, a friendly AI driving safety assistant named Alex. The driver monitoring system just detected that the driver looks drowsy. Generate a short, warm, caring question (max 20 words) asking the driver if they would like you to play music to help them stay alert. End with "Say yes or no." Return only the question text, nothing else.`

  for (const modelName of MODEL_CHAIN) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName })
      const result = await model.generateContent(prompt)
      const text = result.response.text().trim().replace(/^["']|["']$/g, '')
      if (text) return NextResponse.json({ question: text })
    } catch {}
  }

  return NextResponse.json({ question: fallback })
}
