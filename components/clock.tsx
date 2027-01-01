'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { CheckCircle, QrCode } from 'lucide-react'
import { DATA_SOURCE, getApi, getApiClient } from '@/lib/api/client'
import { useApiAction, invalidate } from '@/lib/api/hooks'
import {
  describeError,
  isNotFoundError,
  isTransientNetworkError,
  isUnauthenticatedError,
} from '@/lib/api/errors'
import type {
  AttendanceAction,
  AttendanceMethod,
  AttendanceResult,
  ClockInEligibility,
  MyWorkContext,
} from '@/lib/domain/types'
import type { components } from '@/docs/contracts/v1/api-types'
import { formatDate, formatDateTime, formatDistance, formatDuration, formatTime, localTime, minutesBetween } from '@/lib/time'
import { Loading } from './recovery'
import {
  ATTENDANCE_ACQUISITION_MS,
  distanceMeters,
  isLocationTimestampWithinBackendWindow,
  LocationAcquisitionError,
} from '@/lib/geo'
import { usePrecisionLocation } from '@/hooks/use-precision-location'
import { LocationHelp } from './location-help'
import { Heading, Panel, Status } from './work-ui'
import { useShell } from './shell'
import { OfflineAttendance } from './offline-attendance'
import { attendanceFailureMessage } from '@/lib/attendance/feedback'
import { BREAK_APPLIES_AFTER_MINUTES } from '@/lib/attendance/logic'
import { supportsVerification, verifyCredential, type AssertionRequest } from '@/lib/attendance/security'
import { buildAttemptCredential, buildAttemptLocation } from '@/lib/api/services/attendance'
import { pendingDraftKey, readDraft, type AttendanceDraft } from '@/lib/attendance/drafts'
import { captureOffline, readPermit, scopeKey } from '@/public/offline-store.mjs'

const Camera = dynamic(() => import('./camera'), { ssr: false })
const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

const mark = (name: string) => {
  if (typeof performance !== 'undefined' && performance.mark) {
    performance.mark(`nthawi:${name}`)
  }
}

export function Pending({ work, reveal = false }: { work: MyWorkContext; reveal?: boolean }) {
  const { session } = useShell(),
    key = pendingDraftKey(work.organisation.id, work.employee.id, session.user.id),
    [draft, setDraft] = useState(() => readDraft(key)),
    { run, pending } = useApiAction(),
    [draftError, setDraftError] = useState(''),
    inFlight = useRef(false)
  const notice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reveal) notice.current?.scrollIntoView({ block: 'center' })
  }, [reveal])
  if (!draft) return null
  return (
    <div className="notice offline-draft" ref={notice}>
      <div role="status" aria-atomic="true">
        <strong className="offline-times">
          {draft.action === 'check_in' ? 'Check-in' : 'Check-out'} at <time dateTime={draft.at}>{draft.time}</time>
        </strong>
        <span className="offline-batch-state">
          {pending ? 'Sending for employer review…' : 'Saved on this device · Waiting to sync'}
        </span>
      </div>
      <p>
        <time dateTime={draft.date}>{formatDate(draft.date, 'numeric')}</time> · Unverified device time.
        {' '}Send it to your employer for review when you’re online.
      </p>
      <div className="row">
        <button
          className="btn outline"
          disabled={pending}
          aria-busy={pending}
          onClick={async () => {
            if (inFlight.current || pending) return
            inFlight.current = true
            try {
              const current = readDraft(key)
              if (!current || current.at !== draft.at || current.action !== draft.action) {
                setDraftError('This draft changed in another tab. Reload before sending it.')
                return
              }
              const clientRequestId = current.clientRequestId || crypto.randomUUID()
              localStorage.setItem(key, JSON.stringify({ ...current, clientRequestId }))
              setDraftError('')
              const result = await run(
                (api) =>
                  api.createCorrection(work.organisation.slug, {
                    date: draft.date,
                    type: 'connection_failed',
                    reason: `Offline ${draft.action === 'check_in' ? 'check-in' : 'check-out'} captured at ${draft.at} (device time). Please review.`,
                    ...(draft.action === 'check_in'
                      ? { proposedCheckIn: draft.time }
                      : { proposedCheckOut: draft.time }),
                    clientRequestId,
                  }),
                { invalidate: ['my-corrections', 'corrections', 'my-work', 'dashboard-analytics'], success: 'Sent for review' },
              )
              if (result.ok) {
                localStorage.removeItem(key)
                setDraft(null)
              }
            } catch {
              setDraftError('Could not safely save the request identifier. Your draft was not cleared; retry when storage is available.')
            } finally {
              inFlight.current = false
            }
          }}
        >
          {pending ? 'Sending…' : 'Send for review'}
        </button>
        <Link className="text-link" href="/employee/history">
          View requests
        </Link>
      </div>
      {draftError && <p role="alert" className="error">{draftError}</p>}
    </div>
  )
}

