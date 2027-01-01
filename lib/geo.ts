import type { DevicePosition, WorkplaceSummary } from '@/lib/domain/types'

const EARTH_RADIUS_METERS = 6_371_008.8
const toRadians = (degrees: number) => (degrees * Math.PI) / 180

interface Coordinates {
  latitude: number
  longitude: number
}

export const WORKPLACE_ACQUISITION_MS = 40_000
export const ATTENDANCE_ACQUISITION_MS = 25_000

// Default precision for workplace location configuration. Attendance passes
// the workplace's own maxAccuracyMetres so a qualifying fix is accepted as
// soon as it meets the backend's configured threshold.
export const DEFAULT_EARLY_EXIT_ACCURACY_METRES = 20

// Readings accepted during acquisition must be fresher than the 120s
// submission ceiling so slow processing and network latency leave margin.
export const LOCATION_ACQUISITION_MAX_AGE_MS = 30_000
// Keep in sync with the API v1 stale_location validation window.
export const LOCATION_MAX_AGE_AT_SUBMISSION_MS = 120_000
export const LOCATION_MAX_FUTURE_SKEW_MS = 30_000

// A millisecond timestamp further than this from the device clock is not a
// plausible reading in any supported unit.
const LOCATION_TIMESTAMP_PLAUSIBLE_SKEW_MS = 60 * 60_000

/**
 * `GeolocationPosition.timestamp` is milliseconds since the epoch. Playwright's
 * WebKit reports it in microseconds (exactly 1000x); real Safari is unconfirmed.
 * Millisecond readings are returned unchanged. A value is rescaled only when the
 * rescaled reading is plausible, which a millisecond reading never is, so the
 * two units cannot be confused. Anything else is returned as received (or NaN
 * when invalid) and the freshness checks reject it as stale, future or invalid.
 */
export function normalizeLocationTimestamp(timestamp: number, now = Date.now()) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return Number.NaN
  if (Math.abs(timestamp - now) <= LOCATION_TIMESTAMP_PLAUSIBLE_SKEW_MS) return timestamp
  const fromMicroseconds = Math.round(timestamp / 1000)
  if (Math.abs(fromMicroseconds - now) <= LOCATION_TIMESTAMP_PLAUSIBLE_SKEW_MS) return fromMicroseconds
  return timestamp
}

/** The same reading with a normalized timestamp; coordinates are never altered. */
export function normalizePosition(position: GeolocationPosition, now = Date.now()): GeolocationPosition {
  const timestamp = normalizeLocationTimestamp(position.timestamp, now)
  if (Object.is(timestamp, position.timestamp)) return position
  const { coords } = position
  return { coords, timestamp, toJSON: () => ({ coords: coords.toJSON(), timestamp }) }
}

export function isLocationTimestampWithinAcquisitionWindow(timestamp: number, now = Date.now()) {
  return Number.isFinite(timestamp) &&
    now - timestamp <= LOCATION_ACQUISITION_MAX_AGE_MS &&
    timestamp - now <= LOCATION_MAX_FUTURE_SKEW_MS
}

export function isLocationTimestampWithinBackendWindow(timestamp: number, now = Date.now()) {
  return Number.isFinite(timestamp) &&
    now - timestamp <= LOCATION_MAX_AGE_AT_SUBMISSION_MS &&
    timestamp - now <= LOCATION_MAX_FUTURE_SKEW_MS
}

export function locationQuality(metres: number) {
  if (metres <= 10) return 'Excellent'
  if (metres <= 20) return 'Good'
  if (metres <= 50) return 'Moderate'
  if (metres <= 100) return 'Poor'
  return 'Unacceptable'
}

export type LocationFeedback = 'detailed' | 'concise'
export type LocationState = 'detecting' | 'improving' | 'verified' | 'error' | 'cancelled'
export type LocationErrorCode = 'permission' | 'accuracy' | 'unavailable' | 'cancelled'

export type LocationUpdate = {
  best: GeolocationPosition | null
  current: GeolocationPosition | null
  message: string
  state?: LocationState
  code?: LocationErrorCode
}

export type LocationAcquisitionOptions = {
  duration: number
  target: number
  signal: AbortSignal
  onUpdate: (update: LocationUpdate) => void
  needsImprovement?: (position: GeolocationPosition) => boolean
  earlyExitAccuracy?: number
  feedback?: LocationFeedback
}

