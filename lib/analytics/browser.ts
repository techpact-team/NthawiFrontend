import {
  clarityId, clientCookie, isMarketingPage, isSiteOrigin, measurementId, preferenceCookie, sessionCookie,
} from './config'

export type Choice = 'off' | 'metrics' | 'all'
type Tag = (...args: unknown[]) => void
type Clarity = Tag & { q?: unknown[][] }

declare global {
  interface Window {
    dataLayer?: IArguments[]
    gtag?: Tag
    clarity?: Clarity
  }
}

function cookie(name: string, value: string, seconds: number) {
  document.cookie = `${name}=${value}; Max-Age=${seconds}; Path=/; SameSite=Lax; Secure`
}

export function preference(): Choice | 'ask' | 'disabled' {
  if (!isSiteOrigin(location.origin) || !isMarketingPage(location.pathname)) return 'disabled'
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return 'disabled'
  try {
    const value = document.cookie.split('; ').find(c => c.startsWith(preferenceCookie + '='))?.split('=')[1]
    return value === 'all' || value === 'metrics' || value === 'off' ? value : 'ask'
  } catch {
    return 'disabled'
  }
}

function forgetCookies(names: string[]) {
  for (const name of names) {
    cookie(name, '', 0)
    for (const domain of new Set([location.hostname, 'nthawi.tech'])) {
      document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${domain}; Secure`
    }
  }
}

export function savePreference(choice: Choice) {
  cookie(preferenceCookie, choice, 60 * 60 * 24 * 180)
  if (choice !== 'all') {
    window.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' })
    forgetCookies(['_clck', '_clsk'])
  }
  if (choice === 'off') {
    window.gtag?.('consent', 'update', { analytics_storage: 'denied' })
    cookie(clientCookie, '', 0)
    cookie(sessionCookie, '', 0)
    forgetCookies(['_ga', '_ga_' + measurementId.slice(2)])
  }
  // Other tabs receive the storage event. The cookie remains authoritative.
  try { localStorage.setItem(preferenceCookie, choice) } catch { /* storage may be disabled */ }
}

// Clarity can read the raw address. Skip tags entirely on unexpected links
// (notably tokens, invitations and pasted email addresses).
function safeLanding() {
  const url = new URL(location.href)
  if (!isMarketingPage(url.pathname) || !isSiteOrigin(url.origin)) return false
  if (url.hash && !/^#(how|features|pricing|large-teams|tour|help|content)$/.test(url.hash)) return false
  for (const [key, value] of url.searchParams) {
    if (!/^(ref|utm_source|utm_medium|utm_campaign|utm_content)$/.test(key) ||
        !/^[a-z0-9._-]{1,64}$/i.test(value)) return false
  }
  if (document.referrer) {
    const ref = new URL(document.referrer)
    if (ref.search || ref.hash || (ref.origin === url.origin && !isMarketingPage(ref.pathname))) return false
  }
  return true
}

function loadTag(src: string, nonce?: string) {
  const script = document.createElement('script')
  script.async = true
  script.referrerPolicy = 'no-referrer'
  if (nonce) script.nonce = nonce
  script.src = src
  document.head.appendChild(script)
}

let lastPath = ''
function google(conversions: boolean, nonce?: string) {
  if (window.gtag) return
  const layer = window.dataLayer = window.dataLayer || []
  // gtag.js consumes the arguments object, not a JS array.
  window.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments)
  }
  const tag = window.gtag
  tag('consent', 'default', {
    analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  })
  tag('js', new Date())
  const params = new URLSearchParams(location.search)
  const productHunt = params.get('ref') === 'producthunt' && !params.has('utm_source')
  tag('config', measurementId, {
    // Enhanced measurement already reports navigation between home and pricing.
    allow_google_signals: false, allow_ad_personalization_signals: false,
    ...(productHunt ? { campaign_source: 'producthunt', campaign_medium: 'referral' } : {}),
    page_referrer: document.referrer ? new URL(document.referrer).origin : '',
  })
  if (conversions) {
    // Obtain the GA identifiers from the supported API, never from a login or an employee record.
    tag('get', measurementId, 'client_id', (id: string) => {
      if (/^\d{1,20}\.\d{1,20}$/.test(id) && enabled()) cookie(clientCookie, id, 86400 * 30)
    })
    tag('get', measurementId, 'session_id', (id: number) => {
      if (/^\d{1,15}$/.test(String(id)) && enabled()) cookie(sessionCookie, String(id), 1800)
    })
  }
  loadTag('https://www.googletagmanager.com/gtag/js?id=' + measurementId, nonce)
}

function enabled() {
  const choice = preference()
  return choice === 'metrics' || choice === 'all'
}

function replay(nonce?: string) {
  if (window.clarity) return
  const queue: unknown[][] = []
  const clarity: Clarity = (...args) => { queue.push(args) }
  clarity.q = queue
  window.clarity = clarity
  clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' })
  loadTag('https://www.clarity.ms/tag/' + clarityId, nonce)
}

export function measurePage(conversions: boolean, nonce?: string) {
  if (!enabled() || !safeLanding()) return
  google(conversions, nonce)
  if (preference() === 'all') replay(nonce)
  if (lastPath === location.pathname) return
  lastPath = location.pathname
  if (lastPath === '/pricing') measure('view_pricing')
}

export function measure(event: 'trial_click' | 'view_pricing' | 'tour_play') {
  if (!enabled() || !safeLanding()) return
  window.gtag?.('event', event, { transport_type: 'beacon' })
  if (preference() === 'all') window.clarity?.('event', event)
}
