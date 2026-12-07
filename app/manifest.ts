import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Nthawi Attendance',
    short_name: 'Nthawi',
    // Keep a stable install identity across release updates.
    id: '/',
    description: 'Your workplace time clock and shift history.',
    start_url: '/employee/home',
    scope: '/',
    display: 'standalone',
    background_color: '#f5f3ed',
    theme_color: '#0f6b47',
    icons: [
      { src: '/nthawi-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/nthawi-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