/** Short employee-facing copy; the owner pin picker keeps its detailed wording. */
const messages: Record<LocationFeedback, Record<string, string>> = {
  detailed: {
    detecting: 'Waiting for a valid, fresh location reading…',
    improving: 'Improving location accuracy…',
    fluctuating: 'Estimates disagree. Keep still while the device checks again…',
    provider: 'Waiting for location. Check device location services and move to an open area.',
    permission: 'Location permission is required. Allow location for Nthawi, then retry.',
    fluctuatingTimeout: 'Location estimates kept moving. Stand still in an open area and retry.',
    timeout: 'Timed out without a fresh, reliable location. Check location services and retry outdoors.',
    accuracy: 'Timed out without a fresh, reliable location. Check location services and retry outdoors.',
    unsupported: 'This browser does not support device location.',
    insecure: 'Open Nthawi using HTTPS to enable location.',
    start: 'Acquiring your location…',
  },
  concise: {
    detecting: 'Detecting location…',
    improving: 'Improving location accuracy…',
    fluctuating: 'Improving location accuracy…',
    provider: 'Detecting location…',
    permission: 'Enable location permissions.',
    fluctuatingTimeout: 'Unable to detect your location.',
    timeout: 'Unable to detect your location.',
    accuracy: 'Location accuracy is too low. Try again.',
    unsupported: 'Unable to detect your location.',
    insecure: 'Unable to detect your location.',
    start: 'Detecting location…',
  },
}

export class LocationAcquisitionError extends Error {
  constructor(message: string, readonly code: LocationErrorCode) {
    super(message)
  }
}

/**
 * A reading qualifies as soon as it satisfies the same freshness,
 * uncertainty and boundary rules the backend applies. The submitted fix
 * is never averaged and keeps its original device timestamp.
 */
export function isQualifyingPosition(
  position: GeolocationPosition,
  completionAccuracy: number,
  needsImprovement?: (position: GeolocationPosition) => boolean,
) {
  const { latitude, longitude, accuracy } = position.coords
  return isValidLatitude(latitude) && isValidLongitude(longitude) &&
    Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= completionAccuracy &&
    isLocationTimestampWithinAcquisitionWindow(position.timestamp) &&
    isLocationTimestampWithinBackendWindow(position.timestamp) &&
    !needsImprovement?.(position)
}

/**
 * A single user-initiated acquisition. Never average positions or rewrite
 * their evidence. One capture owns exactly one watcher and one deadline.
 */
export function acquirePosition({
  duration,
  target,
  signal,
  onUpdate,
  needsImprovement,
  earlyExitAccuracy = DEFAULT_EARLY_EXIT_ACCURACY_METRES,
  feedback = 'detailed',
}: LocationAcquisitionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    const text = messages[feedback]
    if (!window.isSecureContext) {
      throw new LocationAcquisitionError(text.insecure, 'unavailable')
    }
    if (!navigator.geolocation) {
      throw new LocationAcquisitionError(text.unsupported, 'unavailable')
    }
    signal.throwIfAborted()

    const started = Date.now()
    // Never exceed the configured workplace accuracy threshold.
    const completionAccuracy = Math.min(earlyExitAccuracy, target)
    let best: GeolocationPosition | null = null
    let current: GeolocationPosition | null = null
    let fluctuating = false
    let closed = false
    let watcher: number | undefined
    let generation = 0
    let restartTimer: ReturnType<typeof setTimeout> | undefined
    let helpTimer: ReturnType<typeof setTimeout> | undefined

    function finish(result: GeolocationPosition | Error) {
      if (closed) return
      closed = true
      clearTimeout(timer)
      clearTimeout(restartTimer)
      clearTimeout(helpTimer)
      signal.removeEventListener('abort', abort)
      window.removeEventListener('pagehide', abort)
      if (watcher !== undefined) navigator.geolocation.clearWatch(watcher)
      if (result instanceof Error) reject(result)
      else resolve(result)
    }

    function abort() {
      finish(new LocationAcquisitionError('Location acquisition cancelled.', 'cancelled'))
    }

    function expire() {
      if (fluctuating) {
        finish(new LocationAcquisitionError(text.fluctuatingTimeout, 'unavailable'))
      } else if (feedback === 'concise' && best &&
          !isQualifyingPosition(best, completionAccuracy, needsImprovement)) {
        // Attendance must not submit evidence the backend would reject for
        // accuracy; the owner pin picker keeps its review-and-confirm fallback.
        finish(new LocationAcquisitionError(text.accuracy, 'accuracy'))
      } else if (best && isLocationTimestampWithinBackendWindow(best.timestamp)) {
        // Preserve the existing deadline fallback; the backend remains authoritative.
        finish(best)
      } else {
        finish(new LocationAcquisitionError(text.timeout, 'unavailable'))
      }
    }

    const timer = setTimeout(expire, duration)
    signal.addEventListener('abort', abort, { once: true })
    window.addEventListener('pagehide', abort, { once: true })

    // One bounded restart for a stalled provider. Keep the same evidence,
    // deadline and caller promise. Ignore callbacks from a retired watcher.
    function watch() {
      if (closed) return
      const id = ++generation
      if (watcher !== undefined) navigator.geolocation.clearWatch(watcher)
      watcher = undefined
      try {
        watcher = navigator.geolocation.watchPosition((reading) => {
          if (closed || generation !== id) return
          const now = Date.now()
          // Every consumer (freshness checks, capturedAt sent to the API) sees milliseconds.
          const position = normalizePosition(reading, now)
          if (now - started >= duration) return expire()
          const { latitude, longitude, accuracy } = position.coords
          if (!isValidLatitude(latitude) || !isValidLongitude(longitude) ||
            !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 10_000 ||
            !isLocationTimestampWithinAcquisitionWindow(position.timestamp, now) ||
            (current && position.timestamp <= current.timestamp)) {
            onUpdate({
              current,
              best,
              message: feedback === 'concise' ? text.improving : text.detecting,
              state: 'improving',
            })
            return
          }
          if (best && !isLocationTimestampWithinBackendWindow(best.timestamp, now)) {
            best = null
          }
          // Require corroboration after a jump outside the reported uncertainty circles.
          fluctuating = !!current &&
            distanceMeters(current.coords, position.coords) > current.coords.accuracy + accuracy
          if (fluctuating || !best || accuracy <= best.coords.accuracy ||
            distanceMeters(best.coords, position.coords) > best.coords.accuracy + accuracy) {
            best = position
          }
          current = position

          // Stop immediately once the configured accuracy, freshness and
          // consistency requirements are met; no waiting for the deadline.
          if (!fluctuating && isQualifyingPosition(position, completionAccuracy, needsImprovement)) {
            if (feedback === 'concise') {
              onUpdate({ current, best: position, message: 'Location verified.', state: 'verified' })
            }
            finish(position)
            return
          }
          onUpdate({
            current,
            best,
            message: fluctuating ? text.fluctuating : text.improving,
            state: 'improving',
          })
        }, (error) => {
          if (closed || generation !== id) return
          if (error.code === 1) {
            finish(new LocationAcquisitionError(text.permission, 'permission'))
          } else {
            onUpdate({ best, current, message: text.provider, state: 'improving' })
          }
        }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 })
        if (closed) navigator.geolocation.clearWatch(watcher)
      } catch {
        finish(new LocationAcquisitionError(text.unavailable, 'unavailable'))
      }
    }
    if (feedback === 'concise') {
      restartTimer = setTimeout(() => {
        if (!closed && (!current || Date.now() - current.timestamp >= 5_000)) watch()
      }, 8_000)
      helpTimer = setTimeout(() => {
        if (!closed) onUpdate({ best, current, state: 'improving',
          message: 'Still checking your location. Stay near the workplace and move closer to a window if indoors.' })
      }, 15_000)
    }
    watch()
  })
}

