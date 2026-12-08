'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, RefreshCw, ShieldCheck, Smartphone, X } from 'lucide-react'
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
import type { Employee } from '@/lib/domain/types'
import { formatDateTime } from '@/lib/time'
import { useShell } from './shell'
import { Action, Modal, Status, Wait, waiting } from './work-ui'

const EXCEPTION_URL = '/employee/history?action=credential-exception'
const DEVICE_URL = '/employee/device-setup'

export function useEmployeeCredentials(slug: string, enabled = true) {
  return useApiQuery(enabled && DATA_SOURCE === 'api' ? ['my-credentials', slug] : null,
    () => personalSecurity.mine(slug), {
      refreshInterval: (rows) => rows?.some((row) => row.status === 'pending') ? 15_000 : 0,
    })
}

export function useCredentialDirectory(slug: string, enabled = true) {
  return useApiQuery(enabled && DATA_SOURCE === 'api' ? ['credential-directory', slug] : null,
    () => personalSecurity.directory(slug), {
      refreshInterval: (rows) => rows?.some((row) => row.status === 'pending') ? 15_000 : 0,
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

export function canRecordAttendance(employee: Employee, policy: SecurityPolicy | undefined, keys: ReturnType<typeof useEmployeeCredentials>) {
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

/** Only values returned by the backend are shown as device details. */
export function DeviceFacts({ credential, timezone }: { credential: PersonalCredential; timezone: string }) {
  return (
    <dl className="device-facts">
      <dt>Attendance status</dt>
      <dd><Status value={credential.status} /></dd>
      <dt>Nthawi Attendance Device ID</dt>
      <dd><code>{credential.attendanceDeviceId ?? credential.id}</code></dd>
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

export function RevokeDevice({ slug, credential, name }: { slug: string; credential: PersonalCredential; name: string }) {
  const { run, pending } = useApiAction()
  const [reason, setReason] = useState<RevocationReason>('employer_decision')
  const reasons: [RevocationReason, string][] = [
    ['lost', 'Phone lost'],
    ['damaged', 'Phone damaged'],
    ['compromised', 'Credential compromised'],
    ['employer_decision', 'Employer decision'],
  ]
  return (
    <Modal label="Revoke credential" triggerClassName="btn outline icon-action"
      triggerContent={<><span className="action-icon" aria-hidden="true"><ShieldCheck size={16} /></span><span className="action-label">Revoke credential</span></>}
      triggerLabel="Revoke credential" triggerTitle="Revoke credential">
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
                invalidate: ['credential-directory', 'my-credentials', 'employees', 'audit-logs', 'security-indicators'],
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
    // The QR encodes only the backend-issued enrolment code, never a device ID.
    // Load the encoder only when a code is actually shown, not on every employee page.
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
                  refresh={['credential-directory', 'my-credentials', 'employees']} />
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
                invalidate: ['credential-directory', 'my-credentials', 'employees'],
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

/**
 * Employer-facing attendance device status and actions. Used by the employee
 * detail view and by the Add/Edit Employee workflow. No device value is
 * entered or invented here; the Device ID comes from the credential directory.
 */
export function EmployerDeviceSection({ employeeId, employeeName, timezone, replacementRequestedAt, compact = false }: {
  employeeId: string
  employeeName: string
  timezone: string
  replacementRequestedAt?: string | null
  compact?: boolean
}) {
  const { slug, member } = useShell()
  const keys = useCredentialDirectory(slug, DATA_SOURCE === 'api')
  const ownRecord = member?.employeeId === employeeId
  const rows = (keys.data ?? []).filter((key) => key.employeeId === employeeId)
  const current = currentCredential(rows)
  const approved = rows.find((key) => key.status === 'approved')
  const replacementRequested = Boolean(replacementRequestedAt)
  const canIssueCode = !current || current.status === 'rejected' ||
    (replacementRequested && (current.status === 'approved' || current.status === 'revoked'))
  const heading = <h3>Attendance device</h3>
  const intro = <p>
    Nthawi issues the Attendance Device ID after the employee verifies their device. You can save
    the employee record now and register the device later. Incomplete attendance setup stays visible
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
                confirm={`Confirm that you verified ${employeeName}'s identity in person, then approve this registration?`}
                submit={() => personalSecurity.review(slug, current.id, 'approve')}
                refresh={['credential-directory', 'my-credentials', 'employees', 'audit-logs', 'security-indicators']} />
              <Action compact icon={<X size={16} />} label="Reject registration"
                success="Registration rejected"
                confirm={`Reject this registration for ${employeeName}?`}
                submit={() => personalSecurity.review(slug, current.id, 'reject')}
                refresh={['credential-directory', 'my-credentials', 'employees', 'audit-logs', 'security-indicators']} />
            </>}
            {current?.status === 'approved' && <RevokeDevice slug={slug} credential={current} name={employeeName} />}
          </> : <p className="caption">Independent review required. Another authorised employer must approve or revoke this device.</p>}
          {current?.status === 'pending' && <Action compact icon={<X size={16} />} label="Cancel registration"
            success="Registration cancelled"
            confirm={`Cancel the pending registration for ${employeeName}? An approved device stays active.`}
            submit={() => personalSecurity.cancelRegistrationCode(slug, employeeId)}
            refresh={['credential-directory', 'my-credentials', 'employees']} />}
          <Link className="text-link" href={`/workspace/${encodeURIComponent(slug)}/settings`}>
            Attendance Security settings →
          </Link>
        </div>
      </>}
  </section>
}

/**
 * One-time employee device setup. An existing approved credential never
 * triggers this step; a lost or unavailable device uses an employer-supervised
 * replacement instead of a silent new registration.
 */
export function EmployeeDeviceSetup({ policy, timezone, keys, employee, refreshWork }: {
  policy?: SecurityPolicy
  timezone: string
  keys: ReturnType<typeof useEmployeeCredentials>
  employee: Employee
  refreshWork: () => Promise<unknown>
}) {
  const { slug } = useShell()
  const { run, pending } = useApiAction()
  const registration = useRef<AbortController | null>(null)
  useEffect(() => () => registration.current?.abort(), [])
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [setupReplacement, setSetupReplacement] = useState(false)
  const [checking, setChecking] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const { attendanceRegistrationState: state, replacementRequestedAt } = employee
  const credentials = keys.data ?? []
  const usable = usableCredential(credentials, policy)
  const approved = state && (!employee.attendanceReady || usable?.attendanceDeviceId !== employee.approvedAttendanceDeviceId)
    ? undefined : usable
  const pendingCredential = credentials.find((key) => key.status === 'pending')
  const pendingApproval = state ? state === 'pending_approval' : Boolean(pendingCredential)
  const activeCode = state === 'pending_registration'
  const replacement = Boolean(replacementRequestedAt) || state === 'revoked' || state === 'replacement_required'
  const historical = currentCredential(credentials)
  const available = supportsVerification()

  async function checkStatus() {
    setChecking(true)
    try {
      await Promise.all([refreshWork(), keys.mutate()])
    } finally {
      setChecking(false)
    }
  }

  const verify = async () => {
    if (pending || registration.current) return
    const candidate = code.trim()
    if (!/^[A-Za-z0-9_-]{22}$/.test(candidate)) {
      setMessage('Enter the full one-time code from your employer.')
      return
    }
    const controller = new AbortController()
    registration.current = controller
    setVerifying(true)
    setMessage('')
    const result = await run(async () => {
      const credential = await registerCredential(slug, candidate, controller.signal)
      await keys.mutate((rows) => [credential, ...(rows ?? []).filter((key) => key.id !== credential.id)], false)
      return credential
    }, {
      success: 'Device verification sent for approval',
      invalidate: ['my-work', 'my-credentials', 'credential-directory'],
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
      invalidate: ['employees', 'my-credentials', 'my-work'],
      onError: (error) => setMessage(describeError(error).description),
    })
  }}>Request a replacement</button>

  const content = (): ReactNode => {
    if (approved) return <>
      <h2>Attendance Ready</h2>
      <p className="caption" role="status">Your attendance device is approved.</p>
      <DeviceFacts credential={approved} timezone={timezone} />
      {pendingApproval && <p role="status">A replacement device is waiting for employer approval.
        {pendingCredential && <> Device ID <code>{pendingCredential.attendanceDeviceId ?? pendingCredential.id}</code></>}
      </p>}
      {activeCode || (!state && setupReplacement) || verifying ? registrationForm() : <>
        {replacementRequestedAt && !pendingApproval && <p role="status">Ask your employer for a replacement code.</p>}
        <div className="row">
          <Link className="btn primary" href="/employee/home">Continue to dashboard →</Link>
          {pendingApproval ? checkButton('Check approval status')
            : replacementRequestedAt ? state ? checkButton('Check registration status')
              : <button type="button" className="btn outline" onClick={() => setSetupReplacement(true)}>Enter replacement code</button>
            : requestReplacement}
        </div>
      </>}
    </>
    if (pendingApproval) return <>
      <h2>Device Verification pending</h2>
      <p className="caption" role="status">Your employer must approve this device before you can use it to record attendance.</p>
      {pendingCredential && <DeviceFacts credential={pendingCredential} timezone={timezone} />}
      <div className="row">
        {checkButton('Check approval status')}
        <Link className="text-link" href="/employee/home">Continue to dashboard →</Link>
      </div>
    </>
    return <>
      <h2>{replacement ? 'Set up replacement device' : 'Set up your attendance device'}</h2>
      {historical?.status === 'revoked' && <p role="status"><Status value="revoked" /> Your previous device was revoked.</p>}
      {historical?.status === 'rejected' && <p role="status"><Status value="rejected" /> Your previous registration was not approved.</p>}
      {activeCode || !state || verifying ? registrationForm() : <>
        <p className="caption">Ask your employer to verify your identity and issue a one-time {replacement ? 'replacement' : 'registration'} code.</p>
        {available ? checkButton('Check registration status') : unsupported}
      </>}
      {!replacementRequestedAt && (historical?.status === 'revoked' || historical?.status === 'approved') &&
        !activeCode && <div className="row">{requestReplacement}</div>}
    </>
  }
  return <section className="panel device-setup" id="attendance-registration">
    <p className="eyebrow">Attendance device</p>
    {policy === 'optional' && !approved && <p className="caption">Your workplace currently allows optional device registration.</p>}
    {DATA_SOURCE !== 'api' ? <p className="caption">Device registration is available with the connected API.</p>
      : waiting(keys) || keys.error ? <Wait queries={[keys]} message="Checking device status…" inline /> : content()}
    {message && <p className="error" role="alert">{message}</p>}
  </section>
}

type DeviceStatusProps = {
  policy?: SecurityPolicy
  credentials: ReturnType<typeof useEmployeeCredentials>
  employee: Employee
}

export function HomeDeviceStatus({ policy, credentials, employee }: DeviceStatusProps) {
  const state = employee.attendanceRegistrationState
  if (!state && credentials.error) return <p className="readiness" role="alert">Device status could not be checked.</p>
  if (!state && !credentials.data) return <p className="readiness" role="status">Checking device status…</p>
  if (canRecordAttendance(employee, policy, credentials) &&
    (state ? employee.approvedAttendanceDeviceId : usableCredential(credentials.data, policy))) {
    return <p className="readiness ready" role="status"><Check size={16} aria-hidden="true" /> Attendance device approved.</p>
  }
  if (state === 'pending_approval' || (!state && credentials.data?.some((key) => key.status === 'pending'))) {
    return <p className="readiness" role="status">Device registration is awaiting employer approval.</p>
  }
  const replacement = state === 'revoked' || state === 'replacement_required'
  if (policy === 'optional' && state !== 'pending_registration' && !replacement) return null
  return <section className="readiness home-device" aria-label="Device registration">
    <p>{replacement ? 'Ask your employer to authorise a replacement device.'
      : !state || state === 'pending_registration' ? 'Register your device to record attendance.'
      : 'Ask your employer for a registration code.'}</p>
    <Link className="btn primary" href={DEVICE_URL}>{replacement ? 'Manage device' : 'Register device'}</Link>
  </section>
}

/** Readiness shown before clock actions. */
export function AttendanceReadiness({ policy, credentials, employee }: DeviceStatusProps) {
  if (DATA_SOURCE !== 'api') return null
  if (credentials.error) return <p className="readiness" role="alert">
    Attendance device status could not be checked. Try again before recording attendance.
  </p>
  if (credentials.data === undefined) return <p className="readiness" role="status">Checking attendance readiness…</p>
  if (!policy) return <p className="readiness" role="status">Checking your workplace attendance requirements…</p>
  const ready = canRecordAttendance(employee, policy, credentials)
  const approved = ready && (employee.approvedAttendanceDeviceId ?? usableCredential(credentials.data, policy)?.id)
  if (approved) return <p className="readiness ready" role="status">
    <Check size={16} aria-hidden="true" /> Attendance Ready · Device ID <code>{approved}</code>
  </p>
  if (ready && policy === 'optional') return <p className="readiness ready" role="status">
    <Check size={16} aria-hidden="true" /> Attendance Ready · Device Verification is optional
  </p>
  if (employee.attendanceRegistrationState === 'pending_approval' ||
    (!employee.attendanceRegistrationState && credentials.data.some((key) => key.status === 'pending'))) return <p className="readiness" role="status">
    <RefreshCw size={16} aria-hidden="true" /> Device Verification pending employer approval.{' '}
    <Link className="text-link" href={DEVICE_URL}>View status</Link>
  </p>
  return <p className="readiness" role="alert">
    Your employer needs to complete attendance device registration. Ask them to verify your identity and issue a registration code.{' '}
    <Link className="text-link" href={DEVICE_URL}>Open device setup</Link>
  </p>
}
