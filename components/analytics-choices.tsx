'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { measure, measurePage, preference, savePreference, type Choice } from '@/lib/analytics/browser'
import { preferenceCookie } from '@/lib/analytics/config'

const changed = 'nthawi:analytics-change'
function subscribe(notify: () => void) {
  window.addEventListener(changed, notify)
  return () => window.removeEventListener(changed, notify)
}

export function AnalyticsChoices({ nonce, conversions }: { nonce?: string; conversions: boolean }) {
  const path = usePathname()
  const choice = useSyncExternalStore(subscribe, preference, () => 'disabled' as const)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    function sync() {
      if (preference() !== choice) location.reload()
    }
    function storage(event: StorageEvent) {
      if (event.key === preferenceCookie) sync()
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) sync()
    }
    window.addEventListener('storage', storage)
    window.addEventListener('pageshow', restored)
    window.addEventListener('focus', sync)
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('pageshow', restored)
      window.removeEventListener('focus', sync)
    }
  }, [choice])

  useEffect(() => {
    if (choice !== 'metrics' && choice !== 'all') return
    measurePage(conversions, nonce)
    function click(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      if (link?.origin === location.origin && link.pathname === '/register') measure('trial_click')
    }
    function play(event: Event) {
      if (event.target instanceof HTMLVideoElement && event.target.closest('#tour')) measure('tour_play')
    }
    const pricing = path === '/' && document.getElementById('pricing')
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        measure('view_pricing')
        observer.disconnect()
      }
    })
    if (pricing) observer.observe(pricing)
    document.addEventListener('click', click, true)
    document.addEventListener('play', play, true)
    return () => {
      observer.disconnect()
      document.removeEventListener('click', click, true)
      document.removeEventListener('play', play, true)
    }
  }, [choice, path, nonce, conversions])

  function choose(next: Choice) {
    savePreference(next)
    if ((choice === 'all' && next !== 'all') || (choice === 'metrics' && next === 'off')) {
      // Terminate third-party code already resident in this document.
      location.reload()
      return
    }
    setEditing(false)
    window.dispatchEvent(new Event(changed))
  }

  if (choice === 'disabled') return null
  return (
    <div className="mx-auto max-w-6xl px-5 py-4 text-sm" data-clarity-mask="true">
      <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setEditing(true)}>
        Cookie settings
      </button>
      {(choice === 'ask' || editing) && (
        <aside aria-label="Analytics preferences" className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-h-[75dvh] max-w-3xl overflow-auto rounded-2xl border border-border bg-card p-4 text-foreground shadow-xl sm:p-5">
          <h2 className="font-display text-lg font-semibold">Help us improve Nthawi</h2>
          <p className="mt-1 text-sm leading-5 text-subtle">
            Google Analytics uses cookies to measure visits and trial interest{conversions ? ', including account setup' : ''}.
            Microsoft Clarity uses cookies to replay visits on our home and pricing pages.
            We never record your account or attendance screens. Change your choice in Cookie settings.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn outline grow min-h-11" type="button" onClick={() => choose('off')}>Decline all</button>
            <button className="btn outline grow min-h-11" type="button" onClick={() => choose('metrics')}>Google Analytics only</button>
            <button className="btn primary grow min-h-11" type="button" onClick={() => choose('all')}>Allow both</button>
          </div>
        </aside>
      )}
    </div>
  )
}
