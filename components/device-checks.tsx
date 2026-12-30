'use client'

import { useEffect, useRef, useState } from 'react'
import { supportsVerification } from '@/lib/attendance/security'

type Result = 'Not checked' | 'Checking…' | 'Ready' | 'Check permission or settings' | 'Unavailable'

// No API writes, storage, coordinates or camera frames leave this component.
export function DeviceChecks({ registered, approved, optional }: {
  registered: boolean; approved: boolean; optional: boolean
}) {
  const [location, setLocation] = useState<Result>('Not checked')
  const [camera, setCamera] = useState<Result>('Not checked')
  const [security, setSecurity] = useState<Result>('Not checked')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function test() {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    setSecurity(supportsVerification() ? 'Ready' : 'Unavailable')
    setLocation('Checking…')
    setCamera('Not checked')
    if (!navigator.geolocation) setLocation('Unavailable')
    else {
      await new Promise<void>((resolve) => {
        const finish = (result: Result) => {
          if (!signal.aborted) setLocation(result)
          resolve()
        }
        signal.addEventListener('abort', () => resolve(), { once: true })
        navigator.geolocation.getCurrentPosition(() => finish('Ready'), () => finish('Check permission or settings'),
          { timeout: 12000, maximumAge: 0, enableHighAccuracy: true })
      })
    }
    if (signal.aborted) return
    if (!navigator.mediaDevices?.getUserMedia) return setCamera('Unavailable')
    setCamera('Checking…')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      stream.getTracks().forEach(track => track.stop())
      if (!signal.aborted) setCamera('Ready')
    } catch {
      if (!signal.aborted) setCamera('Check permission or settings')
    }
  }

  const busy = location === 'Checking…' || camera === 'Checking…'
  return <section className="device-checks" aria-label="Attendance setup checklist">
    <h3>Before your first shift</h3>
    <ul aria-live="polite">
      <li>Account sign-in <strong>Complete</strong></li>
      <li>Device registration <strong>{registered ? 'Complete' : optional ? 'Optional' : 'Required'}</strong></li>
      <li>Employer approval <strong>{approved ? 'Approved' : optional ? 'Optional' : registered ? 'Pending' : 'Awaiting registration'}</strong></li>
      <li>Browser passkey support <strong>{security}</strong></li>
      <li>Location access <strong>{location}</strong></li>
      <li>Camera for QR <strong>{camera}</strong></li>
    </ul>
    <p className="caption">This checks your browser, location and camera. It won’t clock you in or save your location or photos.</p>
    <button type="button" className="btn outline" disabled={busy} onClick={() => void test()}>
      {busy ? 'Checking your device…' : 'Test my device'}
    </button>
    {location === 'Ready' && (optional || (approved && security === 'Ready')) &&
      <p role="status">Device ready for location checks. Clock in at your assigned workplace during your shift.</p>}
  </section>
}
