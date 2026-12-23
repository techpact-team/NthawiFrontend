// Public tag identifiers. Neither value is a Measurement Protocol secret.
export const measurementId = 'G-5N89SR3HTG'
export const clarityId = 'zxlw5w68q1'
export const preferenceCookie = '__Host-nthawi-analytics-v1'
export const clientCookie = '__Host-nthawi-ga-client'
export const sessionCookie = '__Host-nthawi-ga-session'

export function isMarketingPage(path: string) {
  return path === '/' || path === '/pricing'
}

export function isSiteOrigin(origin: string) {
  return origin === 'https://nthawi.tech' || origin === 'https://www.nthawi.tech'
}
