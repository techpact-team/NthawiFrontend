'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  acquirePosition,
  isLocationTimestampWithinBackendWindow,
  LocationAcquisitionError,
  type LocationAcquisitionOptions,
  type LocationUpdate,
} from '@/lib/geo'

export type CaptureOptions = Omit<LocationAcquisitionOptions, 'signal' | 'onUpdate'>

type Session = {
  controller: AbortController
  options: CaptureOptions
  promise: Promise<GeolocationPosition> | null
  result: GeolocationPosition | null
  error: Error | null
}

const mark = (name: string) => {
  if (typeof performance !== 'undefined' && performance.mark) performance.mark(`nthawi:${name}`)
}

function failure(error: Error): LocationUpdate {
  if (error instanceof LocationAcquisitionError) {
    return { best: null, current: null, message: error.message, state: 'error', code: error.code }
  }
  return { best: null, current: null, message: error.message, state: 'error', code: 'unavailable' }
}

/**
 * One managed acquisition per attendance workflow. A fix captured while the
 * employee scans a QR code or enters a PIN is reused for the attempt while it
 * remains fresh; no second watcher is opened for the same evidence.
 */
export function usePrecisionLocation() {
  const session = useRef<Session | null>(null)
  const lastOptions = useRef<CaptureOptions | null>(null)
  const [progress, setProgress] = useState<LocationUpdate | null>(null)

  const start = useCallback((options: CaptureOptions) => {
    const active = session.current
    if (active?.promise && !active.controller.signal.aborted && !active.result && !active.error) {
      return active.promise
    }
    active?.controller.abort()

    const controller = new AbortController()
    const next: Session = { controller, options, promise: null, result: null, error: null }
    session.current = next
    lastOptions.current = options
    setProgress({
      best: null,
      current: null,
      message: options.feedback === 'concise' ? 'Detecting location…' : 'Acquiring your location…',
      state: 'detecting',
    })
    mark('location-start')

    const onUpdate = (update: LocationUpdate) => {
      if (session.current === next) setProgress(update)
    }
    // GPS providers can return a transient unavailable/low-accuracy error on
    // the first watch immediately after a permission prompt or cold start.
    // Retry once automatically; permission denial and user cancellation remain
    // terminal so we never loop against an explicit user choice.
    next.promise = (async () => {
      try {
        return await acquirePosition({ ...options, signal: controller.signal, onUpdate })
      } catch (firstError) {
        if (controller.signal.aborted ||
            !(firstError instanceof LocationAcquisitionError) ||
            !['accuracy', 'unavailable'].includes(firstError.code)) {
          throw firstError
        }
        onUpdate({
          best: null,
          current: null,
          message: 'Location is taking longer than expected. Trying again automatically…',
          state: 'improving',
        })
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(resolve, 500)
          const abort = () => {
            window.clearTimeout(timer)
            reject(new LocationAcquisitionError('Location acquisition cancelled.', 'cancelled'))
          }
          controller.signal.addEventListener('abort', abort, { once: true })
          if (controller.signal.aborted) abort()
          else window.setTimeout(() => controller.signal.removeEventListener('abort', abort), 600)
        })
        return acquirePosition({
          ...options,
          duration: Math.min(options.duration, 12_000),
          signal: controller.signal,
          onUpdate,
        })
      }
    })()
    void next.promise.then(
      (position) => {
        if (session.current !== next) return
        next.result = position
        mark('location-qualified')
        if (options.feedback !== 'concise') setProgress(null)
      },
      (error: unknown) => {
        if (session.current !== next || controller.signal.aborted) return
        next.error = error instanceof Error ? error : new Error('Unable to detect your location.')
        // The owner picker reports failures through its own message and must
        // re-enable its Detect button; attendance keeps the Retry/Cancel state.
        if (options.feedback === 'concise') setProgress(failure(next.error))
        else setProgress(null)
      },
    )
    return next.promise
  }, [])

  const capture = useCallback((options: CaptureOptions) => {
    const active = session.current
    if (options.feedback === 'concise' && active?.result &&
        isLocationTimestampWithinBackendWindow(active.result.timestamp) &&
        active.options.target === options.target) {
      return Promise.resolve(active.result)
    }
    return start(options)
  }, [start])

  const retry = useCallback(() => {
    session.current = null
    setProgress(null)
    return start(lastOptions.current ?? {
      duration: 18_000,
      target: 50,
      feedback: 'concise',
    })
  }, [start])

  const cancel = useCallback(() => {
    const active = session.current
    if (!active?.promise || active.result || active.error) return
    const concise = active.options.feedback === 'concise'
    active.controller.abort()
    session.current = null
    setProgress(concise ? {
      best: null,
      current: null,
      message: 'Location cancelled.',
      state: 'cancelled',
      code: 'cancelled',
    } : null)
  }, [])

  const reset = useCallback(() => {
    session.current?.controller.abort()
    session.current = null
    setProgress(null)
  }, [])

  const dismiss = useCallback(() => {
    session.current?.controller.abort()
    session.current = null
    setProgress({
      best: null,
      current: null,
      message: 'Location cancelled.',
      state: 'cancelled',
      code: 'cancelled',
    })
  }, [])

  useEffect(() => () => {
    session.current?.controller.abort()
    session.current = null
  }, [])

  return { capture, start, retry, cancel, reset, dismiss, progress }
}
