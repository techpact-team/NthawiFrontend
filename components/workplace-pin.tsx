'use client'

import { useEffect, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { usePrecisionLocation } from '@/hooks/use-precision-location'
import { GEOFENCE } from '@/lib/config/map'
import type { LocationEvidence, Workplace } from '@/lib/domain/types'
import {
  isLocationTimestampWithinBackendWindow,
  isValidLatitude,
  isValidLongitude,
  locationQuality,
  WORKPLACE_ACQUISITION_MS,
} from '@/lib/geo'
import { Boundary } from './workplace-location'
import { LocationHelp } from './location-help'
import type { FormControls } from './work-ui'

export type Candidate = { latitude: number; longitude: number } & LocationEvidence
export type ConfirmedPin = Candidate & { radiusMeters: number; maxAccuracyMetres: number }

function devicePin(reading: GeolocationPosition): Candidate {
  return {
    latitude: reading.coords.latitude,
    longitude: reading.coords.longitude,
    locationSource: 'DEVICE_GEOLOCATION',
    locationAccuracyMetres: reading.coords.accuracy,
    locationCapturedAt: new Date(reading.timestamp).toISOString(),
  }
}

export function pinIssue(pin: ConfirmedPin) {
  if (!isValidLatitude(pin.latitude) || !isValidLongitude(pin.longitude) ||
      (pin.latitude === 0 && pin.longitude === 0)) return 'Choose the actual workplace location.'
  if (pin.locationSource === 'DEVICE_GEOLOCATION') {
    if (!isLocationTimestampWithinBackendWindow(Date.parse(pin.locationCapturedAt))) {
      return 'The device reading is outside the API time window. Detect it again and check the device clock.'
    }
    if (pin.locationAccuracyMetres > Math.min(pin.radiusMeters, pin.maxAccuracyMetres)) {
      return 'Location accuracy is insufficient for this boundary. Retry outdoors or choose the spot manually.'
    }
  }
}

function AcquisitionProgress() {
  const [start] = useState(Date.now)
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [start])
  return <label>Acquisition time: {seconds} / 40 s <progress value={seconds} max={40} /></label>
}

