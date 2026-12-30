'use client'

import Image from 'next/image'
import { DeviceChecks } from './device-checks'
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, RefreshCw, ShieldCheck, ShieldOff, Smartphone, X } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import {
  personalSecurity,
  registerCredential,
  supportsVerification,
  type PersonalCredential,
  type RegistrationCode,
  type RevocationReason,
  type SecurityPolicy,
} from '@/lib/attendance/security'
import { DATA_SOURCE } from '@/lib/api/client'
import { describeError, isNotFoundError } from '@/lib/api/errors'
import { useApiAction, useApiQuery } from '@/lib/api/hooks'
import type {
  DeviceRegistrationStatus,
  DeviceRegistrationSummary,
  Employee,
} from '@/lib/domain/types'
import { formatDateTime } from '@/lib/time'
import { useShell } from './shell'
import { Action, Modal, Status, Wait, waiting } from './work-ui'

const EXCEPTION_URL = '/employee/history?action=credential-exception'
const DEVICE_URL = '/employee/device-setup'

export const DEVICE_STATUS_LABEL: Record<DeviceRegistrationStatus, string> = {
  registered: 'Device registered.',
  required: 'Registration required.',
  pending: 'Registration pending.',
  revoked: 'Device registration revoked.',
}

const VALID_STATUSES = new Set<DeviceRegistrationStatus>(['registered', 'pending', 'required', 'revoked'])

export function useDeviceStatus(slug: string, enabled = true) {
  return useApiQuery(
    enabled && DATA_SOURCE === 'api' ? ['device-status', slug] : null,
    () => personalSecurity.status(slug),
    {
      refreshInterval: (data) =>
        data && typeof data === 'object' && 'status' in data && data.status === 'pending' ? 15_000 : 0,
    },
  )
}

export function useEmployeeCredentials(slug: string, enabled = true) {
  return useApiQuery(enabled && DATA_SOURCE === 'api' ? ['my-credentials', slug] : null,
    () => personalSecurity.mine(slug), {
      refreshInterval: (rows) =>
        Array.isArray(rows) && rows.some((row) => row.status === 'pending') ? 15_000 : 0,
    })
}

export function useCredentialDirectory(slug: string, enabled = true) {
  return useApiQuery(enabled && DATA_SOURCE === 'api' ? ['credential-directory', slug] : null,
    () => personalSecurity.directory(slug), {
      refreshInterval: (rows) =>
        Array.isArray(rows) && rows.some((row) => row.status === 'pending') ? 15_000 : 0,
    })
}

