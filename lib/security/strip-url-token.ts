/**
 * Remove a one-time link token from the address bar once the page has read it,
 * so it does not linger in history, logs or Referer headers.
 *
 * Uses the native History API, which the app router observes, rather than
 * `router.replace`: a router navigation re-renders the dynamic page on the
 * server and replaces the streamed metadata while the user is mid-flow, which
 * duplicated the document `<title>` and raced accessibility checks.
 */
export function stripUrlToken() {
  if (!new URLSearchParams(window.location.search).has('token')) return
  window.history.replaceState(null, '', window.location.pathname)
}
