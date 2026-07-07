/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production'

// Content-Security-Policy — allows the app's known runtime origins:
// Google Fonts, Cloudinary images, OpenStreetMap tiles/geocoding, Overpass POIs,
// and the AI monitoring server (HuggingFace Space / NEXT_PUBLIC_AI_SERVER_URL).
const csp = [
  "default-src 'self'",
  // Next.js runtime needs inline + eval (HMR in dev, hydration bootstrap in prod).
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://res.cloudinary.com https://*.tile.openstreetmap.org",
  `connect-src 'self' https://nominatim.openstreetmap.org https://overpass-api.de https://overpass.osm.ch https://*.tile.openstreetmap.org https://*.hf.space${isDev ? ' ws://localhost:* http://localhost:*' : ''}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(self)' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
]

const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}
module.exports = nextConfig