export function currentCredential(rows: PersonalCredential[]) {
  return rows.find((key) => key.status === 'pending') ??
    rows.find((key) => key.status === 'approved') ??
    [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

function usableCredential(credentials: PersonalCredential[] | undefined, policy?: SecurityPolicy) {
  return credentials?.find((key) => key.status === 'approved' &&
    (policy !== 'required_non_backup' || !key.backupEligible))
}

function isValidDeviceSummary(value: unknown): value is DeviceRegistrationSummary {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'status' in value &&
    typeof (value as { status?: unknown }).status === 'string' &&
    VALID_STATUSES.has((value as { status: DeviceRegistrationStatus }).status),
  )
}

export function resolveDeviceRegistration(
  employee: Employee,
  policy: SecurityPolicy | undefined,
  keys?: ReturnType<typeof useEmployeeCredentials>,
  backendSummary?: DeviceRegistrationSummary | unknown,
): DeviceRegistrationSummary | null {
  if (isValidDeviceSummary(backendSummary)) return backendSummary

  const state = employee.attendanceRegistrationState
  const rows = Array.isArray(keys?.data) ? keys.data : undefined
  if (!state && !rows) return null

  const usable = usableCredential(rows, policy)
  const hasPending = rows?.some((k) => k.status === 'pending') ?? false
  const hasRevoked = rows?.some((k) => k.status === 'revoked') ?? false
  const effectivePolicy = policy ?? 'required'
  const deviceRequired = effectivePolicy !== 'optional'

  let status: DeviceRegistrationStatus
  let detail: DeviceRegistrationSummary['detail']
  if (state) {
    detail = state
    if (state === 'registered_and_approved') status = 'registered'
    else if (state === 'pending_registration' || state === 'pending_approval') status = 'pending'
    else if (state === 'revoked' || (state === 'replacement_required' && !employee.approvedAttendanceDeviceId && hasRevoked)) status = 'revoked'
    else status = 'required'
  } else if (usable) {
    status = 'registered'
    detail = 'registered_and_approved'
  } else if (hasPending) {
    status = 'pending'
    detail = 'pending_approval'
  } else if (hasRevoked) {
    status = 'revoked'
    detail = 'revoked'
  } else {
    status = 'required'
    detail = 'not_registered'
  }

  const canClockInWithDevice =
    employee.attendanceReady ?? (effectivePolicy === 'optional' || Boolean(usable || status === 'registered'))

  return {
    status,
    detail,
    policy: effectivePolicy,
    deviceRequired,
    canClockInWithDevice,
    approvedDeviceReference: employee.approvedAttendanceDeviceId ?? null,
    revocationReason: null,
  }
}

export function canRecordAttendance(
  employee: Employee,
  policy: SecurityPolicy | undefined,
  keys: ReturnType<typeof useEmployeeCredentials>,
  backendSummary?: DeviceRegistrationSummary | unknown,
) {
  const resolved = resolveDeviceRegistration(employee, policy, keys, backendSummary)
  if (resolved) return resolved.canClockInWithDevice
  return employee.attendanceReady ??
    (policy === 'optional' || Boolean(policy && !keys.error && usableCredential(keys.data, policy)))
}

export function classification(key: { backupEligible: boolean; backedUp: boolean }) {
  if (!key.backupEligible) return 'Non-backup credential'
  return key.backedUp ? 'Backup eligible · backed up' : 'Backup eligible'
}

function when(value: string | null | undefined, timezone: string) {
  return value ? <time dateTime={value}>{formatDateTime(value, timezone)}</time> : '—'
}

/** Copies a long identifier instead of asking people to select wrapped text. */
function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <>
      <button
        type="button"
        className="copy-value"
        aria-label={label}
        title={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
      >
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">{copied ? 'Copied' : ''}</span>
    </>
  )
}

/** Employer-facing device details (includes backend-issued reference ID for review). */
export function DeviceFacts({ credential, timezone }: { credential: PersonalCredential; timezone: string }) {
  const deviceId = credential.attendanceDeviceId ?? credential.id
  return (
    <dl className="device-facts">
      <dt>Attendance status</dt>
      <dd><Status value={credential.status} /></dd>
      <dt>Nthawi Attendance Device ID</dt>
      <dd className="device-id-value">
        <code>{deviceId}</code>
        <CopyValue value={deviceId} label="Copy Attendance Device ID" />
      </dd>
      <dt>Device registration date</dt>
      <dd>{when(credential.createdAt, timezone)}</dd>
      <dt>Approval status</dt>
      <dd>
        {credential.status === 'approved'
          ? <>Approved {when(credential.approvedAt, timezone)}</>
          : credential.status === 'pending'
            ? 'Awaiting employer approval'
            : credential.status === 'rejected'
              ? 'Not approved'
              : credential.status === 'revoked'
                ? <>Revoked {when(credential.revokedAt, timezone)}{credential.revocationReason ? ` · ${credential.revocationReason.replace(/_/g, ' ')}` : ''}</>
                : 'No registration'}
      </dd>
      <dt>Last device verification</dt>
      <dd>{when(credential.lastVerifiedAt, timezone)}</dd>
      <dt>Security classification</dt>
      <dd>{classification(credential)}</dd>
    </dl>
  )
}