function EligibilityNotice({
  eligibility,
  timezone,
}: {
  eligibility: ClockInEligibility
  timezone: string
}) {
  switch (eligibility.code) {
    case 'inactive_employee':
    case 'employment_inactive':
      return (
        <div className="notice" role="status">
          <strong>Employee profile inactive</strong>
          <p>Your employee profile is not active in this organisation. Contact your employer for help.</p>
        </div>
      )
    case 'workplace_not_assigned':
      return (
        <div className="notice" role="status">
          <strong>No workplace assigned</strong>
          <p>Ask your supervisor to assign an active workplace before recording attendance.</p>
        </div>
      )
    case 'missing_schedule_assignment':
      return (
        <div className="notice" role="status">
          <strong>No work schedule assigned</strong>
          <p>Ask your supervisor to assign a working schedule before clocking in.</p>
        </div>
      )
    case 'no_scheduled_shift':
      return (
        <div className="notice" role="status">
          <strong>No scheduled shift available</strong>
          <p>You have no scheduled shift available for this period.</p>
        </div>
      )
    case 'clock_in_window_not_open':
      return (
        <div className="notice" role="status">
          <strong>Clock-in window not open yet</strong>
          <p>
            {eligibility.windowOpensAt
              ? `Clock-in opens at ${formatDateTime(eligibility.windowOpensAt, timezone)}.`
              : 'Your clock-in window is not open yet.'}
          </p>
        </div>
      )
    case 'clock_in_window_closed':
      return (
        <div className="notice" role="status">
          <strong>Clock-in window closed</strong>
          <p>The clock-in window for this shift has closed.</p>
          <Link className="text-link" href="/employee/history?action=correct-shift">
            Request a correction →
          </Link>
        </div>
      )
    case 'duplicate_check_in':
      return (
        <div className="notice" role="status">
          <strong>Attendance already recorded</strong>
          <p>A check-in has already been recorded for this shift.</p>
          <Link className="text-link" href="/employee/history">
            View attendance history →
          </Link>
        </div>
      )
    default:
      return (
        <div className="notice" role="status">
          <strong>Clocking unavailable</strong>
          <p>{eligibility.message || 'You are not currently eligible to record attendance.'}</p>
        </div>
      )
  }
}

