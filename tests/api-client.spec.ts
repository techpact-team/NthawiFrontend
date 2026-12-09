import { expect, test } from '@playwright/test'
import type { NextRequest } from 'next/server'

import { GET as proxyGet, POST as proxyPost } from '../app/api/v1/[...path]/route'
import { isRejectedAttendanceReceipt } from '../lib/api/attendance'
import { clearIssuedPins, getIssuedPin, rememberIssuedPin } from '../lib/api/ephemeral-pins'
import {
  ApiHttpError,
  isConflictError,
  isForbiddenError,
  isNotFoundError,
  isTransientNetworkError,
  isUnauthenticatedError,
} from '../lib/api/errors'
import { createApiClient } from '../lib/api/http'
import { safeRedirectTarget } from '../lib/navigation'

function jsonResponse(status: number, value: unknown, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', ...Object.fromEntries(new Headers(headers)) },
  })
}

test('builds a same-origin URL from the generated path and encoded parameters', async () => {
  let requestedUrl = ''
  const client = createApiClient({
    fetcher: async (input) => {
      requestedUrl = String(input)
      return jsonResponse(200, {})
    },
  })

  await client.request('/organisations/{org}/dashboard/summary', 'get', {
    pathParams: { org: 'north west/branch' },
    query: { from: '2026-11-01', to: '2026-11-30', employeeId: 'employee 1' },
  })

  expect(requestedUrl).toBe(
    '/api/v1/organisations/north%20west%2Fbranch/dashboard/summary?from=2026-11-01&to=2026-11-30&employeeId=employee+1',
  )
})

test('supports an absolute local API base without duplicating the API prefix', async () => {
  let requestedUrl = ''
  const client = createApiClient({
    baseUrl: 'http://localhost:3001/api/v1/',
    fetcher: async (input) => {
      requestedUrl = String(input)
      return jsonResponse(200, { status: 'ok' })
    },
  })

  await client.request('/health/live', 'get', {})

  expect(requestedUrl).toBe('http://localhost:3001/api/v1/health/live')
})

test('sends write methods with credentials and the required request header', async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const client = createApiClient({
    fetcher: async (input, init) => {
      calls.push({ url: String(input), init })
      return new Response(null, { status: 204 })
    },
  })

  await client.request('/auth/login', 'post', { body: { email: 'owner@example.test', password: 'safe-test-value' } })
  await client.request('/auth/me', 'patch', { body: { fullName: 'Nandi' } })
  await client.request('/organisations/{org}/workplaces/{id}', 'put', {
    pathParams: { org: 'chitsime', id: 'workplace-1' },
    body: {
      name: 'Area 3 Shop',
      address: 'Area 3',
      latitude: -13.98,
      longitude: 33.77,
      radiusMeters: 150,
      geofenceEnabled: true,
    },
  })
  await client.request('/organisations/{org}/schedules/{id}', 'delete', {
    pathParams: { org: 'chitsime', id: 'schedule-1' },
  })

  expect(calls.map(({ init }) => init?.method)).toEqual(['POST', 'PATCH', 'PUT', 'DELETE'])
  for (const { init } of calls) {
    const headers = new Headers(init?.headers)
    expect(init?.credentials).toBe('include')
    expect(init?.cache).toBe('no-store')
    expect(headers.get('X-Nthawi-Request')).toBe('1')
    expect(headers.has('Origin')).toBe(false)
  }
  expect(new Headers(calls[0].init?.headers).get('Content-Type')).toBe('application/json')
})

test('returns JSON and treats empty 200, 202 and 204 responses as undefined', async () => {
  const responses = [
    jsonResponse(200, { status: 'ok' }),
    new Response(null, { status: 200 }),
    new Response(null, { status: 202 }),
    new Response(null, { status: 204 }),
  ]
  const client = createApiClient({ fetcher: async () => responses.shift()! })

  const json = await client.request('/health/live', 'get', {})
  const empty200 = await client.request('/organisations/{org}/schedules/{id}', 'delete', {
    pathParams: { org: 'chitsime', id: 'schedule-1' },
  })
  const empty202 = await client.request('/auth/register', 'post', {
    body: { email: 'person@example.test', fullName: 'Test Person', password: 'safe-test-value' },
  })
  const empty204 = await client.request('/auth/logout', 'post', {})

  expect(json).toEqual({ status: 'ok' })
  expect(empty200).toBeUndefined()
  expect(empty202).toBeUndefined()
  expect(empty204).toBeUndefined()
})