/** Employee-facing device summary without raw device IDs or technical identifiers. */
function EmployeeDeviceFacts({
  summary,
  credential,
  timezone,
}: {
  summary: DeviceRegistrationSummary
  credential?: PersonalCredential
  timezone: string
}) {
  return (
    <dl className="device-facts">
      <dt>Registration status</dt>
      <dd>
        <Status value={summary.status === 'registered' ? 'approved' : summary.status} />{' '}
        <span>{DEVICE_STATUS_LABEL[summary.status]}</span>
      </dd>
      {credential && (
        <>
          <dt>Device registration date</dt>
          <dd>{when(credential.createdAt, timezone)}</dd>
          <dt>Approval status</dt>
          <dd>
            {credential.status === 'approved'
              ? <>Approved {when(credential.approvedAt, timezone)}</>
              : credential.status === 'pending'
                ? 'Awaiting employer approval'
                : credential.status === 'rejected'
                  ? 'Not approved'
                  : credential.status === 'revoked'
                    ? <>Revoked {when(credential.revokedAt, timezone)}{credential.revocationReason ? ` · ${credential.revocationReason.replace(/_/g, ' ')}` : ''}</>
                    : 'No registration'}
          </dd>
          <dt>Last device verification</dt>
          <dd>{when(credential.lastVerifiedAt, timezone)}</dd>
        </>
      )}
    </dl>
  )
}

/**
 * Revocation is consequential. Review tables show it as a compact, titled icon
 * action; the device card keeps the text label visible at every width.
 */
