'use client'

import { useEffect } from 'react'

// The public pages must be able to install the offline shell without reading
// an account session or pending attendance receipts. The app handles updates.
export function PublicOffline() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
    }
  }, [])
  return null
}
