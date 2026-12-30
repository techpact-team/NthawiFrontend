import { after, type NextRequest } from 'next/server'
import { applicationCookies, conversion, sendConversion } from '@/lib/analytics/conversions'
import { CLIENT_REVISION } from '@/lib/api/revision'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const UPSTREAM_TIMEOUT_MS = 25_000
const MAX_REQUEST_BYTES = 64 * 1024

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'cookie',
  'origin',
  'user-agent',
  'idempotency-key',
  'x-nthawi-request',
  'x-nthawi-client',
  'x-worksure-request',
] as const

const FORWARDED_RESPONSE_HEADERS = [
  'content-disposition',
  'content-type',
  'retry-after',
  'x-request-id',
] as const

const SAFE_SEGMENT = /^[A-Za-z0-9._~-]+$/

const ALLOWED_ROUTE_PATTERNS: readonly RegExp[] = [
  /^health\/(live|ready)$/,
  // Exact Copilot operations; authentication and the pilot allowlist remain in the API.
  /^copilot\/(status|message|confirm|cancel)$/,
  /^plans$/,
  /^auth\/(register|login|me|renew|logout|deactivate|forgot-password|reset-password|verify-email|invitation|accept-invitation)$/,
  /^organisations$/,
  /^organisations\/[^/]+$/,
  /^organisations\/[^/]+\/(onboarding|audit-logs|workplaces|employees|schedules|attendance|attendance-attempts|corrections|subscription|payments|notifications|exports)$/,
  /^organisations\/[^/]+\/workplaces\/[^/]+$/,
  /^organisations\/[^/]+\/workplaces\/[^/]+\/reveal-pin$/,
  /^organisations\/[^/]+\/workplaces\/[^/]+\/credentials\/(qr|pin|both)$/,
  /^organisations\/[^/]+\/employees\/[^/]+$/,
  /^organisations\/[^/]+\/employees\/[^/]+\/(status|invitation|activation-link)$/,
  /^organisations\/[^/]+\/schedules\/[^/]+$/,
  /^organisations\/[^/]+\/attendance\/(attempts|live|records)$/,
  /^organisations\/[^/]+\/attendance\/attempts\/[^/]+$/,
  /^organisations\/[^/]+\/attendance\/attempts\/by-request\/[^/]+$/,
  /^organisations\/[^/]+\/attendance\/me\/(today|history)$/,
  /^organisations\/[^/]+\/timesheets$/,
  /^organisations\/[^/]+\/corrections\/me$/,
  /^organisations\/[^/]+\/corrections\/[^/]+\/review$/,
  /^organisations\/[^/]+\/dashboard\/(summary|analytics)$/,
  /^organisations\/[^/]+\/reports\/(attendance|punctuality|working-hours|export)$/,
  /^organisations\/[^/]+\/notifications\/read$/,
  /^organisations\/[^/]+\/exports\/[^/]+$/,
  /^platform\/(organisations|payments|health|admins|audit-logs)$/,
  /^platform\/mail\/status$/,
  /^platform\/admins\/invitations$/,
  /^platform\/admins\/invitations\/[^/]+$/,
  /^platform\/admins\/invitations\/[^/]+\/resend$/,
  /^platform\/admins\/[^/]+\/(status|revoke-sessions)$/,
  /^platform\/auth\/(login|me|logout|forgot-password|reset-password)$/,
  /^platform\/auth\/invitations\/(preview|enrol|activate)$/,
  /^organisations\/[^/]+\/attendance\/security\/(policy|status|me|credentials|registration|registration\/options|registration\/automatic|check-in\/start|assertion\/options|indicators|replacement-requests)$/,
  /^organisations\/[^/]+\/attendance\/security\/credentials\/[^/]+\/review$/,
  /^organisations\/[^/]+\/attendance\/security\/employees\/[^/]+\/registration-code$/,
  /^organisations\/[^/]+\/attendance\/security\/managers\/[^/]+$/,
  /^platform\/organisations\/[^/]+$/,
  /^platform\/payments\/[^/]+\/review$/,
]

function errorResponse(status: number, code: string, message: string) {
  return Response.json(
    { success: false, error: { code, message }, message },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  )
}

function parseUpstreamOrigin(): URL | null {
  const raw = process.env.NTHAWI_API_ORIGIN?.trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      return null
    }
    return url
  } catch {
    return null
  }
}

function validateAndEncodePath(segments: string[]): string | null {
  if (!Array.isArray(segments) || segments.length === 0) return null
  const decodedSegments: string[] = []
  const encodedSegments: string[] = []
  for (const segment of segments) {
    if (
      !segment ||
      segment === '.' ||
      segment === '..' ||
      segment.includes('..') ||
      !SAFE_SEGMENT.test(segment)
    ) {
      return null
    }
    decodedSegments.push(segment)
    encodedSegments.push(encodeURIComponent(segment))
  }
  const routeKey = decodedSegments.join('/')
  if (!ALLOWED_ROUTE_PATTERNS.some((pattern) => pattern.test(routeKey))) {
    return null
  }
  return `/api/v1/${encodedSegments.join('/')}`
}

