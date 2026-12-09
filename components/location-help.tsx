import type { LocationErrorCode } from '@/lib/geo'

const guidanceByCode: Partial<Record<LocationErrorCode, string>> = {
  permission: 'Allow precise location access for this browser in your device settings, then retry.',
  accuracy: 'Step into an open area with a clear sky view and enable high-accuracy location, then retry.',
  unavailable: 'Turn on device location services, use HTTPS or localhost, and retry.',
}

export function LocationHelp({ code }: { code?: LocationErrorCode | null }) {
  const guidance = code ? guidanceByCode[code] : undefined
  if (!guidance) return null
  return <p className="caption">{guidance}</p>
}
