'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { PlayIcon } from '@heroicons/react/24/solid'
import styles from '@/app/home.module.css'
import chapters from './tutorial-chapters.json'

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

const IN_VIEW = 0.2

export function GuidedTour() {
  const video = useRef<HTMLVideoElement>(null)
  const visitorControlled = useRef(false)
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    const element = video.current
    if (!element) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    let visible = false
    let preview = false
    let attempt = 0

    // Only resume a preview that we paused ourselves. A visitor's pause,
    // unmute, chapter selection or manual play always takes priority.
    function takeControl() {
      visitorControlled.current = true
      preview = false
      attempt++
    }
    function onPlay() {
      setBlocked(false)
      if (!preview) takeControl()
    }
    function onPause() {
      if (preview && element?.paused) takeControl()
    }
    function onVolumeChange() {
      if (!element?.muted) takeControl()
    }
    const update = () => {
      if (visitorControlled.current) return
      if (!visible || document.hidden || reducedMotion.matches || connection?.saveData) {
        if (preview) {
          preview = false
          attempt++
          element.pause()
        }
        return
      }
      if (!element.paused || element.ended) return
      const current = ++attempt
      preview = true
      element.muted = true
      element.play().catch(() => {
        // Ignore a play promise interrupted by scrolling away mid-download.
        if (current !== attempt) return
        preview = false
        setBlocked(true)
      })
    }
    const checkPosition = () => {
      const rect = element.getBoundingClientRect()
      const height = Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top)
      visible = height > 0 && height >= Math.min(rect.height, innerHeight) * IN_VIEW
      update()
    }
    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(checkPosition, { threshold: [0, IN_VIEW] })
      : null
    if (observer) observer.observe(element)
    else window.addEventListener('scroll', checkPosition, { passive: true })
    window.addEventListener('resize', checkPosition)
    window.addEventListener('pageshow', checkPosition)
    document.addEventListener('visibilitychange', checkPosition)
    reducedMotion.addEventListener('change', update)
    element.addEventListener('play', onPlay)
    element.addEventListener('pause', onPause)
    element.addEventListener('ended', takeControl)
    element.addEventListener('volumechange', onVolumeChange)
    checkPosition()
    return () => {
      attempt++
      observer?.disconnect()
      window.removeEventListener('scroll', checkPosition)
      window.removeEventListener('resize', checkPosition)
      window.removeEventListener('pageshow', checkPosition)
      document.removeEventListener('visibilitychange', checkPosition)
      reducedMotion.removeEventListener('change', update)
      element.removeEventListener('play', onPlay)
      element.removeEventListener('pause', onPause)
      element.removeEventListener('ended', takeControl)
      element.removeEventListener('volumechange', onVolumeChange)
    }
  }, [])

  function play(start?: number) {
    const element = video.current
    if (!element) return
    visitorControlled.current = true
    if (start !== undefined) {
      element.currentTime = start
      element.scrollIntoView({ block: 'center' })
      element.focus({ preventScroll: true })
    }
    element.play().catch(() => setBlocked(true))
  }

  return (
    <figure className={styles.guidedVideo}>
      <div className={styles.player}>
        <video ref={video} controls playsInline muted preload="none"
          poster="/tour/nthawi-tutorial.webp" width={1920} height={1080}
          aria-label="How to use Nthawi">
          <source src="/tour/nthawi-tutorial.mp4" type="video/mp4" />
          <track kind="captions" src="/tour/nthawi-tutorial.vtt" srcLang="en" label="English" default />
          <a href="/tour/nthawi-tutorial.mp4">Download the tutorial</a>
        </video>
        {blocked && (
          <button className={styles.startTutorial} type="button" onClick={() => play()}>
            <PlayIcon aria-hidden="true" /> Play tutorial
          </button>
        )}
      </div>
      <figcaption>4 min 54 sec · Turn on sound for narration or follow the English captions.</figcaption>
      <details className="tour-transcript">
        <summary>Read the video transcript</summary>
        {chapters.map(({ start, title, text }) => (
          <div key={start} className={styles.chapter}>
            <button type="button" onClick={() => play(start)}>
              <span>{Math.floor(start / 60)}:{String(Math.floor(start % 60)).padStart(2, '0')}</span>
              {title}
            </button>
            <p>{text}</p>
          </div>
        ))}
      </details>
    </figure>
  )
}
