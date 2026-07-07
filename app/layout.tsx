import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import { getDirection } from '@/lib/i18n'
import './globals.css'

export const metadata: Metadata = {
  title: 'SAFORA - Your Safety on the Road',
  description: 'AI-powered road safety companion',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SAFORA',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0A3D4C',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const lang = cookies().get('safora_lang')?.value || 'en'
  const dir = getDirection(lang)
  return (
    <html lang={lang} dir={dir}>
      <head>
        <link rel="apple-touch-icon" href="/icon-192.png" />
      </head>
      <body>
        <ServiceWorkerRegistration />
        {children}
      </body>
    </html>
  )
}
