'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Copy } from 'lucide-react'
import { Brand } from './brand'
import { Form, Wait } from './work-ui'
import { DATA_SOURCE, getApi } from '@/lib/api/client'
import { ApiHttpError, describeError, isTransientNetworkError } from '@/lib/api/errors'
import type { PlatformAdminActivated, PlatformAdminEnrolment } from '@/lib/domain/types'
import { formatDateTime } from '@/lib/time'

const ADMIN_TOKEN_PATTERN = /^[a-zA-Z0-9_-]{43}$/

function adminInvitationErrorMessage(error: unknown) {
  if (
    error instanceof ApiHttpError &&
    (error.code === 'PLATFORM_INVITATION_INVALID' ||
      error.code === 'PLATFORM_INVITATION_EXPIRED' ||
      error.code === 'PLATFORM_INVITATION_REVOKED' ||
      error.code === 'PLATFORM_INVITATION_ALREADY_USED' ||
      error.code === 'PLATFORM_ADMIN_EXISTS' ||
      error.code === 'RATE_LIMITED')
  ) {
    return describeError(error).description
  }
  return describeError(error).description
}

export function AdminActivate({ token }: { token: string }) {
  const router = useRouter()
  const [activeToken] = useState(() => token.trim())
  const [enrolment, setEnrolment] = useState<PlatformAdminEnrolment | null>(null)
  const [activated, setActivated] = useState<PlatformAdminActivated | null>(null)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)

  const tokenFormatError =
    DATA_SOURCE === 'api' && activeToken && !ADMIN_TOKEN_PATTERN.test(activeToken)
      ? 'This administrator invitation link is invalid or incomplete. Request a fresh invitation.'
      : ''

  const preview = useSWR(
    activeToken && !tokenFormatError ? 'platform-invitation-preview' : null,
    async () => (await getApi()).previewPlatformInvitation(activeToken),
    { shouldRetryOnError: false },
  )

  useEffect(() => {
    if (!preview.data || !window.location.search.includes('token=')) return
    router.replace(window.location.pathname, { scroll: false })
  }, [preview.data, router])

  useEffect(() => {
    if (!enrolment?.otpauthUri) return
    let active = true
    void import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(enrolment.otpauthUri, { width: 220, margin: 1, errorCorrectionLevel: 'M' }),
      )
      .then((url) => {
        if (active) setQr(url)
      })
      .catch(() => {
        if (active) setQr('')
      })
    return () => {
      active = false
    }
  }, [enrolment?.otpauthUri])

  return (
    <div className="account-page">
      <Brand account />
      <main id="content" className="account-card">
        <p className="eyebrow">Administration</p>
        <h1>Super Admin activation</h1>
        {!activeToken ? (
          <div className="notice" role="alert">
            <strong>Invitation link required</strong>
            <p>Open the complete administrator invitation link from your email to continue.</p>
            <Link className="text-link" href="/admin/sign-in">
              Go to Super Admin sign in →
            </Link>
          </div>
        ) : tokenFormatError ? (
          <div className="notice" role="alert">
            <strong>Invalid invitation</strong>
            <p>{tokenFormatError}</p>
            <Link className="text-link" href="/admin/sign-in">
              Go to Super Admin sign in →
            </Link>
          </div>
        ) : activated ? (
          <div role="status">
            <p>
              <strong>Super Admin access activated</strong> for {activated.email}.
            </p>
            <p className="caption">
              Sign in with your password and a fresh six-digit authenticator code.
            </p>
            <Link className="btn primary" href="/admin/sign-in">
              Go to Super Admin sign in
            </Link>
          </div>
        ) : !preview.data ? (
          isTransientNetworkError(preview.error) ? (
            <Wait queries={[preview]} message="Verifying administrator invitation…" />
          ) : preview.error ? (
            <div className="notice" role="alert">
              <strong>Administrator invitation unavailable</strong>
              <p>{adminInvitationErrorMessage(preview.error)}</p>
              <Link className="text-link" href="/admin/sign-in">
                Go to Super Admin sign in →
              </Link>
            </div>
          ) : (
            <Wait queries={[preview]} message="Verifying administrator invitation…" />
          )
        ) : !enrolment ? (
          <>
            <p>
              <strong>{preview.data.fullName}</strong> ({preview.data.email})
            </p>
            <p className="caption">
              Email ownership will be verified and mandatory authenticator MFA enrolled before access
              is activated. Invitation expires{' '}
              <time dateTime={preview.data.expiresAt}>
                {formatDateTime(preview.data.expiresAt, 'UTC')} UTC
              </time>
              .
            </p>
            {preview.data.mfaEnrolmentStarted && (
              <p className="notice" role="status">
                Authenticator enrolment was previously started. Confirm your password to display a
                fresh setup key and complete verification.
              </p>
            )}
            <Form
              fields={[
                {
                  name: 'password',
                  label: preview.data.hasExistingAccount
                    ? 'Existing account password'
                    : 'Establish password',
                  type: 'password',
                  min: 12,
                  maxLength: 128,
                  autoComplete: preview.data.hasExistingAccount
                    ? 'current-password'
                    : 'new-password',
                  hint: preview.data.hasExistingAccount
                    ? 'Verify your existing Nthawi account password (12–128 characters).'
                    : 'Use 12 to 128 characters.',
                },
                ...(!preview.data.hasExistingAccount
                  ? [
                      {
                        name: 'confirmPassword',
                        label: 'Confirm password',
                        type: 'password',
                        min: 12,
                        maxLength: 128,
                        autoComplete: 'new-password',
                      },
                    ]
                  : []),
              ]}
              validate={(v) => {
                if (v.password.length < 12 || v.password.length > 128) {
                  return 'Password must be between 12 and 128 characters.'
                }
                if (!preview.data!.hasExistingAccount && v.password !== v.confirmPassword) {
                  return 'Passwords do not match.'
                }
              }}
              submit={async (api, v) => {
                const res = await api.enrolPlatformInvitation({
                  token: activeToken,
                  password: v.password,
                })
                setEnrolment(res)
                return res
              }}
              button="Continue to authenticator setup"
            />
          </>
        ) : (
          <>
            <p>
              Scan this QR code or enter the manual key in your authenticator app for{' '}
              <strong>{enrolment.accountName}</strong> ({enrolment.issuer}).
            </p>
            {qr && (
              <Image
                unoptimized
                className="registration-qr"
                src={qr}
                alt="Super Admin authenticator QR code"
                width={220}
                height={220}
              />
            )}
            <output className="registration-code" aria-label="Authenticator manual setup key">
              {enrolment.secret}
            </output>
            <div className="row" style={{ marginTop: '0.75rem', marginBottom: '0.75rem' }}>
              <button
                type="button"
                className="btn outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(enrolment.secret)
                    setCopied(true)
                  } catch {
                    setCopied(false)
                  }
                }}
              >
                <Copy size={16} aria-hidden="true" /> {copied ? 'Copied' : 'Copy setup key'}
              </button>
            </div>
            <Form
              fields={[
                {
                  name: 'otp',
                  label: 'Authenticator code',
                  inputMode: 'numeric',
                  pattern: '\\d{6}',
                  maxLength: 6,
                  autoComplete: 'one-time-code',
                  hint: 'Enter the current six-digit code from your authenticator app to activate Super Admin access.',
                },
              ]}
              validate={(v) => {
                if (!/^\d{6}$/.test(v.otp)) {
                  return 'Authenticator code must be exactly 6 digits.'
                }
              }}
              submit={async (api, v) => {
                const res = await api.activatePlatformInvitation({
                  token: activeToken,
                  otp: v.otp,
                })
                setActivated(res)
                return res
              }}
              button="Verify MFA and activate"
            />
          </>
        )}
        <div className="account-links">
          <Link href="/admin/sign-in">← Back to Super Admin sign in</Link>
        </div>
      </main>
    </div>
  )
}

