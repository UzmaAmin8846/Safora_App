import { connectDB } from '@/lib/db'
import User from '@/lib/models/User'
import UserSettings from '@/lib/models/UserSettings'

export async function getSession() {
  return {
    user: {
      id: "000000000000000000000001",
      name: "Road Safety User",
      email: "",
      isVerified: true,
    }
  }
}

export async function requireAuth() {
  return {
    id: "000000000000000000000001",
    name: "Road Safety User",
    email: "",
    isVerified: true,
  }
}