test('returns CSV downloads as Blob values', async () => {
  const csv = 'Work date,Employee ID\n2026-11-01,employee-1\n'
  const client = createApiClient({
    fetcher: async () =>
      new Response(csv, {
        status: 200,
        headers: { 'content-type': 'text/csv; charset=utf-8' },
      }),
  })

  const result = await client.request('/organisations/{org}/reports/export', 'get', {
    pathParams: { org: 'chitsime' },
    query: { from: '2026-11-01', to: '2026-11-30' },
  })

  expect(result).toBeInstanceOf(Blob)
  expect((result as Blob).type).toContain('text/csv')
  expect(await (result as Blob).text()).toBe(csv)
})

const httpErrors = [
  [400, 'INVALID_INPUT'],
  [401, 'UNAUTHENTICATED'],
  [401, 'SESSION_EXPIRED'],
  [403, 'RECENT_LOGIN_REQUIRED'],
  [403, 'FORBIDDEN'],
  [404, 'NOT_FOUND'],
  [408, 'REQUEST_TIMEOUT'],
  [409, 'CONFLICT'],
  [413, 'TOO_LARGE'],
  [429, 'RATE_LIMITED'],
  [500, 'SERVER_ERROR'],
  [503, 'UNAVAILABLE'],
  [403, 'ATTENDANCE_VERIFICATION_FAILED'],
  [403, 'CREDENTIAL_PENDING'],
  [403, 'CREDENTIAL_REVOKED'],
  [410, 'INVITATION_EXPIRED'],
  [400, 'INVITATION_INVALID'],
  [410, 'INVITATION_REVOKED'],
  [409, 'INVITATION_ALREADY_USED'],
] as const

for (const [status, code] of httpErrors) {
  test(`maps Contract v1 ${code} error envelope`, async () => {
    const client = createApiClient({
      fetcher: async () =>
        jsonResponse(status, {
          success: false,
          error: { code, message: `Safe ${status} message.` },
          message: `Safe ${status} message.`,
          fields: { email: 'This unsupported field map is ignored.' },
        }),
    })

    const request = client.request('/health/live', 'get', {})
    await expect(request).rejects.toMatchObject({
      name: 'ApiHttpError',
      status,
      code,
      message: `Safe ${status} message.`,
    })
    await request.catch((error: unknown) => {
      expect(error).not.toHaveProperty('fields')
    })
  })
}

test('checks HTTP status before trying to parse a success format', async () => {
  const client = createApiClient({
    fetcher: async () =>
      new Response('not a CSV download', { status: 401, headers: { 'content-type': 'text/csv' } }),
  })

  await expect(client.request('/health/live', 'get', {})).rejects.toMatchObject({
    name: 'ApiHttpError',
    code: 'UNAUTHENTICATED',
    status: 401,
  })
})

test('uses status-based error mapping if the failure body is not a v1 envelope', async () => {
  const client = createApiClient({
    fetcher: async () => new Response('upstream unavailable', { status: 503 }),
  })

  await expect(client.request('/health/live', 'get', {})).rejects.toMatchObject({
    code: 'UNAVAILABLE',
    status: 503,
  })
})

test('normalizes network failures without exposing fetch error details', async () => {
  const client = createApiClient({
    fetcher: async () => {
      throw new TypeError('sensitive transport detail')
    },
  })

  await expect(client.request('/health/live', 'get', {})).rejects.toMatchObject({
    name: 'ApiHttpError',
    code: 'NETWORK_ERROR',
    status: null,
    message: expect.not.stringContaining('sensitive'),
  })
})

test('supports timeouts and caller cancellation', async () => {
  const neverCompletes: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      const signal = init?.signal
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  const client = createApiClient({ fetcher: neverCompletes, timeoutMs: 5 })

  await expect(client.request('/health/live', 'get', {})).rejects.toMatchObject({ code: 'TIMEOUT' })

  const controller = new AbortController()
  const cancellationClient = createApiClient({ fetcher: neverCompletes, timeoutMs: 1_000 })
  const pending = cancellationClient.request('/health/live', 'get', { signal: controller.signal })
  controller.abort()
  await expect(pending).rejects.toMatchObject({ code: 'ABORTED' })
})