export function RevokeDevice({ slug, credential, name, labelled = false }: {
  slug: string
  credential: PersonalCredential
  name: string
  labelled?: boolean
}) {
  const { run, pending } = useApiAction()
  const [reason, setReason] = useState<RevocationReason>('employer_decision')
  const reasons: [RevocationReason, string][] = [
    ['lost', 'Phone lost'],
    ['damaged', 'Phone damaged'],
    ['compromised', 'Credential compromised'],
    ['employer_decision', 'Employer decision'],
  ]
  return (
    <Modal label="Revoke credential" triggerClassName={labelled ? 'btn outline danger-btn' : 'btn outline icon-action'}
      triggerContent={<><span className="action-icon" aria-hidden="true"><ShieldOff size={16} /></span><span className={labelled ? undefined : 'action-label'}>Revoke credential</span></>}
      triggerLabel={labelled ? undefined : 'Revoke credential'} triggerTitle={labelled ? undefined : 'Revoke credential'}>
      {(close) => (
        <div className="form">
          <p>Revoke the attendance credential for {name}? They will need a supervised replacement before recording attendance again.</p>
          <label className="field">
            Reason
            <select value={reason} onChange={(event) => setReason(event.target.value as RevocationReason)}>
              {reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button className="btn primary" disabled={pending} aria-busy={pending}
            onClick={async () => {
              const result = await run(() => personalSecurity.review(slug, credential.id, 'revoke', reason), {
                success: 'Credential revoked',
                invalidate: ['credential-directory', 'my-credentials', 'device-status', 'my-work', 'employees', 'audit-logs', 'security-indicators'],
              })
              if (result.ok) close()
            }}>
            {pending ? 'Working…' : 'Revoke credential'}
          </button>
        </div>
      )}
    </Modal>
  )
}

export function RegistrationCodeDialog({ slug, employeeId, name, replacementRequestedAt, replaceExisting = false, timezone }: {
  slug: string
  employeeId: string
  name: string
  replacementRequestedAt?: string | null
  replaceExisting?: boolean
  timezone: string
}) {
  const { run, pending } = useApiAction()
  const [issued, setIssued] = useState<RegistrationCode | null>(null)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [identityVerified, setIdentityVerified] = useState(false)
  useEffect(() => {
    if (!issued) return
    let active = true
    void import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(issued.registrationCode, { width: 220, margin: 1, errorCorrectionLevel: 'M' }),
    )
      .then((url) => { if (active) setQr(url) })
      .catch(() => { if (active) setQr('') })
    return () => { active = false }
  }, [issued])
  const replacement = replaceExisting || Boolean(replacementRequestedAt)
  const label = replacement ? 'Authorise replacement device' : 'Register attendance device'
  return (
    <Modal label={label} triggerClassName="btn primary icon-action"
      triggerContent={<><span className="action-icon" aria-hidden="true"><Smartphone size={16} /></span><span className="action-label">{label}</span></>}
      triggerLabel={label} triggerTitle={label}>
      {() => (
        <div className="form">
          <p>
            Verify {name}’s identity in person before issuing a code. The code is single use and
            expires five minutes after it is issued. The employee must enter it on the attendance
            phone they intend to use.
          </p>
          {replacement && (
            <p className="notice">
              {replacementRequestedAt && <>{name} requested a replacement on {when(replacementRequestedAt, timezone)}. </>}
              Approving the replacement revokes any previously approved device.
            </p>
          )}
          {issued ? (
            <>
              <p>Show this one-time code or QR only to {name}. Do not email it or save it.</p>
              <output className="registration-code" aria-label="One-time registration code">{issued.registrationCode}</output>
              {qr && (
                <Image
                  unoptimized
                  className="registration-qr"
                  src={qr}
                  alt="Attendance registration QR code"
                  width={220}
                  height={220}
                />
              )}
              <p className="caption">Expires {when(issued.expiresAt, timezone)}. Issuing another code cancels this one.</p>
              <div className="row">
                <button type="button" className="btn outline" disabled={pending} onClick={async () => {
                  try { await navigator.clipboard.writeText(issued.registrationCode); setCopied(true) }
                  catch { setCopied(false) }
                }}><Copy size={16} /> {copied ? 'Copied' : 'Copy code'}</button>
                <button type="button" className="btn outline" disabled={pending} onClick={() => {
                  setIssued(null)
                  setIdentityVerified(false)
                  setCopied(false)
                }}>Issue a fresh code</button>
                <Action compact icon={<X size={16} />} label="Cancel registration"
                  success="Registration cancelled"
                  confirm={`Cancel the registration code for ${name}? Any pending enrolment will be removed. Approved devices stay active.`}
                  submit={() => personalSecurity.cancelRegistrationCode(slug, employeeId)}
                  refresh={['credential-directory', 'my-credentials', 'device-status', 'my-work', 'employees']} />
              </div>
            </>
          ) : (
            <>
            <label className="field confirmation-check">
              <span><input type="checkbox" checked={identityVerified}
                onChange={(event) => setIdentityVerified(event.target.checked)} /> I verified {name}’s identity in person.</span>
            </label>
            <button className="btn primary" disabled={pending || !identityVerified} aria-busy={pending} onClick={async () => {
              const result = await run(() => personalSecurity.registrationCode(slug, employeeId, replaceExisting), {
                success: 'Registration code issued',
                invalidate: ['credential-directory', 'my-credentials', 'device-status', 'my-work', 'employees'],
              })
              if (result.ok) setIssued(result.data)
            }}>
              {pending ? 'Generating…' : 'Generate one-time code'}
            </button>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

/** A secondary shortcut, so an icon with a tooltip and an accessible name. */
function SecuritySettingsLink({ slug }: { slug: string }) {
  const label = 'Attendance security settings'
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            className="icon-link"
            href={`/workspace/${encodeURIComponent(slug)}/settings`}
            aria-label={label}
          />
        }
      >
        <ShieldCheck size={19} aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * Employer-facing attendance device status and actions.
 */
export function EmployerDeviceSection({ employeeId, employeeName, timezone, replacementRequestedAt, compact = false }: {
  employeeId: string
  employeeName: string
  timezone: string
  replacementRequestedAt?: string | null
  compact?: boolean
}) {
  const { slug, member, owner } = useShell()
  const keys = useCredentialDirectory(slug, DATA_SOURCE === 'api')
  const ownRecord = member?.employeeId === employeeId
  const rows = (keys.data ?? []).filter((key) => key.employeeId === employeeId)
  const current = currentCredential(rows)
  const approved = rows.find((key) => key.status === 'approved')
  const replacementRequested = Boolean(replacementRequestedAt)
  const canIssueCode = !current || current.status === 'rejected' ||
    (replacementRequested && (current.status === 'approved' || current.status === 'revoked'))
  // Settings is an owner-only page, so only owners get the shortcut.
  const heading = <div className="device-section-head">
    <h3>Attendance device</h3>
    {owner && !compact && <SecuritySettingsLink slug={slug} />}
  </div>
  const intro = <p>
    Nthawi issues the Attendance Device ID after the employee verifies their device. Incomplete attendance setup stays visible
    here and in the employee’s dashboard.
  </p>
  if (compact) return <section className="device-section">
    {heading}{intro}
    {DATA_SOURCE !== 'api' ? <p className="caption">Device registration is available with the connected API.</p> :
      waiting(keys) ? <Wait queries={[keys]} inline /> : current ? <DeviceFacts credential={current} timezone={timezone} /> :
        <p><Status value="not_registered" /> No attendance device registered for {employeeName} yet.</p>}
  </section>

  return <section className="panel device-section">
    {heading}{intro}
    {DATA_SOURCE !== 'api' ? <p className="caption">Device registration is available with the connected API.</p> :
      waiting(keys) ? <Wait queries={[keys]} inline /> : <>
        {current?.status === 'pending' && approved ? <>
          <DeviceFacts credential={approved} timezone={timezone} />
          <p role="status"><Status value="pending" /> Replacement registration is awaiting approval. The approved device stays active until the replacement is approved.</p>
        </> : current ? <DeviceFacts credential={current} timezone={timezone} /> :
          <p><Status value="not_registered" /> No attendance device registered for {employeeName} yet.</p>}
        <div className="row review-actions">
          {!ownRecord ? <>
            {canIssueCode ? <RegistrationCodeDialog slug={slug} employeeId={employeeId} name={employeeName}
              replacementRequestedAt={replacementRequestedAt} timezone={timezone} /> :
              current?.status === 'approved' && <span className="caption">Ask the employee to request a replacement before issuing a new code.</span>}
            {current?.status === 'pending' && <>
              <Action compact icon={<Check size={16} />} label="Approve registration"
                success="Registration approved"
                confirm={`Did you confirm this request with ${employeeName}? Approve this device?`}
                submit={() => personalSecurity.review(slug, current.id, 'approve')}
                refresh={['credential-directory', 'my-credentials', 'device-status', 'my-work', 'employees', 'audit-logs', 'security-indicators']} />
              <Action compact icon={<X size={16} />} label="Reject registration"
                success="Registration rejected"
                confirm={`Reject this registration for ${employeeName}?`}
                submit={() => personalSecurity.review(slug, current.id, 'reject')}
                refresh={['credential-directory', 'my-credentials', 'device-status', 'my-work', 'employees', 'audit-logs', 'security-indicators']} />
            </>}
            {current?.status === 'approved' && <RevokeDevice labelled slug={slug} credential={current} name={employeeName} />}
          </> : <p className="caption">Independent review required. Another authorised employer must approve or revoke this device.</p>}
          {current?.status === 'pending' && <Action compact icon={<X size={16} />} label="Cancel registration"
            success="Registration cancelled"
            confirm={`Cancel the pending registration for ${employeeName}? An approved device stays active.`}
            submit={() => personalSecurity.cancelRegistrationCode(slug, employeeId)}
            refresh={['credential-directory', 'my-credentials', 'device-status', 'my-work', 'employees']} />}
        </div>
      </>}
  </section>
}

/**
 * One-time employee device setup without raw device IDs or technical identifiers.
 */
export function EmployeeDeviceSetup({ policy, timezone, keys, deviceStatus, employee, refreshWork }: {
  policy?: SecurityPolicy
  timezone: string
  keys: ReturnType<typeof useEmployeeCredentials>
  deviceStatus?: ReturnType<typeof useDeviceStatus>
  employee: Employee
  refreshWork: () => Promise<unknown>
}) {
  const { slug } = useShell()
  const { run, pending } = useApiAction()
  const registration = useRef<AbortController | null>(null)
  useEffect(() => () => registration.current?.abort(), [])
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [checking, setChecking] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const resolved = resolveDeviceRegistration(employee, policy, keys, deviceStatus?.data)
  const state = resolved?.detail ?? employee.attendanceRegistrationState
  const { replacementRequestedAt } = employee
  const credentials = keys.data ?? []
  const usable = usableCredential(credentials, policy)
  // Registration progress and attendance readiness are separate. During
  // supervised replacement, the old approved key remains usable until the
  // employer approves its replacement. Never treat a pending key as approved.
  const approved = resolved
    ? (resolved.canClockInWithDevice ? usable : undefined)
    : usable
  const pendingCredential = credentials.find((key) => key.status === 'pending')
  const pendingApproval = state ? state === 'pending_approval' : Boolean(pendingCredential)
  const automatic = Boolean(resolved?.automaticAvailable && !approved && !pendingApproval)
  const activeCode = !automatic && state === 'pending_registration'
  const replacement = Boolean(replacementRequestedAt) || resolved?.status === 'revoked' || state === 'revoked' || state === 'replacement_required'
  const historical = currentCredential(credentials)
  const available = supportsVerification()

  async function checkStatus() {
    setChecking(true)
    try {
      await Promise.all([
        refreshWork(),
        keys.mutate(),
        ...(deviceStatus ? [deviceStatus.mutate()] : []),
      ])
    } finally {
      setChecking(false)
    }
  }

  const verify = async () => {
    if (pending || registration.current || (!activeCode && !automatic)) return
    const candidate = code.trim()
    if (!automatic && !/^[A-Za-z0-9_-]{22}$/.test(candidate)) {
      setMessage('Enter the full one-time code from your employer.')
      return
    }
    const controller = new AbortController()
    registration.current = controller
    setVerifying(true)
    setMessage('')
    const result = await run(async () => {
      const credential = await registerCredential(slug, automatic ? null : candidate, controller.signal)
      await keys.mutate((rows) => [credential, ...(rows ?? []).filter((key) => key.id !== credential.id)], false)
      return credential
    }, {
      success: 'Device verification sent for approval',
      invalidate: ['my-work', 'device-status', 'my-credentials', 'credential-directory'],
      onError: (error) => {
        if (controller.signal.aborted) return
        setMessage(isNotFoundError(error)
          ? 'Device registration is unavailable in this workspace. Ask your employer to contact support.'
          : describeError(error).description)
      },
    })
    registration.current = null
    setVerifying(false)
    if (result.ok) setCode('')
  }
  const unsupported = <div className="notice" role="status">
      <strong>This browser cannot verify an attendance device.</strong>
      <p>Use a supported phone in a secure browser, or ask your employer for an attendance exception.</p>
      <Link className="text-link" href={EXCEPTION_URL}>Request an attendance exception →</Link>
    </div>
  const registrationForm = () => !available ? unsupported : <>
    <p className="caption">Enter the code from your employer on the phone you’ll use for attendance.</p>
    <form className="form" onSubmit={(event) => { event.preventDefault(); void verify() }}>
      <label className="field">
        One-time registration code
        <input value={code} onChange={(event) => { setCode(event.target.value); setMessage('') }}
          autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} disabled={pending} required />
      </label>
      <button className="btn primary" type="submit" disabled={pending || !code.trim()} aria-busy={pending}>
        {pending ? 'Verifying with your device…' : 'Verify attendance device'}
      </button>
    </form>
  </>

  const checkButton = (label: string) => <button type="button" className="btn outline"
    disabled={checking || pending} aria-busy={checking} onClick={() => void checkStatus()}>
    <RefreshCw size={16} aria-hidden="true" /> {checking ? 'Checking…' : label}
  </button>

  const requestReplacement = <button type="button" className="btn outline" disabled={pending} onClick={async () => {
    setMessage('')
    await run(() => personalSecurity.requestReplacement(slug), {
      success: 'Replacement requested · your employer will review it',
      invalidate: ['employees', 'my-credentials', 'device-status', 'my-work'],
      onError: (error) => setMessage(describeError(error).description),
    })
  }}>Request a replacement</button>

  const content = (): ReactNode => {
    const statusSummary: DeviceRegistrationSummary = resolved ?? {
      status: approved ? 'registered' : pendingApproval ? 'pending' : historical?.status === 'revoked' ? 'revoked' : 'required',
      detail: state ?? 'not_registered',
      policy: policy ?? 'required',
      deviceRequired: policy !== 'optional',
      canClockInWithDevice: Boolean(approved),
      approvedDeviceReference: null,
      revocationReason: null,
    }

    if (approved) return <>
      <h2>Device registered</h2>
      <p className="caption" role="status">{DEVICE_STATUS_LABEL.registered}</p>
      <EmployeeDeviceFacts summary={{ ...statusSummary, status: 'registered' }} credential={approved} timezone={timezone} />
      {pendingApproval && <p role="status">Registration pending. A replacement device is waiting for employer approval.</p>}
      {activeCode || verifying ? registrationForm() : <>
        {replacementRequestedAt && !pendingApproval && <p role="status">Ask your employer for a replacement code.</p>}
        <div className="row">
          <Link className="btn primary" href="/employee/home">Continue to dashboard →</Link>
          {pendingApproval ? checkButton('Check approval status')
            : replacementRequestedAt ? checkButton('Check registration status')
            : requestReplacement}
        </div>
      </>}
    </>
    if (pendingApproval) return <>
      <h2>Registration pending</h2>
      <p className="caption" role="status">
        {DEVICE_STATUS_LABEL.pending} Your employer must approve this device before you can use it to record attendance.
      </p>
      <EmployeeDeviceFacts summary={statusSummary} credential={pendingCredential} timezone={timezone} />
      <div className="row">
        {checkButton('Check approval status')}
        <Link className="text-link" href="/employee/home">Continue to dashboard →</Link>
      </div>
    </>
    return <>
      <h2>{replacement ? 'Set up replacement device' : 'Set up your attendance device'}</h2>
      <p className="caption" role="status">
        {DEVICE_STATUS_LABEL[statusSummary.status]}
      </p>
      {statusSummary.status === 'revoked' && <p role="status"><Status value="revoked" /> Device registration revoked.</p>}
      {historical?.status === 'rejected' && <p role="status"><Status value="rejected" /> Your previous registration was not approved.</p>}
      {automatic ? available ? <>
        <p>Use the phone you’ll clock in with. Confirm with your fingerprint, face or screen lock. We’ll ask your employer to approve it.</p>
        <button className="btn primary" type="button" disabled={pending || verifying} onClick={() => void verify()}>
          {verifying ? 'Waiting for your phone…' : 'Register this device'}
        </button>
      </> : unsupported : activeCode || verifying ? registrationForm() : <>
        <p className="caption">Ask your employer to verify your identity and issue a one-time {replacement ? 'replacement' : 'registration'} code.</p>
        {available ? checkButton('Check registration status') : unsupported}
      </>}
      {!replacementRequestedAt && (statusSummary.status === 'revoked' || historical?.status === 'revoked' || historical?.status === 'approved') &&
        !activeCode && <div className="row">{requestReplacement}</div>}
    </>
  }
  return <section className="panel device-setup" id="attendance-registration">
    <p className="eyebrow">Attendance device</p>
    {policy === 'optional' && !approved && <p className="caption">Your workplace currently allows optional device registration.</p>}
    {DATA_SOURCE !== 'api' ? <p className="caption">Device registration is available with the connected API.</p>
      : waiting(keys) || keys.error ? <Wait queries={[keys]} message="Checking device status…" inline /> : content()}
    {message && <p className="error" role="alert">{message}</p>}
    {DATA_SOURCE === 'api' && <DeviceChecks registered={Boolean(approved || pendingApproval)}
      approved={Boolean(approved)} optional={policy === 'optional'} />}
  </section>
}

type DeviceStatusProps = {
  policy?: SecurityPolicy
  credentials: ReturnType<typeof useEmployeeCredentials>
  deviceStatus?: DeviceRegistrationSummary
  employee: Employee
}

export function HomeDeviceStatus({ policy, credentials, deviceStatus, employee }: DeviceStatusProps) {
  const resolved = resolveDeviceRegistration(employee, policy, credentials, deviceStatus)
  if (!resolved && credentials.error) return <p className="readiness" role="alert">Device status could not be checked.</p>
  if (!resolved && !credentials.data) return <p className="readiness" role="status">Checking device status…</p>
  if (!resolved) return null

  if (resolved.automaticAvailable && resolved.deviceRequired) return <section className="readiness readiness-stack home-device" aria-label="Device registration">
    <strong>Set up your phone for attendance</strong>
    <p>Confirm this device and we’ll send your employer a request for approval.</p>
    <Link className="btn primary readiness-action" href={DEVICE_URL}>Register this device</Link>
  </section>
  if (resolved.status === 'registered' && resolved.canClockInWithDevice) {
    return <p className="readiness ready" role="status"><Check size={16} aria-hidden="true" /> {DEVICE_STATUS_LABEL.registered}</p>
  }
  if (resolved.status === 'pending' && resolved.detail === 'pending_approval') {
    return <p className="readiness" role="status">{DEVICE_STATUS_LABEL.pending} Awaiting employer approval.</p>
  }
  if (!resolved.deviceRequired && resolved.status === 'required') return null

  return (
    <section className="readiness readiness-stack home-device" aria-label="Device registration">
      <strong>{DEVICE_STATUS_LABEL[resolved.status]}</strong>
      <p>
        {resolved.status === 'revoked'
          ? 'Ask your employer to authorise a replacement device.'
          : resolved.detail === 'pending_registration'
            ? 'Open device setup to verify your attendance device.'
            : 'Ask your employer to verify your identity and issue a registration code.'}
      </p>
      <Link className="btn primary readiness-action" href={DEVICE_URL}>
        {resolved.status === 'revoked' ? 'Manage device' : 'Open device setup'}
      </Link>
    </section>
  )
}

/** Readiness shown before clock actions. */
export function AttendanceReadiness({ policy, credentials, deviceStatus, employee }: DeviceStatusProps) {
  if (DATA_SOURCE !== 'api') return null
  const resolved = resolveDeviceRegistration(employee, policy, credentials, deviceStatus)
  if (!resolved && credentials.error) return <p className="readiness" role="alert">
    Attendance device status could not be checked. Try again before recording attendance.
  </p>
  if (!resolved && credentials.data === undefined) return <p className="readiness" role="status">Checking attendance readiness…</p>
  if (!policy && !resolved) return <p className="readiness" role="status">Checking your workplace attendance requirements…</p>

  if (resolved?.canClockInWithDevice && (
    resolved.status === 'registered' || Boolean(usableCredential(credentials.data, policy))
  )) {
    return <p className="readiness ready" role="status">
      <Check size={16} aria-hidden="true" /> {DEVICE_STATUS_LABEL.registered}
    </p>
  }
  if (resolved && !resolved.deviceRequired && resolved.canClockInWithDevice) {
    return <p className="readiness ready" role="status">
      <Check size={16} aria-hidden="true" /> Device verification is optional
    </p>
  }
  if (resolved?.automaticAvailable) return <section className="readiness readiness-stack">
    <strong>Register your phone before clocking in</strong>
    <Link className="btn primary readiness-action" href={DEVICE_URL}>Register this device</Link>
  </section>
  if (resolved?.status === 'pending') {
    return (
      <section className="readiness readiness-stack" role="status">
        <strong>{DEVICE_STATUS_LABEL.pending}</strong>
        <p>
          {resolved.detail === 'pending_approval'
            ? 'Your registration is awaiting employer approval.'
            : 'Ask your employer for your code and open device setup to finish verification.'}
        </p>
        <Link className="btn outline readiness-action" href={DEVICE_URL}>
          Open device setup
        </Link>
      </section>
    )
  }
  return (
    <section className="readiness readiness-stack" role="alert">
      <strong>Attendance device registration required</strong>
      {resolved?.status === 'revoked' && <p className="caption">{DEVICE_STATUS_LABEL.revoked}</p>}
      <p>Ask your employer to verify your identity and issue a registration code.</p>
      <Link className="btn primary readiness-action" href={DEVICE_URL}>
        Open device setup
      </Link>
    </section>
  )
}
