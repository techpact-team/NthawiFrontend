'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import QRCode from 'qrcode'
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
import { useApiAction, useApiQuery } from '@/lib/api/hooks'
import { formatDateTime } from '@/lib/time'
import { useShell } from './shell'
import { Action, Modal, Status, Wait, waiting } from './work-ui'

const EXCEPTION_URL = '/employee/history?action=credential-exception'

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
      <dd><code>{credential.id}</code></dd>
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

export function RegistrationCodeDialog({ slug, employeeId, name, replacementRequestedAt, timezone }: {
  slug: string
  employeeId: string
  name: string
  replacementRequestedAt?: string | null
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
    void QRCode.toDataURL(issued.registrationCode, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (active) setQr(url) })
      .catch(() => { if (active) setQr('') })
    return () => { active = false }
  }, [issued])
  const replacement = Boolean(replacementRequestedAt)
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
              {name} requested a replacement on {when(replacementRequestedAt, timezone)}. Issuing a
              code authorises the new device; approving its registration revokes the previous one.
            </p>
          )}
          {issued ? (
            <>
              <p>Show this one-time code or QR only to {name}. Do not email it or save it.</p>
              <output className="registration-code" aria-label="One-time registration code">{issued.registrationCode}</output>
              {qr && <img className="registration-qr" src={qr} alt="Attendance registration QR code" />}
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
              const result = await run(() => personalSecurity.registrationCode(slug, employeeId), {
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
export function EmployeeDeviceSetup({ policy, timezone, keys, replacementRequestedAt }: {
  policy?: SecurityPolicy
  timezone: string
  keys: ReturnType<typeof useEmployeeCredentials>
  replacementRequestedAt?: string | null
}) {
  const { slug } = useShell()
  const { run, pending } = useApiAction()
  const [code, setCode] = useState('')
  const [registered, setRegistered] = useState<PersonalCredential | null>(null)
  const [message, setMessage] = useState('')
  const [setupReplacement, setSetupReplacement] = useState(false)
  const credentials = keys.data ?? []
  const registeredIsListed = credentials.some((key) => key.id === registered?.id)
  const approved = credentials.find((key) => key.status === 'approved') ??
    (!registeredIsListed && registered?.status === 'approved' ? registered : undefined)
  const pendingCredential = credentials.find((key) => key.status === 'pending') ??
    (!registeredIsListed && registered?.status === 'pending' ? registered : undefined)
  const live = approved ?? pendingCredential ?? registered ?? currentCredential(credentials)
  const pendingApproval = Boolean(pendingCredential)
  const available = supportsVerification()
  const verify = async () => {
    if (!code.trim() || pending) return
    setMessage('')
    const result = await run(() => registerCredential(slug, code, new AbortController().signal), {
      success: 'Device verification sent for approval',
      invalidate: ['my-credentials', 'credential-directory'],
      onError: (error) => setMessage(error instanceof Error ? error.message : 'Device verification could not be completed.'),
    })
    if (result.ok) {
      setRegistered(result.data)
      setCode('')
      void keys.mutate()
    }
  }
  const registrationForm = (replacement = false) => <>
    <h2>{replacement ? 'Set up replacement device' : 'Set up your attendance device'}</h2>
    <p>{replacement
      ? 'Enter the single-use code your employer issued for this replacement on the attendance phone you intend to use.'
      : 'This is a one-time step. Your employer verifies your identity in person and gives you a single-use registration code.'}</p>
    {!replacement && <ol className="registration-steps">
      <li>Ask your employer for an attendance registration code.</li>
      <li>Sign in on the phone you intend to use for attendance.</li>
      <li>Enter the code, then use your screen lock or security key when your device asks.</li>
    </ol>}
    {!available ? <div className="notice" role="status">
      <strong>This browser cannot verify an attendance device.</strong>
      <p>Use a supported phone in a secure browser, or ask your employer for an attendance exception.</p>
      <Link className="text-link" href={EXCEPTION_URL}>Request an attendance exception →</Link>
    </div> : <div className="form">
      <label className="field">
        One-time registration code
        <input value={code} onChange={(event) => setCode(event.target.value)}
          autoComplete="one-time-code" maxLength={22} required />
        <small>Ask your employer for the code. Do not enter a serial number or IMEI.</small>
      </label>
      <button className="btn primary" disabled={pending || !code.trim()} aria-busy={pending} onClick={() => void verify()}>
        {pending ? 'Verifying with your device…' : 'Verify attendance device'}
      </button>
    </div>}
    {message && <p className="error" role="alert">{message}</p>}
  </>
  const content = (): ReactNode => {
    if (approved) return <>
      <h2>Attendance Ready</h2>
      <p role="status">Your attendance device is approved. You can record attendance with your workplace QR code or PIN.</p>
      <DeviceFacts credential={approved} timezone={timezone} />
      {pendingCredential && <p role="status">A replacement device is waiting for employer approval.</p>}
      <Link className="btn primary" href="/employee/home">Continue to dashboard →</Link>
      {replacementRequestedAt && !pendingCredential && (setupReplacement
        ? registrationForm(true)
        : <button type="button" className="btn outline" onClick={() => setSetupReplacement(true)}>Enter replacement code</button>)}
      {!replacementRequestedAt && <>
      <p className="caption">If you cannot access this device, request a supervised replacement.</p>
      <button className="btn outline" disabled={pending} onClick={async () => {
        const result = await run(() => personalSecurity.requestReplacement(slug), {
          success: 'Replacement requested · your employer will review it',
          invalidate: ['employees', 'my-credentials', 'my-work'],
        })
        if (!result.ok) setMessage('A replacement could not be requested yet. Ask your employer for help.')
      }}>Request a replacement</button>
      </>}
      {message && <p className="error" role="alert">{message}</p>}
    </>
    if (pendingApproval) return <>
      <h2>Device Verification pending</h2>
      <p role="status">Your device is registered. Your employer must approve it before you can record attendance. This page updates automatically.</p>
      {live && <DeviceFacts credential={live} timezone={timezone} />}
      <button className="btn outline" disabled={keys.isValidating} onClick={() => void keys.mutate()}>
        <RefreshCw size={16} /> Check approval status
      </button>{' '}
      <Link className="text-link" href="/employee/home">Continue to dashboard →</Link>
    </>
    return <>
      {registrationForm()}
      {(live || keys.data?.some((key) => key.status === 'revoked')) && !replacementRequestedAt && (
        <p>Your device is lost or unavailable? <button className="text-link" disabled={pending} onClick={async () => {
          const result = await run(() => personalSecurity.requestReplacement(slug), {
            success: 'Replacement requested · your employer will review it',
            invalidate: ['employees', 'my-credentials', 'my-work'],
          })
          if (!result.ok) setMessage('A replacement could not be requested yet. Ask your employer for help.')
        }}>Request a replacement</button></p>
      )}
      <p><Link className="text-link" href="/employee/history">History and corrections →</Link></p>
    </>
  }
  return <section className="panel" id="attendance-registration">
    <p className="eyebrow">Attendance device</p>
    {policy === 'optional' && !approved && <p className="caption">Your workplace currently allows optional device registration.</p>}
    {keys.error ? <Wait queries={[keys]} inline /> : content()}
  </section>
}

/** Compact readiness shown on the dashboard and before clock actions. */
export function AttendanceReadiness({ policy, credentials }: {
  policy?: SecurityPolicy
  credentials: ReturnType<typeof useEmployeeCredentials>
}) {
  if (DATA_SOURCE !== 'api') return null
  if (credentials.error) return <p className="readiness" role="alert">
    Attendance device status could not be checked. Try again before recording attendance.
  </p>
  if (credentials.data === undefined) return <p className="readiness" role="status">Checking attendance readiness…</p>
  if (!policy) return <p className="readiness" role="status">Checking your workplace attendance requirements…</p>
  const approved = credentials.data.find((key) => key.status === 'approved')
  if (approved) return <p className="readiness ready" role="status">
    <Check size={16} aria-hidden="true" /> Attendance Ready · Device ID <code>{approved.id}</code>
  </p>
  if (policy === 'optional') return <p className="readiness ready" role="status">
    <Check size={16} aria-hidden="true" /> Attendance Ready · Device Verification is optional
  </p>
  if (credentials.data.some((key) => key.status === 'pending')) return <p className="readiness" role="status">
    <RefreshCw size={16} aria-hidden="true" /> Device Verification pending employer approval.{' '}
    <Link className="text-link" href="/employee/device-setup">View status</Link>
  </p>
  return <p className="readiness" role="alert">
    Your employer needs to complete attendance device registration. Ask them to verify your identity and issue a registration code.{' '}
    <Link className="text-link" href="/employee/device-setup">Open device setup</Link>
  </p>
}