test('does not retry a non-idempotent write after a backend failure', async () => {
  let calls = 0
  const client = createApiClient({
    fetcher: async () => {
      calls += 1
      return jsonResponse(503, {
        success: false,
        error: { code: 'UNAVAILABLE', message: 'Try again later.' },
        message: 'Try again later.',
      })
    },
  })

  await expect(
    client.request('/auth/login', 'post', {
      body: { email: 'person@example.test', password: 'safe-test-value' },
    }),
  ).rejects.toBeInstanceOf(ApiHttpError)
  expect(calls).toBe(1)
})

test('keeps attendance business rejection inside its successful HTTP response', async () => {
  const client = createApiClient({
    fetcher: async () =>
      jsonResponse(201, {
        success: false,
        attemptId: 'attempt-1',
        verificationStatus: 'REVIEW_REQUIRED',
        error: {
          code: 'stale_location',
          canRetry: true,
          canRequestCorrection: true,
        },
      }),
  })

  const receipt = await client.request('/organisations/{org}/attendance/attempts', 'post', {
    pathParams: { org: 'chitsime' },
    body: {
      clientRequestId: '1b4d4e1a-1042-4f7a-9c62-001f8e7a9f99',
      action: 'CHECK_IN',
      credential: { method: 'QR', token: 'q'.repeat(43) },
      location: {
        latitude: -13.98,
        longitude: 33.77,
        accuracyMetres: 25,
        capturedAt: '2026-11-01T08:00:00+02:00',
      },
    },
  })

  expect(receipt).toMatchObject({ success: false, verificationStatus: 'REVIEW_REQUIRED' })
  expect(isRejectedAttendanceReceipt(receipt)).toBe(true)
})

test('proxy blocks arbitrary paths, traversal attempts, and unconfigured upstreams', async () => {
  const prevOrigin = process.env.NTHAWI_API_ORIGIN
  try {
    delete process.env.NTHAWI_API_ORIGIN
    const unconfigured = await proxyGet(
      new Request('http://localhost:3000/api/v1/health/live') as unknown as NextRequest,
      { params: Promise.resolve({ path: ['health', 'live'] }) },
    )
    expect(unconfigured.status).toBe(503)
    expect(unconfigured.headers.get('cache-control')).toBe('no-store')

    process.env.NTHAWI_API_ORIGIN = 'http://localhost:3001'
    const docsBlocked = await proxyGet(
      new Request('http://localhost:3000/api/v1/docs') as unknown as NextRequest,
      { params: Promise.resolve({ path: ['docs'] }) },
    )
    expect(docsBlocked.status).toBe(404)

    const traversalBlocked = await proxyGet(
      new Request('http://localhost:3000/api/v1/organisations/%2e%2e/platform/health') as unknown as NextRequest,
      { params: Promise.resolve({ path: ['organisations', '..', 'platform', 'health'] }) },
    )
    expect(traversalBlocked.status).toBe(404)
  } finally {
    if (prevOrigin === undefined) delete process.env.NTHAWI_API_ORIGIN
    else process.env.NTHAWI_API_ORIGIN = prevOrigin
  }
})

test('proxy preserves Set-Cookie, forwards Origin and Cookie, and enforces no-store', async () => {
  const prevOrigin = process.env.NTHAWI_API_ORIGIN
  const prevFetch = globalThis.fetch
  let capturedUrl = ''
  let capturedHeaders = new Headers()
  try {
    process.env.NTHAWI_API_ORIGIN = 'http://localhost:3001'
    globalThis.fetch = (async (input, init) => {
      capturedUrl = String(input)
      capturedHeaders = new Headers(init?.headers)
      const headers = new Headers({
        'content-type': 'application/json',
        'cache-control': 'public, max-age=3600',
      })
      headers.append('set-cookie', 'ws_session=abc; Path=/api/v1; HttpOnly; SameSite=Strict')
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers })
    }) as typeof fetch

    const res = await proxyPost(
      new Request('http://localhost:3000/api/v1/auth/login', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          cookie: 'ws_session=old',
          'x-nthawi-request': '1',
          'x-nthawi-client': '36.1',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: 'a@b.test', password: 'secret-password' }),
      }) as unknown as NextRequest,
      { params: Promise.resolve({ path: ['auth', 'login'] }) },
    )

    expect(capturedUrl).toBe('http://localhost:3001/api/v1/auth/login')
    expect(capturedHeaders.get('origin')).toBe('http://localhost:3000')
    expect(capturedHeaders.get('cookie')).toBe('ws_session=old')
    expect(capturedHeaders.get('x-nthawi-request')).toBe('1')
    expect(capturedHeaders.get('x-nthawi-client')).toBe('36.1')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.getSetCookie()).toEqual([
      'ws_session=abc; Path=/api/v1; HttpOnly; SameSite=Strict',
    ])
  } finally {
    globalThis.fetch = prevFetch
    if (prevOrigin === undefined) delete process.env.NTHAWI_API_ORIGIN
    else process.env.NTHAWI_API_ORIGIN = prevOrigin
  }
})

