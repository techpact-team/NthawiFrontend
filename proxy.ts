import { NextResponse, type NextRequest } from 'next/server'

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
  return NextResponse.next()
}

export const config = { matcher: ['/((?!api/|_next/|[^/]+\\.[^/]+$).*)'] }
