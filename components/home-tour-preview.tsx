'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { PlayIcon } from '@heroicons/react/24/solid'
import styles from '@/app/home.module.css'

export function ClockInPreview() {
  const [playing, setPlaying] = useState(false)
  return (
    <figure className={styles.preview}>
      {playing ? (
        <video controls autoPlay playsInline width={1280} height={720}
          aria-label="At the entrance: how clock-in works" poster="/home/clock-in.webp">
          <source src="/home/clock-in.mp4" type="video/mp4" />
          <track kind="captions" src="/home/clock-in.vtt" srcLang="en" label="English" />
          <a href="/home/clock-in.mp4">Download the clock-in guide</a>
        </video>
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label="Play the clock-in guide">
          <Image src="/home/clock-in.webp" width={960} height={540} alt="" />
          <span className={styles.playIcon}><PlayIcon aria-hidden="true" /></span>
        </button>
      )}
      <figcaption>At the entrance <span>Clock-in guide · 15 sec</span></figcaption>
    </figure>
  )
}

const IN_VIEW = 0.35

// The tour starts once, muted, the first time at least 35% of it is visible. It
// never starts by itself under reduced motion or Data Saver. Only that automatic
// preview pauses when it leaves the view: once the visitor pauses, unmutes or
// watches to the end, playback is theirs and scrolling leaves it alone.
export function GuidedTour() {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = video.current
    if (!element || !('IntersectionObserver' in window)) return
    let attempted = false
    let preview = false
    const release = () => { preview = false }
    const unmuted = () => { if (!element.muted) preview = false }
    element.addEventListener('pause', release)
    element.addEventListener('ended', release)
    element.addEventListener('volumechange', unmuted)
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (!entry.isIntersecting) {
        if (preview) {
          preview = false
          element.pause()
        }
        return
      }
      if (attempted) return
      attempted = true
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
      if (!element.paused || saveData === true || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      element.muted = true
      preview = true
      element.play().catch(release)
    }, { threshold: IN_VIEW })
    observer.observe(element)
    return () => {
      observer.disconnect()
      element.removeEventListener('pause', release)
      element.removeEventListener('ended', release)
      element.removeEventListener('volumechange', unmuted)
    }
  }, [])
  return (
    <figure className={styles.guidedVideo}>
      <video ref={video} controls playsInline muted preload="none"
        poster="/tour/workplace-tour.webp" width={1280} height={720}
        aria-label="A shift with Nthawi">
        <source src="/tour/workplace-tour.mp4" type="video/mp4" />
        <track kind="captions" src="/tour/workplace-tour.vtt" srcLang="en" label="English" />
      </video>
      <details className="tour-transcript">
        <summary>Read the video transcript</summary>
        <p>
          Thandiwe’s shift at Area 3 Shop starts at 07:30. On her phone, she taps Clock in.
        </p>
        <p>
          She can scan the workplace QR code or tap Enter PIN. She enters the shop PIN and
          taps Check in with PIN. Nthawi checks her phone’s location against the workplace boundary.
        </p>
        <p>
          Her receipt shows 07:30, On time and Verified. Nthawi checks location at clock-in
          and clock-out; it doesn’t track her through the day.
        </p>
        <p>
          The owner opens Attendance records and filters the shift register to Thandiwe and
          today’s date. One click on Export CSV saves the filtered record for the weekly review.
        </p>
        <p>
          From the door to the day sheet. Start your free trial at nthawi.tech.
        </p>
      </details>
      <figcaption>Workplace guide · Use the player controls to pause, unmute or watch fullscreen.</figcaption>
    </figure>
  )
}
