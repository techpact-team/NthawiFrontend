'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import Image from 'next/image'
import { Crosshair } from 'lucide-react'
import type { Candidate } from './workplace-pin'
import type { GeoJSONSource, Map as WorkplaceMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Workplace, WorkplaceInput } from '@/lib/domain/types'
import { getIssuedPin } from '@/lib/api/ephemeral-pins'
import { MAP_STYLE_URL, SATELLITE_STYLE_URL } from '@/lib/config/map'
import { circlePolygon, isValidLatitude, isValidLongitude } from '@/lib/geo'
import { useApiAction } from '@/lib/api/hooks'
import { Action, Panel } from './work-ui'
import { useShell } from './shell'

type BoundaryPoint = Pick<WorkplaceInput, 'radiusMeters' | 'maxAccuracyMetres'> & {
  latitude: number | null
  longitude: number | null
}
type PickLocation = (latitude: number, longitude: number) => void

export function Boundary({
  point,
  onPick,
  confirmed = true,
  candidate = null,
  candidateRadius = point.radiusMeters,
}: {
  point: BoundaryPoint
  onPick?: PickLocation
  confirmed?: boolean
  candidate?: Candidate | null
  candidateRadius?: number
}) {
  const [show, setShow] = useState(false)
  const [mapFailed, setMapFailed] = useState(false)
  const [satellite, setSatellite] = useState(false)
  const style = satellite ? SATELLITE_STYLE_URL : MAP_STYLE_URL
  const { latitude, longitude } = point
  const hasPin = latitude !== null && longitude !== null
  const mapLink = hasPin
    ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`
    : 'https://www.openstreetmap.org/#map=6/-13.25/34.3'
  function confirmPin(lat: number, lng: number) {
    onPick?.(lat, lng)
    setMapFailed(false)
    setShow(false)
  }
  return (
    <div className="boundary">
      {hasPin && (
        <p>
          <strong>{confirmed ? 'Confirmed pin' : 'Saved pin (not reconfirmed)'} · {point.radiusMeters} m boundary</strong> around {latitude.toFixed(5)},{' '}
          {longitude.toFixed(5)}
          {point.maxAccuracyMetres ? ` · max GPS uncertainty ${point.maxAccuracyMetres} m` : ''}
        </p>
      )}
      {hasPin && !confirmed && (
        <p role="status">
          Location not reconfirmed. This workplace was saved before location provenance was recorded.
          Reconfirm the existing pin before relying on GPS attendance.
        </p>
      )}
      {(style || onPick) && (
        <button
          type="button"
          className="text-link"
          aria-expanded={show}
          onClick={() => {
            setMapFailed(false)
            setShow(!show)
          }}
        >
          {show ? 'Hide map' : onPick ? 'Choose pin on map' : 'View map'}
        </button>
      )}
      {mapFailed && <p role="status">The map couldn’t load.</p>}
      {(!style || mapFailed) && hasPin && (
        <a className="text-link block" target="_blank" rel="noreferrer" href={mapLink}>
          View pin on OpenStreetMap ↗
        </a>
      )}
      {(!style || mapFailed) && (hasPin || candidate) && (
        <CoordinatePreview point={point} confirmed={confirmed} candidate={candidate} candidateRadius={candidateRadius} />
      )}
      {show && SATELLITE_STYLE_URL && MAP_STYLE_URL &&
        <button type="button" className="btn outline" onClick={() => {
          setMapFailed(false)
          setSatellite(!satellite)
        }}>{satellite ? 'Street map' : 'Satellite imagery'}</button>}
      {show && (style && !mapFailed ? (
        <BoundaryMap key={style} style={style} point={point} confirmed={confirmed} candidate={candidate}
          candidateRadius={candidateRadius} onPick={onPick && confirmPin} onFailure={() => setMapFailed(true)} />
      ) : onPick && (
        <SharedMapPin mapLink={mapLink} onPick={confirmPin} />
      ))}
    </div>
  )
}

function SharedMapPin({ mapLink, onPick }: { mapLink: string; onPick: PickLocation }) {
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  function applyLink() {
    const query = new URLSearchParams(link.trim().split('#')[0].split('?')[1])
    const lat = query.get('mlat')?.trim()
    const lng = query.get('mlon')?.trim()
    if (!lat || !lng || !isValidLatitude(Number(lat)) || !isValidLongitude(Number(lng))) {
      setError('Copy the full share link with “Include marker” selected.')
      return
    }
    onPick(Number(lat), Number(lng))
  }
  return (
    <div className="location-picker">
      <p>
        <a className="text-link" href={mapLink} target="_blank" rel="noreferrer">Open OpenStreetMap ↗</a>
        {' and zoom to the workplace. In Share, select “Include marker”, move the marker to the clock-in spot and copy the full link.'}
      </p>
      <label className="field">
        Map pin link
        <input type="text" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} />
      </label>
      {error && <small role="alert">{error}</small>}
      <button className="btn outline" type="button" onClick={applyLink}>Use this pin</button>
    </div>
  )
}

function CoordinatePreview({ point, confirmed, candidate, candidateRadius }: {
  point: BoundaryPoint
  confirmed: boolean
  candidate: Candidate | null
  candidateRadius: number
}) {
  const saved = point.latitude !== null && point.longitude !== null &&
    isValidLatitude(point.latitude) && isValidLongitude(point.longitude)
  const hasCandidate = Boolean(candidate && isValidLatitude(candidate.latitude) && isValidLongitude(candidate.longitude))
  if (!saved && !hasCandidate) return null

  const origin = saved ? { latitude: point.latitude!, longitude: point.longitude! } : candidate!
  const local = (latitude: number, longitude: number) => ({
    x: 6_371_008.8 * Math.cos(origin.latitude * Math.PI / 180) * (longitude - origin.longitude) * Math.PI / 180,
    y: 6_371_008.8 * (latitude - origin.latitude) * Math.PI / 180,
  })
  const savedPosition = saved ? local(point.latitude!, point.longitude!) : null
  const candidatePosition = hasCandidate ? local(candidate!.latitude, candidate!.longitude) : null
  const safeSavedRadius = Math.max(0, Number.isFinite(point.radiusMeters) ? point.radiusMeters : 0)
  const safeCandidateRadius = Math.max(0, Number.isFinite(candidateRadius) ? candidateRadius : 0)
  const uncertaintyMetres = candidate?.locationSource === 'DEVICE_GEOLOCATION' &&
    Number.isFinite(candidate.locationAccuracyMetres) ? Math.max(0, candidate.locationAccuracyMetres) : 0
  const extents = [
    ...(savedPosition ? [
      savedPosition.x - safeSavedRadius, savedPosition.x + safeSavedRadius,
      savedPosition.y - safeSavedRadius, savedPosition.y + safeSavedRadius,
    ] : []),
    ...(candidatePosition ? [
      candidatePosition.x - safeCandidateRadius, candidatePosition.x + safeCandidateRadius,
      candidatePosition.y - safeCandidateRadius, candidatePosition.y + safeCandidateRadius,
      candidatePosition.x - uncertaintyMetres, candidatePosition.x + uncertaintyMetres,
      candidatePosition.y - uncertaintyMetres, candidatePosition.y + uncertaintyMetres,
    ] : []),
  ]
  const xExtents = extents.filter((_, index) => index % 4 < 2)
  const yExtents = extents.filter((_, index) => index % 4 >= 2)
  const minX = Math.min(...xExtents)
  const maxX = Math.max(...xExtents)
  const minY = Math.min(...yExtents)
  const maxY = Math.max(...yExtents)
  const spanX = Math.max(1, maxX - minX)
  const spanY = Math.max(1, maxY - minY)
  const scale = Math.min(256 / spanX, 176 / spanY)
  const offsetX = (320 - spanX * scale) / 2 - minX * scale
  const offsetY = (220 - spanY * scale) / 2 + maxY * scale
  const screen = (position: { x: number; y: number }) => ({
    x: offsetX + position.x * scale,
    y: offsetY - position.y * scale,
  })
  const savedScreen = savedPosition ? screen(savedPosition) : null
  const candidateScreen = candidatePosition ? screen(candidatePosition) : null

  return (
    <div className="coordinate-preview">
      <svg viewBox="0 0 320 220" role="img" aria-label="Coordinate preview of the saved workplace boundary and candidate location">
        {savedScreen && <>
          <circle className="coordinate-preview__saved-area" cx={savedScreen.x} cy={savedScreen.y} r={safeSavedRadius * scale} />
          <circle className="coordinate-preview__saved-point" cx={savedScreen.x} cy={savedScreen.y} r="5" />
        </>}
        {candidateScreen && candidate && <>
          <circle className="coordinate-preview__candidate-area" cx={candidateScreen.x} cy={candidateScreen.y} r={safeCandidateRadius * scale} />
          {uncertaintyMetres > 0 && <circle className="coordinate-preview__uncertainty" cx={candidateScreen.x} cy={candidateScreen.y} r={uncertaintyMetres * scale} />}
          <circle className="coordinate-preview__candidate-point" cx={candidateScreen.x} cy={candidateScreen.y} r="4" />
        </>}
      </svg>
      <p className="caption">
        {saved ? `Green: saved workplace pin${confirmed ? ' and boundary' : ' (not reconfirmed)'}. ` : ''}
        {candidate ? 'Amber: candidate pin and proposed boundary. Blue: device-reported uncertainty.' : ''}
      </p>
    </div>
  )
}

function BoundaryMap({
  point,
  confirmed,
  candidate,
  candidateRadius,
  style,
  onPick,
  onFailure,
}: {
  point: BoundaryPoint
  confirmed: boolean
  candidate: Candidate | null
  candidateRadius: number
  style: string
  onPick?: PickLocation
  onFailure: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<WorkplaceMap | null>(null)
  const [ready, setReady] = useState(false)
  const [deliberatelySelected, setDeliberatelySelected] = useState(false)
  const reportFailure = useEffectEvent(onFailure)
  const { latitude, longitude, radiusMeters } = point
  const drawCircle = useEffectEvent((map: WorkplaceMap) => {
    const features: Extract<Parameters<GeoJSONSource['setData']>[0], { type: 'FeatureCollection' }>['features'] = []
    function plot(lat: number, lng: number, radius: number, kind: string) {
      const safeRadius = Math.max(0, Number.isFinite(radius) ? radius : 0)
      features.push({ type: 'Feature', properties: { kind }, geometry: { type: 'Point', coordinates: [lng, lat] } })
      const polygon = circlePolygon({ latitude: lat, longitude: lng }, safeRadius)
      features.push({ ...polygon, properties: { kind } })
    }
    if (latitude !== null && longitude !== null) plot(latitude, longitude, radiusMeters, 'confirmed')
    if (candidate) {
      plot(candidate.latitude, candidate.longitude, candidateRadius, 'candidate')
      if (candidate.locationSource === 'DEVICE_GEOLOCATION') {
        const uncertainty = circlePolygon(candidate, candidate.locationAccuracyMetres)
        features.push({ ...uncertainty, properties: { kind: 'uncertainty' } })
      }
    }
    map.getSource<GeoJSONSource>('boundary')?.setData({ type: 'FeatureCollection', features })
  })
  const focusLat = candidate?.latitude ?? latitude
  const focusLng = candidate?.longitude ?? longitude
  const initialView = useEffectEvent(() => focusLat !== null && focusLng !== null
    ? { center: [focusLng, focusLat] as [number, number], zoom: 16 }
    : { center: [34.3, -13.25] as [number, number], zoom: 6 })
  useEffect(() => {
    if (!ref.current) return
    let disposed = false,
      map: WorkplaceMap | undefined,
      canvas: HTMLCanvasElement | undefined,
      handleMapKeyDown: ((event: KeyboardEvent) => void) | undefined,
      dragStart: [number, number] | null = null
    const container = ref.current
    import('maplibre-gl')
      .then(({ Map, NavigationControl, setWorkerUrl }) => {
        if (disposed) return
        setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href)
        const view = initialView()
        map = new Map({ container, style, ...view })
        mapRef.current = map
        map.addControl(new NavigationControl())
        canvas = map.getCanvas()
        canvas.setAttribute('aria-label', 'Workplace map. Focus and use arrow keys to move the crosshair.')
        handleMapKeyDown = (event) => {
          if (!disposed && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            setDeliberatelySelected(true)
          }
        }
        canvas.addEventListener('keydown', handleMapKeyDown)
        map.on('dragstart', () => {
          const centre = map?.getCenter()
          dragStart = centre ? [centre.lng, centre.lat] : null
        })
        map.on('dragend', () => {
          if (disposed) return
          const centre = map?.getCenter()
          if (centre && dragStart &&
            (Math.abs(centre.lng - dragStart[0]) > 1e-7 || Math.abs(centre.lat - dragStart[1]) > 1e-7)) {
            setDeliberatelySelected(true)
          }
          dragStart = null
        })
        map.on('click', (event) => {
          if (disposed) return
          map?.jumpTo({ center: event.lngLat })
          setDeliberatelySelected(true)
        })
        map.on('error', () => {
          if (!disposed) reportFailure()
        })
        map.on('load', () => {
          if (!map || disposed) return
          map.addSource('boundary', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          })
          map.addLayer({
            id: 'boundary',
            type: 'fill',
            source: 'boundary',
            paint: {
              'fill-color': '#0f6b47',
              'fill-opacity': 0.15,
            },
            filter: ['all', ['==', '$type', 'Polygon'], ['==', 'kind', 'confirmed']],
          })
          map.addLayer({
            id: 'candidate-boundary', source: 'boundary', type: 'line',
            filter: ['all', ['==', '$type', 'Polygon'], ['==', 'kind', 'candidate']],
            paint: { 'line-color': '#986000', 'line-width': 2, 'line-dasharray': [3, 2] },
          })
          map.addLayer({
            id: 'uncertainty', source: 'boundary', type: 'fill', filter: ['==', 'kind', 'uncertainty'],
            paint: { 'fill-color': '#24658b', 'fill-opacity': 0.25, 'fill-outline-color': '#204762' },
          })
          map.addLayer({
            id: 'pins', source: 'boundary', type: 'circle', filter: ['==', '$type', 'Point'],
            paint: { 'circle-color': ['match', ['get', 'kind'], 'confirmed', '#0f6b47', '#986000'],
              'circle-radius': ['match', ['get', 'kind'], 'confirmed', 8, 5], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 },
          })
          drawCircle(map)
          setReady(true)
        })
      })
      .catch(() => {
        if (!disposed) reportFailure()
      })
    return () => {
      disposed = true
      mapRef.current = null
      dragStart = null
      if (canvas && handleMapKeyDown) canvas.removeEventListener('keydown', handleMapKeyDown)
      map?.remove()
    }
  }, [style])
  useEffect(() => {
    if (ready && mapRef.current) drawCircle(mapRef.current)
  }, [ready, radiusMeters, longitude, latitude, candidate, candidateRadius])
  return (
    <>
      {onPick && <p>Zoom in, then tap the clock-in spot or pan with the arrow keys to place the crosshair.</p>}
      <p className="caption">{confirmed
        ? 'Green: confirmed pin and boundary.'
        : 'Green: saved pin and boundary (not reconfirmed).'} Amber: candidate pin and proposed boundary.
        Blue: device-reported uncertainty.</p>
      {candidate && <button type="button" className="text-link" onClick={() => {
        setDeliberatelySelected(false)
        mapRef.current?.jumpTo({ center: [candidate.longitude, candidate.latitude], zoom: 16 })
      }}>Centre on candidate</button>}
      <div className="map">
        <div ref={ref} className="map" aria-label="Workplace geofence map" />
        {onPick && <Crosshair className="map-crosshair" aria-hidden="true" />}
      </div>
      {onPick && (
        <button
          type="button"
          className="btn outline"
          disabled={!ready || !deliberatelySelected}
          onClick={() => {
            const centre = mapRef.current?.getCenter().wrap()
            if (centre) onPick(centre.lat, centre.lng)
          }}
        >
          Use this pin
        </button>
      )}
    </>
  )
}
function RevealPin({ id, version }: { id: string; version: string }) {
  const { slug } = useShell()
  const { run, pending } = useApiAction()
  const [result, setResult] = useState<{ pin: string | null } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!result?.pin) return
    const hide = () => setResult(null)
    const timer = setTimeout(hide, 60_000)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [result])
  if (result?.pin) return <div className="row">
    <p>Current PIN: <strong>{result.pin}</strong></p>
    <button type="button" className="btn outline" onClick={() => setResult(null)}>Hide PIN</button>
  </div>
  if (result) return <p role="status">This older PIN still works. Its digits cannot be displayed. If you lost it, regenerate only the PIN once to make future viewing available.</p>
  return <form className="pin-reveal" onSubmit={async event => {
    event.preventDefault()
    const form = event.currentTarget
    const password = String(new FormData(form).get('password'))
    form.reset()
    setError('')
    const reply = await run(api => api.revealWorkplacePin(slug, id, password), {
      onError: error => setError(error instanceof Error && 'status' in error && error.status === 403
        ? 'Check your account password and owner access.' : 'Unable to show the PIN. Try again later.'),
    })
    if (reply.ok) {
      if (reply.data.updatedAt !== version) setError('Credentials changed. Refresh the workplace before continuing.')
      else setResult(reply.data)
    }
  }}>
    <p>Workplace PIN is hidden after creation. Confirm your account password to view the same PIN for one minute.</p>
    <label className="field">Account password<input type="password" name="password" autoComplete="current-password" required maxLength={128} /></label>
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="btn outline" disabled={pending}>{pending ? 'Checking…' : 'Show PIN'}</button>
  </form>
}

export function Poster({ workplace: w }: { workplace: Workplace }) {
  const { slug } = useShell(),
    [image, setImage] = useState(''),
    [failed, setFailed] = useState(false)
  const token = w.credentials?.qrToken
  useEffect(() => {
    let active = true
    if (token)
      import('qrcode')
        .then((qr) => qr.toDataURL(token, { width: 480, margin: 4 }))
        .then((uri) => {
          if (active) setImage(uri)
        })
        .catch(() => {
          if (active) setFailed(true)
        })
    return () => {
      active = false
    }
  }, [token])
  if (!w.credentials) return null
  const visiblePin = getIssuedPin(w.id, w.credentials.updatedAt) ?? w.credentials.pin
  return (
    <Panel title="Workplace credentials">
      <p>The QR code and PIN have no automatic expiry. Use the same codes until you replace them, delete the workplace or deactivate the last owner account.</p>
      <div className="poster" data-poster>
        <b>Nthawi / Time clock</b>
        <h2>{w.name}</h2>
        {image ? (
          <Image
            unoptimized
            src={image}
            alt={`Workplace QR code for ${w.name}`}
            width={240}
            height={240}
          />
        ) : (
          <p>{failed ? 'Cannot generate this code.' : 'Preparing code…'}</p>
        )}
        <p>
          Open Nthawi, choose your attendance action and scan this code. Allow location access to
          confirm your workplace.
        </p>
      </div>
      <div className="row">
        {image && (
          <>
            <a href={image} download={`${w.id}-workplace.png`} className="btn outline">
              Download QR
            </a>
            <button className="btn outline" onClick={() => window.print()}>
              Print poster
            </button>
          </>
        )}
        <Action
          label="Regenerate QR"
          confirm="The printed code will stop working. Replace all workplace posters after continuing."
          submit={(api) => api.regenerateWorkplaceCredential(slug, w.id, 'qr')}
          refresh={['workplaces']}
        />
      </div>
      <details>
        <summary>Manage workplace PIN</summary>
        {visiblePin ? (
          <>
            <p>
              Current PIN: <strong>{visiblePin}</strong>
            </p>
            <p className="caption">
              You can view this PIN again with your account password.
            </p>
          </>
        ) : (
          <RevealPin key={w.credentials.updatedAt} id={w.id} version={w.credentials.updatedAt} />
        )}
        <div className="row">
          <Action
            label="Regenerate PIN"
            confirm="Replace the existing PIN? Employees will need the new one."
            refresh={['workplaces']}
            submit={(api) => api.regenerateWorkplaceCredential(slug, w.id, 'pin')}
          />
          <Action
            label="Regenerate QR and PIN"
            confirm="Replace both the printed QR poster and the 5-digit workplace PIN?"
            refresh={['workplaces']}
            submit={(api) => api.regenerateWorkplaceCredential(slug, w.id, 'both')}
          />
        </div>
      </details>
    </Panel>
  )
}