export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const deltaLat = toRadians(b.latitude - a.latitude)
  const deltaLng = toRadians(b.longitude - a.longitude)
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(deltaLng / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)))
}

export type ProximityResult =
  | { ok: true; distanceMeters: number }
  | { ok: false; reason: 'low_accuracy' | 'outside_boundary'; distanceMeters: number }

/**
 * The frontend mirror of the server's geofence rule for preview data.
 * The backend remains authoritative for live attendance acceptance.
 */
export function checkProximity(
  position: DevicePosition,
  workplace: Pick<WorkplaceSummary, 'latitude' | 'longitude' | 'radiusMeters' | 'geofenceEnabled'>,
  minAccuracyMeters: number,
): ProximityResult {
  const distance = distanceMeters(position, workplace)
  if (!Number.isFinite(position.accuracyMeters) || position.accuracyMeters < 0 || !isValidLatitude(position.latitude) || !isValidLongitude(position.longitude) || position.accuracyMeters > minAccuracyMeters) {
    return { ok: false, reason: 'low_accuracy', distanceMeters: distance }
  }
  if (workplace.geofenceEnabled && distance > workplace.radiusMeters) {
    return { ok: false, reason: 'outside_boundary', distanceMeters: distance }
  }
  return { ok: true, distanceMeters: distance }
}

/** Polygon approximating a circle, for drawing a geofence on a map. */
export function circlePolygon(center: Coordinates, radiusMeters: number, points = 64) {
  const ring: [number, number][] = []
  const lat = toRadians(center.latitude)
  const arc = radiusMeters / EARTH_RADIUS_METERS
  for (let index = 0; index < points; index += 1) {
    const bearing = (index / points) * 2 * Math.PI
    const sinLat = Math.sin(lat) * Math.cos(arc) + Math.cos(lat) * Math.sin(arc) * Math.cos(bearing)
    const destLat = Math.asin(Math.max(-1, Math.min(1, sinLat)))
    const deltaLng = Math.atan2(Math.sin(bearing) * Math.sin(arc) * Math.cos(lat),
      Math.cos(arc) - Math.sin(lat) * Math.sin(destLat))
    ring.push([center.longitude + deltaLng * 180 / Math.PI, destLat * 180 / Math.PI])
  }
  ring.push(ring[0])
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] },
  }
}

export function isValidLatitude(value: number) {
  return Number.isFinite(value) && value >= -90 && value <= 90
}

export function isValidLongitude(value: number) {
  return Number.isFinite(value) && value >= -180 && value <= 180
}
