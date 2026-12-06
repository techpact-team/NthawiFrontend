'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { CheckCircle, QrCode } from 'lucide-react'
import { DATA_SOURCE, getApi } from '@/lib/api/client'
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
  MyWorkContext,
} from '@/lib/domain/types'
import type { components } from '@/docs/contracts/v1/api-types'
import { formatDate, formatDistance, formatDuration, formatTime, localTime, minutesBetween } from '@/lib/time'
import { Loading } from './recovery'
import {
  ATTENDANCE_ACQUISITION_MS,
  distanceMeters,
  isLocationTimestampWithinBackendWindow,
} from '@/lib/geo'
import { usePrecisionLocation } from '@/hooks/use-precision-location'
import { LocationHelp } from './location-help'
import { Heading, Panel, Status } from './work-ui'
import { useShell } from './shell'
import { attendanceFailureMessage } from '@/lib/attendance/feedback'
import { BREAK_APPLIES_AFTER_MINUTES } from '@/lib/attendance/logic'
import { supportsVerification, verifyCredential, type AssertionRequest } from '@/lib/attendance/security'
import { buildAttemptCredential, buildAttemptLocation } from '@/lib/api/services/attendance'
import { pendingDraftKey, readDraft, type AttendanceDraft } from '@/lib/attendance/drafts'

const Camera = dynamic(() => import('./camera'), { ssr: false })
const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export function Pending({ work }: { work: MyWorkContext }) {
  const { session } = useShell(),
    key = pendingDraftKey(work.organisation.id, work.employee.id, session.user.id),
    [draft, setDraft] = useState(() => readDraft(key)),
    { run, pending } = useApiAction()
  if (!draft) return null
  return (
    <div className="notice">
      <strong>Attendance pending review submission</strong>
      <p>
        <time dateTime={draft.date}>{formatDate(draft.date, 'numeric')}</time> · {draft.time} (device time). No verified attendance was recorded.
      </p>
      <button
        className="btn outline"
        disabled={pending}
        onClick={async () => {
          const result = await run(
            (api) =>
              api.createCorrection(work.organisation.slug, {
                date: draft.date,
                type: 'connection_failed',
                reason: `Offline ${draft.action === 'check_in' ? 'check-in' : 'check-out'} captured at ${draft.at} (device time). Please review.`,
                ...(draft.action === 'check_in'
                  ? { proposedCheckIn: draft.time }
                  : { proposedCheckOut: draft.time }),
              }),
            { invalidate: ['my-corrections', 'corrections'], success: 'Sent for review' },
          )
          if (result.ok) {
            localStorage.removeItem(key)
            setDraft(null)
          }
        }}
      >
        Send for review
      </button>{' '}
      <Link className="text-link" href="/employee/history">
        View requests
      </Link>
    </div>
  )
}

