import type { NextRequest } from 'next/server'
import { clientCookie, isSiteOrigin, measurementId, preferenceCookie, sessionCookie } from './config'

// Keep analytics identifiers out of the authenticated upstream service.
export function applicationCookies(header: string) {
  return header.split(/;\s*/).filter(pair => {
    const name = pair.split('=', 1)[0]
    return ![preferenceCookie, clientCookie, sessionCookie, '_ga', '_clck', '_clsk'].includes(name) &&
      !name.startsWith('_ga_')
  }).join('; ')
}

// Whitelist confirmed outcomes only. /auth/register deliberately accepts requests
// even when an address is ineligible, so it is not evidence of a new account.
export function conversion(request: NextRequest, resource: string, status: number) {
  if (request.method !== 'POST' || !isSiteOrigin(request.headers.get('origin') ?? '') ||
      request.headers.get('sec-gpc') === '1') return
  const name = resource === 'auth/verify-email' && status === 204 ? 'sign_up' :
    /^organisations\/[^/]+\/workplaces$/.test(resource) && status === 201 ? 'workplace_created' : null
  if (!name) return
  const choice = request.cookies.get(preferenceCookie)?.value
  if (choice !== 'metrics' && choice !== 'all') return
  const id = request.cookies.get(clientCookie)?.value
  if (!id || !/^\d{1,20}\.\d{1,20}$/.test(id)) return
  const session = request.cookies.get(sessionCookie)?.value
  return {
    client_id: id,
    consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
    events: [{
      name,
      params: {
        ...(session && /^[1-9]\d{0,14}$/.test(session) ? { session_id: Number(session) } : {}),
        ...(name === 'sign_up' ? { method: 'email' } : {}),
        engagement_time_msec: 1,
      },
    }],
  }
}

export async function sendConversion(payload: NonNullable<ReturnType<typeof conversion>>, secret: string) {
  const url = new URL('https://www.google-analytics.com/mp/collect')
  url.searchParams.set('measurement_id', measurementId)
  url.searchParams.set('api_secret', secret)
  try {
    await fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(3000),
    })
  } catch {
    // Best effort. Never log a URL containing the secret or retry a conversion.
  }
}