export function AdminForgotPassword() {
  const [message, setMessage] = useState('')

  return (
    <div className="account-page">
      <Brand account />
      <main id="content" className="account-card">
        <p className="eyebrow">Administration</p>
        <h1>Super Admin recovery</h1>
        {message ? (
          <div role="status">
            <p>{message}</p>
            <Link className="text-link" href="/admin/sign-in">
              Go to Super Admin sign in →
            </Link>
          </div>
        ) : (
          <>
            <p className="caption">
              Enter your Super Admin email address. Authenticator verification (TOTP) remains
              mandatory when setting a new password.
            </p>
            <Form
              fields={[
                {
                  name: 'email',
                  label: 'Email address',
                  type: 'email',
                  maxLength: 254,
                  autoComplete: 'email',
                },
              ]}
              submit={async (api, v) => {
                await api.requestPlatformPasswordReset({ email: v.email })
                setMessage(
                  'Recovery request accepted. If this email belongs to an active Super Admin, recovery instructions have been queued for delivery. Acceptance of this request does not confirm inbox delivery.',
                )
              }}
              button="Send recovery link"
            />
          </>
        )}
        <div className="account-links">
          <Link href="/admin/sign-in">← Back to Super Admin sign in</Link>
        </div>
      </main>
    </div>
  )
}

