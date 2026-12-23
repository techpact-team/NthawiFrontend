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

export function GuidedTour() {
  const video = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const attempted = useRef(false)
  useEffect(() => {
    const element = video.current
    if (!element || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNear(true)
      } else {
        element.pause()
      }
    }, { threshold: 0.35 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const element = video.current
    if (!near || !element || attempted.current) return
    attempted.current = true
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    element.muted = true
    void element.play().catch(() => {})
  }, [near])
  return (
    <figure className={styles.guidedVideo}>
      <video ref={video} controls playsInline muted preload="none"
        poster="/tour/workplace-tour.webp" width={1280} height={720}
        aria-label="Nthawi workplace guide">
        <source src="/tour/workplace-tour.mp4" type="video/mp4" />
        <track kind="captions" src="/tour/workplace-tour.vtt" srcLang="en" label="English" />
      </video>
      <figcaption>Workplace guide · Use the player controls to pause, unmute or watch fullscreen.</figcaption>
    </figure>
  )
}