export function Clock({
  work,
  action,
  complete,
  shiftDate,
  registrationNeeded,
  readiness,
}: {
  work: MyWorkContext
  action: AttendanceAction
  complete: boolean
  shiftDate: string
  registrationNeeded: boolean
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
    [version, setVersion] = useState(0)
  const { run, pending } = useApiAction(),
    tz = work.organisation.timezone,
    name = action === 'check_in' ? 'Check in' : 'Check out',
    key = pendingDraftKey(work.organisation.id, work.employee.id, session.user.id)
  const location = usePrecisionLocation()
  const credentialController = useRef<AbortController | null>(null)
  useEffect(() => () => credentialController.current?.abort(), [])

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
    setError('')
    setReviewRequired(false)
    setCanRequestCorrection(false)
    setCredentialException(false)
    setExpired(false)
    setScanning(false)

    if (DATA_SOURCE === 'api' && method === 'qr' && !QR_TOKEN_PATTERN.test(submittedCredential)) {
      setError('This is not a valid workplace QR code. Scan the Nthawi poster again.')
      return
    }

    setPhase('Preparing your attendance…')
    const at = new Date().toISOString()
    if (!navigator.onLine) {
      try {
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
          } satisfies AttendanceDraft),
        )
        setVersion((v) => v + 1)
        setError(
          'Offline. Your pending time is saved on this device. Reconnect and send it for review.',
        )
      } catch {
        setError(
          'Offline. This device could not save the attempt. Note the time and request a correction when connected.',
        )
      }
      setPhase('')
      return
    }

    const clientRequestId = crypto.randomUUID()
    let assertion: import('@/docs/contracts/v1/api-types').components['schemas']['AssertionInput'] | undefined
    let credentialPayload: components['schemas']['AttemptInput']['credential']
    try {
      credentialPayload = buildAttemptCredential({ method, credential: submittedCredential, workplaceId: work.workplace?.id })
    } catch (buildError) {
      setError(describeError(buildError).description)
      setPhase('')
      return
    }
    setPhase('Checking your location…')
    let pos: GeolocationPosition
    const site = work.workplace
    const limit = site?.maxAccuracyMetres ?? 50
    try {
      pos = await location.capture({
        duration: ATTENDANCE_ACQUISITION_MS,
        target: limit,
        needsImprovement: (p) => !!site &&
          Math.abs(distanceMeters(p.coords, site) - site.radiusMeters) <= p.coords.accuracy,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to obtain a reliable location.')
      setPhase('')
      return
    }
    const capturedAt = new Date(pos.timestamp).toISOString()
    const unsigned: AssertionRequest = {
      action: action === 'check_out' ? 'CHECK_OUT' : 'CHECK_IN',
      clientRequestId,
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
    const securityPolicy = work.organisation.attendanceSecurity
    if (DATA_SOURCE === 'api' && securityPolicy !== 'optional') {
      if (!supportsVerification()) {
        setError('This authenticator is not supported. Use a supported passkey or security key, or ask your employer for an exception.')
        setCanRequestCorrection(true)
        setCredentialException(true)
        setPhase('')
        return
      }
      const controller = new AbortController()
      credentialController.current?.abort()
      credentialController.current = controller
      setPhase('Verify your attendance credential…')
      try {
        assertion = await verifyCredential(work.organisation.slug, unsigned, controller.signal)
      } catch (error) {
        if (controller.signal.aborted) return
        setError(describeError(error).description)
        setCanRequestCorrection(true)
        setCredentialException(true)
        setPhase('')
        return
      } finally {
        if (credentialController.current === controller) credentialController.current = null
      }
    }

    // A slow authenticator prompt must not turn an old fix into fresh evidence.
    if (!isLocationTimestampWithinBackendWindow(pos.timestamp)) {
      setError('The location reading is outside the API time window. Acquire a fresh location and try again.')
      setPhase('')
      return
    }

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
    setPhase(pos.coords.accuracy > limit
      ? 'Location accuracy is insufficient. Awaiting the server’s decision…'
      : 'Location acquired. Awaiting the server’s decision…')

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
      <Pending key={version} work={work} />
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
          <p>
            {complete
              ? 'Both attendance times are already recorded.'
              : registrationNeeded ? 'An approved attendance credential is required to record this shift.'
              : 'Scan your workplace code or use its PIN. Both methods need a fresh location reading.'}
          </p>
          {!registrationNeeded && !complete && work.workplace && work.schedule && (
            <fieldset disabled={!!phase || pending || !!pendingRequestId}>
              <div className="row">
                <button
                  className={`btn ${method === 'qr' ? 'primary' : 'outline'}`}
                  onClick={() => {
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
                    onChange={(v) => setPin(v.replace(/\D/g, ''))}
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
          {(!work.workplace || !work.schedule) && (
            <p>Ask your supervisor to assign a workplace and schedule.</p>
          )}
          <p role="status">{location.progress?.message ?? phase}
            {location.progress?.best && ` Best uncertainty: ±${location.progress.best.coords.accuracy} m.`}
          </p>
          {location.progress && <button type="button" className="btn outline" onClick={location.cancel}>Cancel location</button>}
          {!complete && <LocationHelp />}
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
          {phase && <Loading message="Verifying your attendance…" />}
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