test('safeRedirectTarget rejects open redirects and allows internal app routes', () => {
  expect(safeRedirectTarget('/workspace/chitsime/dashboard?q=test')).toBe(
    '/workspace/chitsime/dashboard?q=test',
  )
  expect(safeRedirectTarget('//evil.example/phish')).toBeNull()
  expect(safeRedirectTarget('https://evil.example')).toBeNull()
  expect(safeRedirectTarget('/\\evil.example')).toBeNull()
  expect(safeRedirectTarget('')).toBeNull()
})

test('error classifiers normalize both demo and Contract v1 codes', () => {
  expect(isUnauthenticatedError(new ApiHttpError('UNAUTHENTICATED', 401, 'Sign in'))).toBe(true)
  expect(isTransientNetworkError(new ApiHttpError('TIMEOUT', null, 'Timed out'))).toBe(true)
  expect(isConflictError(new ApiHttpError('CONFLICT', 409, 'Conflict'))).toBe(true)
  expect(isForbiddenError(new ApiHttpError('FORBIDDEN', 403, 'Forbidden'))).toBe(true)
  expect(isNotFoundError(new ApiHttpError('NOT_FOUND', 404, 'Not found'))).toBe(true)
})

test('ephemeral workplace PIN memory store clears cleanly on invalidate or rotation', () => {
  clearIssuedPins()
  rememberIssuedPin('wp-1', { pin: '48213', updatedAt: '2026-12-01T10:00:00Z' })
  expect(getIssuedPin('wp-1', '2026-12-01T10:00:00Z')).toBe('48213')
  expect(getIssuedPin('wp-1', '2026-12-01T10:05:00Z')).toBeUndefined()
  clearIssuedPins()
  expect(getIssuedPin('wp-1')).toBeUndefined()
})

test('Phase 41 error codes and proxy routes/idempotency headers are wired consistently', async () => {
  const prevOrigin = process.env.NTHAWI_API_ORIGIN
  const prevFetch = globalThis.fetch
  let capturedHeaders = new Headers()
  try {
    process.env.NTHAWI_API_ORIGIN = 'http://localhost:3001'
    globalThis.fetch = (async (_input, init) => {
      capturedHeaders = new Headers(init?.headers)
      return new Response(JSON.stringify({ id: 'cor-1' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    }) as typeof fetch

    const res = await proxyPost(
      new Request('http://localhost:3000/api/v1/organisations/chitsime/corrections', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'x-nthawi-request': '1',
          'x-nthawi-client': '36.1',
          'idempotency-key': '11111111-1111-4111-8111-111111111111',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ date: '2026-12-04', type: 'missed_check_in', reason: 'Retry test' }),
      }) as unknown as NextRequest,
      { params: Promise.resolve({ path: ['organisations', 'chitsime', 'corrections'] }) },
    )
    expect(res.status).toBe(201)
    expect(capturedHeaders.get('idempotency-key')).toBe('11111111-1111-4111-8111-111111111111')

    expect(isConflictError(new ApiHttpError('CORRECTION_REQUEST_CONFLICT', 409, 'Changed'))).toBe(true)
    expect(isConflictError(new ApiHttpError('EMPLOYEE_HAS_ACTIVE_DEPENDENCIES', 409, 'Deps'))).toBe(true)
    expect(isConflictError(new ApiHttpError('LAST_ADMIN_PROTECTED', 409, 'Last admin'))).toBe(true)
  } finally {
    globalThis.fetch = prevFetch
    if (prevOrigin === undefined) delete process.env.NTHAWI_API_ORIGIN
    else process.env.NTHAWI_API_ORIGIN = prevOrigin
  }
})