export function AdminResetPassword({ token }: { token: string }) {
  const router = useRouter()
  const [activeToken] = useState(() => token.trim())
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!activeToken || !window.location.search.includes('token=')) return
    router.replace(window.location.pathname, { scroll: false })
  }, [activeToken, router])

  const tokenError =
    DATA_SOURCE === 'api' && activeToken && !ADMIN_TOKEN_PATTERN.test(activeToken)
      ? 'This recovery link is invalid or incomplete. Request a fresh link to continue.'
      : ''

  return (
    <div className="account-page">
      <Brand account />
      <main id="content" className="account-card">
        <p className="eyebrow">Administration</p>
        <h1>Reset Super Admin password</h1>
        {done ? (
          <div role="status">
            <p>Your Super Admin password has been reset and existing sessions were revoked.</p>
            <Link className="btn primary" href="/admin/sign-in">
              Go to Super Admin sign in
            </Link>
          </div>
        ) : !activeToken ? (
          <p role="alert">Open the complete recovery link from your email to continue.</p>
        ) : tokenError ? (
          <p role="alert">{tokenError}</p>
        ) : (
          <>
            <p className="caption">
              Password recovery requires both the recovery link and a valid six-digit code from
              your enrolled authenticator.
            </p>
            <Form
              fields={[
                {
                  name: 'password',
                  label: 'New password',
                  type: 'password',
                  min: 12,
                  maxLength: 128,
                  autoComplete: 'new-password',
                  hint: 'Use 12 to 128 characters.',
                },
                {
                  name: 'confirmPassword',
                  label: 'Confirm new password',
                  type: 'password',
                  min: 12,
                  maxLength: 128,
                  autoComplete: 'new-password',
                },
                {
                  name: 'otp',
                  label: 'Authenticator code',
                  inputMode: 'numeric',
                  pattern: '\\d{6}',
                  maxLength: 6,
                  autoComplete: 'one-time-code',
                  hint: 'Enter the current six-digit code from your authenticator.',
                },
              ]}
              validate={(v) => {
                if (v.password.length < 12 || v.password.length > 128) {
                  return 'Password must be between 12 and 128 characters.'
                }
                if (v.password !== v.confirmPassword) {
                  return 'Passwords do not match.'
                }
                if (!/^\d{6}$/.test(v.otp)) {
                  return 'Authenticator code must be exactly 6 digits.'
                }
              }}
              submit={async (api, v) => {
                await api.resetPlatformPassword({
                  token: activeToken,
                  password: v.password,
                  otp: v.otp,
                })
                setDone(true)
              }}
              button="Reset password"
            />
          </>
        )}
        <div className="account-links">
          <Link href="/admin/sign-in">← Back to Super Admin sign in</Link>
        </div>
      </main>
    </div>
  )
}
