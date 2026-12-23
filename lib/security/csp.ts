/**
 * Content Security Policy for server-rendered pages, applied by proxy.ts.
 *
 * Scripts: a per-request nonce with 'strict-dynamic'. Next.js attaches the
 * nonce to its own scripts; scripts those load (route chunks, analytics) are
 * trusted transitively. No 'unsafe-inline' and, outside `next dev`, no
 * 'unsafe-eval' for scripts.
 *
 * Documented exception: style-src allows 'unsafe-inline'. React style
 * attributes, MapLibre, Recharts and the chart theme <style> need it, and a
 * nonce cannot cover style attributes. Styles cannot execute code.
 */
const DEVELOPMENT_MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'

function origin(url: string | undefined) {
  if (!url?.trim()) return null
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'https:' ? parsed.origin : null
  } catch {
    return null
  }
}

/**
 * Map hosts: the configured style URLs, plus NTHAWI_CSP_MAP_ORIGINS (comma
 * separated https origins) for tile hosts a style references elsewhere.
 */
export function mapOrigins(env: {
  mapStyle?: string
  satelliteStyle?: string
  extra?: string
  development?: boolean
} = {
  // Direct references: Next.js inlines NEXT_PUBLIC_* values only when written this way.
  mapStyle: process.env.NEXT_PUBLIC_MAP_STYLE_URL,
  satelliteStyle: process.env.NEXT_PUBLIC_SATELLITE_STYLE_URL,
  extra: process.env.NTHAWI_CSP_MAP_ORIGINS,
  development: process.env.NODE_ENV === 'development',
}) {
  const listed = (env.extra ?? '').split(',').map(value => origin(value))
  const styles = [
    origin(env.mapStyle),
    origin(env.satelliteStyle),
    env.development ? origin(DEVELOPMENT_MAP_STYLE) : null,
  ]
  return [...new Set([...styles, ...listed].filter((value): value is string => Boolean(value)))]
}

export function contentSecurityPolicy({ nonce, development, https, maps, marketing = false }: {
  nonce: string
  development: boolean
  https: boolean
  maps: string[]
  marketing?: boolean
}) {
  // Dynamically loaded tags inherit the script nonce. Never grant the
  // collection endpoints to credentials, workspaces or offline documents.
  const analytics = marketing
    ? ' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.clarity.ms https://c.bing.com'
    : ''
  const hosts = maps.length ? ` ${maps.join(' ')}` : ''
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${hosts}${analytics}`,
    "font-src 'self'",
    `connect-src 'self'${hosts}${analytics}`,
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ')
}

/** NTHAWI_CSP_MODE=report-only sends the policy without enforcing it (rollback switch). */
export function cspHeaderName(env: Record<string, string | undefined> = process.env) {
  return env.NTHAWI_CSP_MODE === 'report-only' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy'
}
