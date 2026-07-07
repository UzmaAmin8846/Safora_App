// Global in-memory store — persists across hot-reloads within a server process
const g = global as any

if (!g._safora_db) {
  g._safora_db = {
    users: {
      '000000000000000000000001': {
        _id: '000000000000000000000001',
        name: 'Road Safety User',
        email: 'guest@safora.app',
        phone: '',
        profileImage: '',
        vehicleType: '',
        isVerified: true,
      },
    },
    settings: {
      '000000000000000000000001': {
        _id: 'settings_1',
        userId: '000000000000000000000001',
        notifications: {
          drowsiness: true,
          speed: true,
          emergency: true,
          tips: true,
          updates: true,
          sound: true,
        },
        emergencyAlert: true,
        emergencyCall: false,
        language: 'en',
        locationSharing: false,
        speedLimit: 80,
      },
    },
    contacts: [
      {
        _id: 'contact_1',
        userId: '000000000000000000000001',
        name: 'Emergency Contact',
        phone: '+923135808589',
        relationship: 'Family',
        avatar: '',
        priority: 1,
        alertSms: true,
        shareLocation: false,
        createdAt: new Date().toISOString(),
      },
    ] as any[],
    trips: [] as any[],
    tripEvents: [] as any[],
    chatMessages: [] as any[],
    locationShares: {} as Record<string, any>,
  }
}

const mockDB = g._safora_db
export default mockDB
