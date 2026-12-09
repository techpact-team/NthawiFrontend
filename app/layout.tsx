import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'

import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SITE } from '@/lib/config/site'
import { Connectivity } from '@/components/connectivity'
import { SessionProvider } from '@/lib/api/session'

import './globals.css'

const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
})

const outfit = localFont({
  src: './fonts/outfit-variable.ttf',
  weight: '100 900',
  variable: '--font-outfit',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  generator: 'v0.app',
  icons: {
    icon: [{ url: '/nthawi.svg', type: 'image/svg+xml', sizes: 'any' }],
    apple: '/apple-icon.png',
  },
  appleWebApp: {
    capable: true,
    title: SITE.name,
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false },
  // Invitation and activation tokens arrive in URLs; never send them as a
  // Referer to third-party resources.
  referrer: 'no-referrer',
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f5f3ed',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${outfit.variable} bg-background`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <a href="#content" className="skip-link">
          Skip to content
        </a>
        <TooltipProvider>
          <SessionProvider>
            <Connectivity />
            {children}
          </SessionProvider>
        </TooltipProvider>
        <Toaster theme="light" position="top-center" />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