async function handleProxy(
  request: NextRequest,
  context: RouteContext<'/api/v1/[...path]'>,
) {
  const originUrl = parseUpstreamOrigin()
  if (!originUrl) {
    return errorResponse(503, 'UNAVAILABLE', 'The service is temporarily unavailable.')
  }

  const parsedRequestUrl = new URL(request.url)
  const rawPathname = parsedRequestUrl.pathname
  if (
    rawPathname.includes('..') ||
    rawPathname.includes('//') ||
    /%2e|%5c/i.test(rawPathname)
  ) {
    return errorResponse(404, 'NOT_FOUND', 'This resource was not found.')
  }

  const { path } = await context.params
  const admin = process.env.NTHAWI_APP_AREA === 'admin'
  const resource = path.join('/')
  if (admin
    ? !(path[0] === 'platform' || resource === 'plans')
    : path[0] === 'platform') {
    return errorResponse(404, 'NOT_FOUND', 'This resource was not found.')
  }
  const upstreamPath = validateAndEncodePath(path)
  if (!upstreamPath) {
    return errorResponse(404, 'NOT_FOUND', 'This resource was not found.')
  }

  const upstreamUrl = new URL(`${upstreamPath}${parsedRequestUrl.search}`, originUrl)
  if (upstreamUrl.origin !== originUrl.origin || !upstreamUrl.pathname.startsWith('/api/v1/')) {
    return errorResponse(404, 'NOT_FOUND', 'This resource was not found.')
  }

  const headers = new Headers()
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name)
    if (value !== null) headers.set(name, name === 'cookie' ? applicationCookies(value) : value)
  }
  if (admin && path[0] === 'platform') {
    const configured = process.env.NTHAWI_ADMIN_ORIGIN
    const supplied = request.headers.get('origin')
    if (!configured || (supplied ? supplied !== configured :
      request.method !== 'GET' || request.headers.get('sec-fetch-site') === 'cross-site')) {
      return errorResponse(403, 'FORBIDDEN', 'Access is restricted.')
    }
    headers.set('origin', configured)
  }

  let body: ArrayBuffer | undefined
  if (!['GET', 'HEAD'].includes(request.method)) {
    if (!resource.endsWith('auth/logout') && request.headers.get('x-nthawi-client') !== CLIENT_REVISION) {
      return errorResponse(409, 'CONFLICT', 'Refresh Nthawi before submitting this change.')
    }
    const declaredLength = Number(request.headers.get('content-length') ?? '0')
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
      return errorResponse(413, 'TOO_LARGE', 'The request is too large.')
    }
    const buffer = await request.arrayBuffer()
    if (buffer.byteLength > MAX_REQUEST_BYTES) {
      return errorResponse(413, 'TOO_LARGE', 'The request is too large.')
    }
    if (buffer.byteLength > 0) body = buffer
  }
  if (resource.endsWith('auth/login') && request.method === 'POST') {
    try {
      const input = JSON.parse(new TextDecoder().decode(body))
      if (admin ? !/^\d{6}$/.test(input.otp ?? '') : 'otp' in input)
        return errorResponse(401, 'UNAUTHENTICATED', 'Sign-in failed.')
    } catch {
      return errorResponse(400, 'INVALID_INPUT', 'Check the supplied information.')
    }
  }

  const controller = new AbortController()
  const onAbort = () => controller.abort(request.signal.reason)
  if (request.signal.aborted) onAbort()
  else request.signal.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: controller.signal,
    })

    if (upstream.status >= 300 && upstream.status < 400) {
      return errorResponse(503, 'UNAVAILABLE', 'The service is temporarily unavailable.')
    }

    const responseHeaders = new Headers()
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name)
      if (value !== null) responseHeaders.set(name, value)
    }
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append('set-cookie', cookie)
    }
    responseHeaders.set('Cache-Control', 'no-store')
    responseHeaders.set('Pragma', 'no-cache')
    responseHeaders.set('X-Content-Type-Options', 'nosniff')

    const secret = process.env.NTHAWI_GA4_API_SECRET
    if (secret && !admin && upstream.ok) {
      const event = conversion(request, resource, upstream.status)
      if (event) after(() => sendConversion(event, secret))
    }

    if (upstream.status === 204 || upstream.status === 205 || upstream.status === 304) {
      return new Response(null, { status: upstream.status, headers: responseHeaders })
    }

    const payload = await upstream.arrayBuffer()
    if (upstream.ok && (resource === 'auth/login' || (resource === 'auth/me' && request.method === 'GET'))) {
      const session = JSON.parse(new TextDecoder().decode(payload))
      if ('platformAdmin' in session && session.platformAdmin !== admin) return errorResponse(403, 'FORBIDDEN', 'Access is restricted.')
    }
    return new Response(payload.byteLength > 0 ? payload : null, {
      status: upstream.status,
      headers: responseHeaders,
    })
  } catch {
    return errorResponse(503, 'UNAVAILABLE', 'The service is temporarily unavailable.')
  } finally {
    clearTimeout(timer)
    request.signal.removeEventListener('abort', onAbort)
  }
}

export async function GET(request: NextRequest, context: RouteContext<'/api/v1/[...path]'>) {
  return handleProxy(request, context)
}

export async function POST(request: NextRequest, context: RouteContext<'/api/v1/[...path]'>) {
  return handleProxy(request, context)
}

export async function PUT(request: NextRequest, context: RouteContext<'/api/v1/[...path]'>) {
  return handleProxy(request, context)
}

export async function PATCH(request: NextRequest, context: RouteContext<'/api/v1/[...path]'>) {
  return handleProxy(request, context)
}

export async function DELETE(request: NextRequest, context: RouteContext<'/api/v1/[...path]'>) {
  return handleProxy(request, context)
}