export function WorkplaceLocationPicker({
  form,
  workplace,
  candidate,
  confirmed,
  message,
  onCandidate,
  onConfirm,
  onMessage,
}: {
  form: FormControls
  workplace?: Workplace
  candidate: Candidate | null
  confirmed: ConfirmedPin | null
  message: string
  onCandidate: (candidate: Candidate | null) => void
  onConfirm: (pin: ConfirmedPin | null) => void
  onMessage: (message: string) => void
}) {
  const [radius, uncertainty] = useWatch({ control: form.control, name: ['radiusMeters', 'maxAccuracyMetres'] })
  const radiusMeters = Number(radius ?? workplace?.radiusMeters ?? GEOFENCE.defaultRadius)
  const maxAccuracyMetres = Number(uncertainty || workplace?.maxAccuracyMetres || 50)
  const location = usePrecisionLocation()
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [attempted, setAttempted] = useState(false)
  const saved = workplace
  const savedIsConfirmed = Boolean(workplace?.locationSource)
  const preview = location.progress?.best ? devicePin(location.progress.best) : candidate
  const pin = candidate && { ...candidate, radiusMeters, maxAccuracyMetres }
  const issue = pin && pinIssue(pin)
  const isConfirmed = Boolean(
    confirmed &&
    candidate &&
    confirmed.radiusMeters === radiusMeters &&
    confirmed.maxAccuracyMetres === maxAccuracyMetres,
  )
  const statusMessage = location.progress
    ? location.progress.message
    : confirmed && !isConfirmed
      ? 'Boundary rules changed. Confirm workplace location again before saving.'
      : message

  async function detect() {
    setAttempted(true)
    onConfirm(null)
    onCandidate(null)
    onMessage('')
    try {
      const reading = await location.capture({
        duration: WORKPLACE_ACQUISITION_MS,
        target: Math.min(radiusMeters, maxAccuracyMetres),
      })
      onCandidate(devicePin(reading))
      onMessage('Acquisition finished. Review the candidate before confirming.')
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Unable to obtain a reliable location.')
    }
  }
  function manual(latitude: number, longitude: number) {
    onConfirm(null)
    onCandidate({ latitude, longitude, locationSource: 'MANUAL_MAP' })
    onMessage('Review the manual location before confirming.')
  }
  return (
    <div className="location-picker">
      <p>Stand where employees clock in. The device will try to improve its estimate for up to 40 seconds.</p>
      <div className="row">
        <button type="button" className="btn outline" disabled={!!location.progress} onClick={detect}>
          {attempted ? 'Retry precise location' : 'Detect precise location'}
        </button>
        {location.progress && <button type="button" className="text-link" onClick={location.cancel}>Cancel location</button>}
      </div>
      <p role="status">{statusMessage}</p>
      {location.progress && <>
        <AcquisitionProgress />
        {location.progress.current && <p>Current uncertainty: ±{location.progress.current.coords.accuracy} m</p>}
      </>}
      <details><summary>Set location using a smartphone</summary>
        <p>At the workplace, open this Nthawi site on your phone, sign in as an owner of the same organisation,
          and open First workplace or Edit workplace. Detect, confirm and save on that phone, then refresh this screen.</p>
      </details>
      <LocationHelp code={location.progress?.state === 'error' ? location.progress.code : null} />
      <Boundary
        point={{ latitude: saved?.latitude ?? null, longitude: saved?.longitude ?? null,
          radiusMeters: saved?.radiusMeters ?? radiusMeters, maxAccuracyMetres: saved?.maxAccuracyMetres }}
        confirmed={savedIsConfirmed}
        candidate={preview} candidateRadius={radiusMeters} onPick={location.progress ? undefined : manual}
      />
      <details><summary>Enter coordinates manually</summary>
        <div className="group-fields">
          <label className="field">Latitude<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} /></label>
          <label className="field">Longitude<input type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} /></label>
        </div>
        <button type="button" className="text-link" disabled={!!location.progress} onClick={() => {
          if (!lat || !lng || !isValidLatitude(Number(lat)) || !isValidLongitude(Number(lng))) {
            onMessage('Enter a valid latitude and longitude.')
          } else manual(Number(lat), Number(lng))
        }}>Review coordinates</button>
      </details>
      {preview && <section className="boundary" aria-label="Location candidate">
        <strong>{location.progress ? 'Best recent reading' : 'Candidate location'}</strong>
        <p>Latitude: {preview.latitude} · Longitude: {preview.longitude}</p>
        <p>Source: {preview.locationSource === 'MANUAL_MAP' ? 'Manual map or coordinates' : 'Device geolocation'}</p>
        {preview.locationSource === 'DEVICE_GEOLOCATION' &&
          <p>Reported uncertainty: ±{preview.locationAccuracyMetres} m · {locationQuality(preview.locationAccuracyMetres)}</p>}
        <p>Boundary radius: {radiusMeters} m · Maximum attendance uncertainty: {maxAccuracyMetres} m</p>
        {issue && <p>{issue}</p>}
        <div className="row">
          <button type="button" className="btn outline" disabled={!pin || !!issue || !!location.progress} onClick={() => {
            if (!pin) return
            const problem = pinIssue(pin)
            if (problem) return onMessage(problem)
            onConfirm(pin)
            onMessage('Location confirmed for this form. Save the workplace to apply it.')
          }}>Confirm workplace location</button>
          {saved && candidate && !location.progress && (
            <button type="button" className="text-link" onClick={() => {
              onConfirm(null)
              onCandidate(null)
              onMessage('Keeping the previously saved workplace location.')
            }}>Keep saved pin</button>
          )}
        </div>
      </section>}
      {saved && !candidate && !location.progress &&
        <button type="button" className="text-link" onClick={() => manual(saved.latitude, saved.longitude)}>
          {saved.locationSource ? 'Review existing pin for a boundary change' : 'Reconfirm existing location'}
        </button>}
      {!saved && <small>No confirmed workplace pin yet.</small>}
      {saved && <small>Only the confirmed pin is saved. Source: {saved.locationSource === 'DEVICE_GEOLOCATION'
        ? `Device geolocation (±${saved.locationAccuracyMetres} m)`
        : saved.locationSource === 'MANUAL_MAP' ? 'Manual map or coordinates' : 'Location not reconfirmed'}.</small>}
    </div>
  )
}