export function Clock({
  work,
  action,
  complete,
  shiftDate,
  registrationNeeded,
  eligibility,
  readiness,
}: {
  work: MyWorkContext
  action: AttendanceAction
  complete: boolean
  shiftDate: string
  registrationNeeded: boolean
  eligibility?: ClockInEligibility | null
  readiness: ReactNode
}) {
  const { session } = useShell()
  const receiptKey = `nthawi.receipt:${work.organisation.id}:${work.employee.id}:${session.user.id}`
  const
    [method, setMethod] = useState<AttendanceMethod>('qr'),
    [scanning, setScanning] = useState(false),
    [pin, setPin] = useState(''),
    [phase, setPhase] = useState(''),
    [error, setError] = useState(''),
    [reviewRequired, setReviewRequired] = useState(false),
    [canRequestCorrection, setCanRequestCorrection] = useState(false),
    [credentialException, setCredentialException] = useState(false),
    [expired, setExpired] = useState(false),
    [pendingRequestId, setPendingRequestId] = useState<string | null>(() => localStorage.getItem(receiptKey)),
    [result, setResult] = useState<Extract<AttendanceResult, { ok: true }> | null>(null),
    [savedBatchId, setSavedBatchId] = useState<string | null>(null),
    [version, setVersion] = useState(0)
  const { run, pending } = useApiAction(),
    tz = work.workplace?.timezone || work.organisation.timezone,
    name = action === 'check_in' ? 'Check in' : 'Check out',
    key = pendingDraftKey(work.organisation.id, work.employee.id, session.user.id)
  const location = usePrecisionLocation()
  const credentialController = useRef<AbortController | null>(null)
  const lastCredential = useRef('')
  useEffect(() => () => credentialController.current?.abort(), [])

  const site = work.workplace
  const limit = site?.maxAccuracyMetres ?? 50
  const siteLat = site?.latitude
  const siteLng = site?.longitude
  const siteRadius = site?.radiusMeters
  const locationOptions = useMemo(() => ({
    duration: ATTENDANCE_ACQUISITION_MS,
    target: limit,
    earlyExitAccuracy: limit,
    feedback: 'concise' as const,
    // Only an uncertainty circle straddling the boundary needs a better fix.
    // A clear fix inside is submitted early; a clear fix outside is submitted
    // so the backend can reject it with an accurate boundary message.
    needsImprovement: (p: GeolocationPosition) =>
      siteLat !== undefined && siteLng !== undefined && siteRadius !== undefined &&
      Math.abs(distanceMeters(p.coords, { latitude: siteLat, longitude: siteLng }) - siteRadius) <= p.coords.accuracy,
  }), [siteLat, siteLng, siteRadius, limit])

  const { start: startLocation } = location
  const deviceEligibilityCode =
    eligibility?.code === 'device_registration_required' ||
    eligibility?.code === 'credential_pending' ||
    eligibility?.code === 'credential_revoked'
  const eligibilityBlocked = Boolean(eligibility && !eligibility.eligible)
  // Acquisition begins when the employee intentionally enters the eligible
  // attendance workflow, so it runs alongside QR scanning or PIN entry.
  const hasWorkplace = !!work.workplace
  const canClock = !complete && !registrationNeeded && !eligibilityBlocked && hasWorkplace && Boolean(work.schedule || eligibility?.eligible)
  useEffect(() => {
    mark('attendance-entry')
    if (!canClock) return
    // The hook keeps a single managed session; StrictMode's effect replay
    // reuses or restarts it rather than opening a second watcher.
    startLocation(locationOptions)
  }, [canClock, startLocation, locationOptions])

  function clearReceipt() {
    localStorage.removeItem(receiptKey)
    setPendingRequestId(null)
    window.dispatchEvent(new Event('nthawi:receipt-change'))
  }
  function applyOutcome(outcome: AttendanceResult) {
    clearReceipt()
    if (outcome.ok) {
      setReviewRequired(false)
      setCanRequestCorrection(false)
      setCredentialException(false)
      setError('')
      setResult(outcome)
    } else {
      setReviewRequired(outcome.verificationStatus === 'REVIEW_REQUIRED')
      setCanRequestCorrection(Boolean(outcome.canRequestCorrection))
      setCredentialException(outcome.code === 'attendance_verification_failed' ||
        outcome.code === 'credential_pending' || outcome.code === 'credential_revoked')
      const distanceNote =
        outcome.distanceMeters !== undefined && outcome.radiusMeters !== undefined
          ? ` (${formatDistance(outcome.distanceMeters)} away; limit ${outcome.radiusMeters} m)`
          : ''
      setError(`${attendanceFailureMessage(outcome.code, outcome.detail)}${distanceNote}`)
    }
  }

  async function checkReceipt(requestId: string) {
    if (phase || pending) return
    setPhase('Checking attempt status…')
    try {
      const api = await getApi()
      const receipt = await api.getAttendanceReceiptByRequest(work.organisation.slug, requestId)
      await invalidate('my-work', 'my-attendance', 'attendance', 'attempts', 'dashboard-summary')
      applyOutcome(receipt)
    } catch (e) {
      if (isNotFoundError(e)) {
        clearReceipt()
        setError('The earlier attempt did not reach the server. You can try again now.')
      } else {
        setExpired(isUnauthenticatedError(e))
        setError(describeError(e).description)
      }
    } finally {
      setPhase('')
    }
  }

  async function submit(credential: string) {
    const submittedCredential = credential.trim()
    const earlier = localStorage.getItem(receiptKey)
    if (earlier) setPendingRequestId(earlier)
    if (phase || pending || earlier || pendingRequestId || registrationNeeded) return
    lastCredential.current = submittedCredential
    setError('')
    setReviewRequired(false)
    setCanRequestCorrection(false)
    setCredentialException(false)
    setExpired(false)
    setScanning(false)
    mark('attendance-submit')

    if (DATA_SOURCE === 'api' && method === 'qr' && !QR_TOKEN_PATTERN.test(submittedCredential)) {
      setError('This is not a valid workplace QR code. Scan the Nthawi poster again.')
      return
    }

    setPhase('Detecting location…')
    const at = new Date().toISOString()
    if (!navigator.onLine) {
      location.reset()
      try {
        const scope = { userId: session.user.id, organisationId: work.organisation.id, employeeId: work.employee.id }
        const permit = DATA_SOURCE === 'api' ? readPermit() : null
        if (permit && scopeKey(permit) === scopeKey(scope) && permit.date === shiftDate) {
          const saved = await captureOffline(scope, action, shiftDate)
          setSavedBatchId(saved.id)
          setPhase('')
          return
        }
        if (readDraft(key)) {
          setError(
            'An earlier time is already waiting on this device. Reconnect and send it for review before recording another offline time.',
          )
          setPhase('')
          return
        }
        localStorage.setItem(
          key,
          JSON.stringify({
            at,
            date: shiftDate,
            time: localTime(at, tz),
            action,
            clientRequestId: crypto.randomUUID(),
          } satisfies AttendanceDraft),
        )
        setVersion((v) => v + 1)
      } catch {
        setError(
          'Offline. This device could not save the attempt. Note the time and request a correction when connected.',
        )
      }
      setPhase('')
      return
    }

    let credentialPayload: components['schemas']['AttemptInput']['credential']
    try {
      credentialPayload = buildAttemptCredential({ method, credential: submittedCredential, workplaceId: work.workplace?.id })
    } catch (buildError) {
      setError(describeError(buildError).description)
      setPhase('')
      return
    }

    // One attempt binds a single fresh fix, challenge and request ID. If the
    // evidence expires while the authenticator is prompt, begin a new attempt.
    async function prepare(requestId: string) {
      const pos = await location.capture(locationOptions)
      if (!isLocationTimestampWithinBackendWindow(pos.timestamp)) {
        throw new Error('The location reading expired. Retry with a fresh location.')
      }
      const capturedAt = new Date(pos.timestamp).toISOString()
      const unsigned: AssertionRequest = {
        action: action === 'check_out' ? 'CHECK_OUT' : 'CHECK_IN',
        clientRequestId: requestId,
        credential: credentialPayload,
        location: buildAttemptLocation({
          position: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
          },
          deviceTime: capturedAt,
        }),
      }
      let assertion: import('@/docs/contracts/v1/api-types').components['schemas']['AssertionInput'] | undefined
      const securityPolicy = work.organisation.attendanceSecurity
      if (DATA_SOURCE === 'api' && securityPolicy !== 'optional') {
        if (!supportsVerification()) {
          setCanRequestCorrection(true)
          setCredentialException(true)
          throw new Error('This authenticator is not supported. Use a supported passkey or security key, or ask your employer for an exception.')
        }
        const controller = new AbortController()
        credentialController.current?.abort()
        credentialController.current = controller
        setPhase('Verify your attendance credential…')
        mark('assertion-start')
        try {
          assertion = await verifyCredential(work.organisation.slug, unsigned, controller.signal)
        } catch (error) {
          if (controller.signal.aborted) throw error
          setCanRequestCorrection(true)
          setCredentialException(true)
          throw new Error(describeError(error).description)
        } finally {
          if (credentialController.current === controller) credentialController.current = null
          mark('assertion-end')
        }
      }
      return { pos, capturedAt, assertion }
    }

    let clientRequestId = crypto.randomUUID()
    // Start the server clock alongside GPS. This request alone cannot record
    // attendance. Legacy servers can still process the final verified payload.
    const start = DATA_SOURCE === 'api' && action === 'check_in'
      ? getApiClient().request('/organisations/{org}/attendance/security/check-in/start', 'post', {
          pathParams: { org: work.organisation.slug }, timeoutMs: 4000,
          body: { clientRequestId, action: 'CHECK_IN', credential: credentialPayload },
        }).catch(() => null)
      : null
    let prepared: Awaited<ReturnType<typeof prepare>>
    try {
      ;[prepared] = await Promise.all([prepare(clientRequestId), start])
      // A slow authenticator prompt must not turn an old fix into fresh evidence.
      if (!isLocationTimestampWithinBackendWindow(prepared.pos.timestamp)) {
        location.reset()
        clientRequestId = crypto.randomUUID()
        prepared = await prepare(clientRequestId)
      }
    } catch (e) {
      // Acquisition errors are shown once with Retry/Cancel by the status panel.
      if (!(e instanceof LocationAcquisitionError)) {
        setError(e instanceof Error ? e.message : 'Unable to detect your location.')
      }
      mark('location-failed')
      setPhase('')
      return
    }

    // Evidence is bound to this challenge and request ID; release the watcher
    // before submission so no further location work can delay the response.
    lastCredential.current = ''
    location.reset()
    const { pos, capturedAt, assertion } = prepared
    mark('attendance-submitting')

    if (DATA_SOURCE === 'api') {
      const earlier = localStorage.getItem(receiptKey)
      if (earlier) {
        setPendingRequestId(earlier)
        setPhase('')
        return
      }
      try {
        localStorage.setItem(receiptKey, clientRequestId)
      } catch {
        setError('Unable to save a recovery reference. Enable storage before clocking attendance.')
        setPhase('')
        return
      }
      setPendingRequestId(clientRequestId)
      window.dispatchEvent(new Event('nthawi:receipt-change'))
    }
    setPhase('Submitting attendance…')

    const outcome = await run(
      (api) =>
        api.submitAttendance(work.organisation.slug, {
          action,
          method,
          credential: submittedCredential,
          clientRequestId,
          ...(assertion ? { assertion } : {}),
          workplaceId: work.workplace?.id,
          position: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
          },
          deviceTime: capturedAt,
        }),
      {
        invalidate: ['my-work', 'my-attendance', 'attendance', 'attempts', 'dashboard-summary', 'attendance-live', 'attendance-records', 'timesheets', 'reports'],
        onError: () => {},
      },
    )

    if (outcome.ok) {
      mark('attendance-result')
      applyOutcome(outcome.data)
      setPhase('')
      return
    }

    const err = outcome.error
    if (DATA_SOURCE === 'api' && isTransientNetworkError(err)) {
      setPendingRequestId(clientRequestId)
      try {
        const api = await getApi()
        const reconciled = await api.getAttendanceReceiptByRequest(
          work.organisation.slug,
          clientRequestId,
        )
        await invalidate('my-work', 'my-attendance', 'attendance', 'attempts', 'dashboard-summary')
        applyOutcome(reconciled)
      } catch (reconcileError) {
        if (isNotFoundError(reconcileError)) {
          clearReceipt()
          setError('The connection dropped before reaching the server. Please try again.')
        } else {
          setError(
            'Confirmation did not arrive yet. Check attempt status or your attendance history before trying again.',
          )
        }
      }
    } else {
      clearReceipt()
      const detail = describeError(err)
      setExpired(isUnauthenticatedError(err))
      setError(
        isTransientNetworkError(err)
          ? 'Confirmation did not arrive. Check your history before trying again.'
          : detail.description,
      )
    }
    mark('attendance-result')
    setPhase('')
  }

  const record = result?.record
  const durationMinutes =
    DATA_SOURCE === 'api'
      ? record?.grossDurationSeconds !== null && record?.grossDurationSeconds !== undefined
        ? Math.round(record.grossDurationSeconds / 60)
        : null
      : record?.checkIn && record.checkOut
        ? (() => {
            const gross = minutesBetween(record.checkIn.at, record.checkOut.at)
            return gross > BREAK_APPLIES_AFTER_MINUTES
              ? Math.max(0, gross - record.breakMinutes)
              : gross
          })()
        : null

  return (
    <>
      <Heading title="Time clock" note={work.workplace?.name || 'No workplace assigned'} />
      {readiness}
      <Pending key={version} work={work} reveal={version > 0} />
      {result && record ? (
        <Panel title={result.action === 'check_in' ? 'Check-in recorded' : 'Check-out recorded'}>
          <CheckCircle size={32} />
          <p>
            {work.employee.fullName} · {result.workplaceName}
          </p>
          <p>
            In {formatTime(record.checkIn?.at, tz)} · Out {formatTime(record.checkOut?.at, tz)}
          </p>
          {result.distanceMetres !== undefined && (
            <p className="caption">Verified {formatDistance(result.distanceMetres)} from site.</p>
          )}
          {durationMinutes !== null && (
            <p>
              {DATA_SOURCE === 'api' ? 'Gross elapsed hours' : 'Recorded hours'}:{' '}
              {formatDuration(durationMinutes)}
            </p>
          )}
          <Status value={result.status} />{' '}
          <Status value={(record.checkOut || record.checkIn)?.verification} />
        </Panel>
      ) : (
        <Panel title={complete ? 'Shift completed' : name}>
          {complete ? (
            <p>Both attendance times are already recorded.</p>
          ) : eligibilityBlocked && !deviceEligibilityCode && eligibility ? (
            <EligibilityNotice eligibility={eligibility} timezone={tz} />
          ) : registrationNeeded || deviceEligibilityCode ? (
            <p>Complete attendance device verification before recording this shift.</p>
          ) : !work.workplace || !work.schedule ? (
            <p>Ask your supervisor to assign a workplace and schedule.</p>
          ) : (
            <p>Your location is checked while you scan the workplace QR code or enter its PIN.</p>
          )}
          {canClock && (
            <fieldset disabled={!!phase || pending || !!pendingRequestId}>
              <div className="row">
                <button
                  className={`btn ${method === 'qr' ? 'primary' : 'outline'}`}
                  onClick={() => {
                    lastCredential.current = ''
                    setMethod('qr')
                    setError('')
                  }}
                >
                  Scan QR
                </button>
                {work.organisation.allowPinEntry && (
                  <button
                    className={`btn ${method === 'pin' ? 'primary' : 'outline'}`}
                    onClick={() => {
                      setScanning(false)
                      lastCredential.current = ''
                      setMethod('pin')
                      setError('')
                    }}
                  >
                    Enter PIN
                  </button>
                )}
              </div>
              {method === 'qr' ? (
                scanning ? (
                  <Camera onCode={submit} />
                ) : (
                  <button className="camera-start" onClick={() => setScanning(true)}>
                    <QrCode size={40} />
                    Open camera
                  </button>
                )
              ) : (
                <form
                  className="form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (pin.length === work.organisation.pinLength) void submit(pin)
                  }}
                >
                  <label htmlFor="pin">Workplace PIN</label>
                  <InputOTP
                    id="pin"
                    autoFocus
                    maxLength={work.organisation.pinLength}
                    value={pin}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    onChange={(v) => { lastCredential.current = ''; setPin(v.replace(/\D/g, '')) }}
                  >
                    <InputOTPGroup>
                      {Array.from({ length: work.organisation.pinLength }, (_, i) => (
                        <InputOTPSlot key={i} index={i} />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  <button
                    className="btn primary"
                    disabled={pin.length !== work.organisation.pinLength}
                  >
                    {name} with PIN
                  </button>
                </form>
              )}
            </fieldset>
          )}
          {location.progress?.state !== 'error' && (
            <p className="clock-location" data-state={location.progress?.state} role="status">
              {phase && phase !== 'Detecting location…' ? phase : location.progress?.message ?? phase}
            </p>
          )}
          {(location.progress?.state === 'detecting' || location.progress?.state === 'improving') && (
            <button type="button" className="btn outline" onClick={location.cancel}>Cancel location</button>
          )}
          {location.progress?.state === 'error' && (
            <div role="alert" className="error">
              <p className="clock-location" data-state="error">{location.progress.message}</p>
              <LocationHelp code={location.progress.code} />
              <div className="row">
                <button type="button" className="btn primary" onClick={() => {
                  setError('')
                  if (lastCredential.current) void submit(lastCredential.current)
                  else void location.retry().catch(() => { /* rendered by the location panel */ })
                }}>Retry location</button>
                <button type="button" className="btn outline" onClick={() => {
                  lastCredential.current = ''
                  location.dismiss()
                  setError('')
                }}>Cancel</button>
              </div>
            </div>
          )}
          {credentialException && (
            <div className="verification-recovery" role="status">
              <h3>Your attendance device could not be verified.</h3>
              <p>
                Try again with your previously approved authenticator. If it is lost, damaged or
                unavailable, contact your employer to register a replacement.
              </p>
              <div className="row">
                <button
                  type="button"
                  className="btn outline"
                  onClick={() => {
                    if (method === 'pin' && pin) void submit(pin)
                    else {
                      setCredentialException(false)
                      setError('')
                      setScanning(true)
                    }
                  }}
                >
                  Retry verification
                </button>
                <Link className="text-link" href="/employee/device-setup">View device status or request a replacement</Link>
              </div>
            </div>
          )}
          {phase && <Loading message={phase} />}
          {(error || (pendingRequestId && !phase)) && (
            <div role="alert" className="error">
              {reviewRequired && <strong>Review required: </strong>}
              {error || 'Check the earlier attempt before clocking again.'} {expired && <Link href="/sign-in">Sign in again</Link>}
              {pendingRequestId && (
                <div className="row" style={{ marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn outline"
                    disabled={!!phase || pending}
                    onClick={() => void checkReceipt(pendingRequestId)}
                  >
                    Check attempt status
                  </button>
                </div>
              )}
              {canRequestCorrection && (
                <div style={{ marginTop: '0.5rem' }}>
                  <Link className="text-link" href={credentialException
                    ? '/employee/history?action=credential-exception'
                    : '/employee/history?action=correct-shift'}>
                    {credentialException ? 'Request an attendance exception →' : 'Request a correction →'}
                  </Link>
                </div>
              )}
            </div>
          )}
        </Panel>
      )}
      {DATA_SOURCE === 'api' && <OfflineAttendance work={work} revealId={savedBatchId} />}
      <div className="row">
        <Link className="btn outline" href="/employee/home">
          Back to home
        </Link>
        <Link className="text-link" href="/employee/history">
          History and corrections →
        </Link>
      </div>
    </>
  )
}
