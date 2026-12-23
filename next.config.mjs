import './scripts/prepare-tutorial.mjs'

// Same rules as lib/security/csp.ts without a nonce; inline styles are the one documented exception.
const staticCsp = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'",
  "frame-src 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Playwright can use a separate output directory without competing with an open dev server.
  output: 'standalone',
  distDir: process.env.NTHAWI_NEXT_DIST_DIR ?? '.next',
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // The employee app needs the camera (QR scan) and location (workplace check).
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), geolocation=(self), microphone=()',
          },
        ],
      },
      {
        // Static offline pages carry no nonce: external scripts only, no inline code.
        // Server-rendered pages get a nonce-based policy from proxy.ts (lib/security/csp.ts).
        source: '/:page(offline|offline-attendance).html',
        headers: [{ key: process.env.NTHAWI_CSP_MODE === 'report-only' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy', value: staticCsp }],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ]
  },
}

export default nextConfig
