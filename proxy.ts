import { isMarketingPage } from './lib/analytics/config'
import { NextResponse, type NextRequest } from 'next/server'
import { contentSecurityPolicy, cspHeaderName, mapOrigins } from './lib/security/csp'

// Each virtual host has its own frontend process. Never select an audience from
// a forwarded header or a browser parameter.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const admin = process.env.NTHAWI_APP_AREA === 'admin'
  const preview = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_NTHAWI_DATA_MODE === 'demo'
  if (admin && (path === '/' || path === '/sign-in')) {
    const destination = request.nextUrl.clone()
    destination.pathname = '/admin/sign-in'
    return NextResponse.redirect(destination)
  }
  if ((admin && !path.startsWith('/admin/') && !path.startsWith('/platform/')) ||
      (!admin && (path.startsWith('/admin/') || (!preview && path.startsWith('/platform/'))))) {
    return new NextResponse('Not Found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }
  // A fresh nonce per document request; Next.js reads it from the request's
  // policy header and applies it to its scripts.
  const nonce = btoa(crypto.randomUUID())
  const policy = contentSecurityPolicy({
    nonce,
    development: process.env.NODE_ENV === 'development',
    https: request.nextUrl.protocol === 'https:',
    maps: mapOrigins(),
    marketing: !admin && isMarketingPage(path),
  })
  const header = cspHeaderName()
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set(header, policy)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set(header, policy)
  return response
}

export const config = { matcher: ['/((?!api/|_next/|[^/]+\\.[^/]+$).*)'] }
