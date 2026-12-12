'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { ArrowRight, House } from 'lucide-react'
import { Brand } from './brand'
import { Form, Modal, Panel, Wait, type FieldSpec } from './work-ui'
import { DATA_SOURCE, getApi } from '@/lib/api/client'
import { ApiError, isUnauthenticatedError, isTransientNetworkError } from '@/lib/api/errors'
import { clearCache, LOCAL_SIGN_OUT } from '@/lib/api/hooks'
import { useAuthSession } from '@/lib/api/session'
import { pendingKeysForSignOut } from '@/lib/attendance/drafts'
import { purgeOfflineDrafts } from '@/public/offline-store.mjs'
import { home } from '@/lib/navigation'
import { invitationFailureMessage } from '@/lib/invitations'

const titles: Record<string, string> = {
  'sign-in': 'Welcome back',
  register: 'Create your organisation',
  'forgot-password': 'Recover your account',
  'reset-password': 'Set a new password',
  activate: 'Activate your account',
  invitation: 'Accept your invitation',
  preview: 'Choose a preview role',
}

const AUTH_TOKEN_PATTERN = /^[a-zA-Z0-9_-]{43}$/
const INVITE_TOKEN_PATTERN = /^[0-9a-f-]{36}\.[MS][\w-]{43}$/

export function Account({ mode, token, admin = false, localSignOut = false }: { mode: string; token: string; admin?: boolean; localSignOut?: boolean }) {
  const router = useRouter()
  const auth = useAuthSession()
  const [message, setMessage] = useState('')

  // Keep the token in component state so it can be removed from the address
  // bar after a successful preview without losing it for the activation POST.
  const [activeToken] = useState(() => token.trim())
  const trimmedToken = activeToken
  const liveTokenError =
    DATA_SOURCE === 'api' && trimmedToken
      ? mode === 'invitation'
        ? !INVITE_TOKEN_PATTERN.test(trimmedToken)
          ? 'This invitation link is invalid or incomplete. Ask your employer for a fresh link.'
          : ''
        : mode === 'activate' || mode === 'reset-password'
          ? !AUTH_TOKEN_PATTERN.test(trimmedToken)
            ? 'This verification link is invalid or incomplete. Request a new link to continue.'
            : ''
          : ''
      : ''

  const invite = useSWR(
    mode === 'invitation' && trimmedToken && !liveTokenError ? 'invitation-preview' : null,
    async () => (await getApi()).getInvitation(trimmedToken),
    { shouldRetryOnError: false },
  )

  useEffect(() => {
    if (mode !== 'invitation' || !invite.data || !window.location.search.includes('token=')) return
    // Token was already used for the read-only preview; do not leave it in
    // history, logs or third-party Referer headers.
    router.replace(window.location.pathname, { scroll: false })
  }, [mode, invite.data, router])

  const fields: FieldSpec[] = []
  if (mode === 'register') {
    fields.push(
      {
        name: 'organisationName',
        label: 'Organisation name',
        optional: true,
        maxLength: 120,
        hint: 'Optional. Leave blank if you will join an existing organisation later.',
      },
      { name: 'fullName', label: 'Your full name', maxLength: 120 },
    )
  }
  if (['sign-in', 'register', 'forgot-password'].includes(mode)) {
    fields.push({
      name: 'email',
      label: 'Email address',
      type: 'email',
      maxLength: 254,
      autoComplete: 'email',
    })
  }
  if (mode !== 'forgot-password') {
    const isSignIn = mode === 'sign-in'
    fields.push({
      name: 'password',
      label: isSignIn
        ? 'Password'
        : mode === 'invitation' && trimmedToken.includes('.S')
          ? 'Your existing password'
          : 'New password',
      type: 'password',
      min: isSignIn ? 1 : 12,
      maxLength: 128,
      autoComplete: isSignIn ? 'current-password' : 'new-password',
      hint: isSignIn
        ? undefined
        : mode === 'invitation' && trimmedToken.includes('.S')
          ? 'Shared activation links verify your existing active Nthawi account password (12–128 characters).'
          : 'Use 12 to 128 characters.',
    })
  }
  if (mode === 'sign-in' && admin) {
    fields.push({
      name: 'otp',
      label: 'Authenticator code',
      inputMode: 'numeric',
      pattern: '\\d{6}',
      maxLength: 6,
      autoComplete: 'one-time-code',
      hint: 'Enter the current six-digit code from your authenticator.',
    })
  }

  const needsToken = ['activate', 'invitation', 'reset-password'].includes(mode)
  const passwordMin = mode === 'sign-in' ? 1 : 12

  return (
    <div className="account-page">
      <Brand account />
      <main id="content" className="account-card">
        {!admin && <Link href="/" className="btn outline account-home-link" aria-label="Go to Nthawi home" title="Home">
          <House size={18} aria-hidden="true" />
        </Link>}
        <p className="eyebrow">{mode === 'preview' ? 'Development' : admin ? 'Administration' : 'Accounts'}</p>
        <h1>{admin ? 'Super Admin sign in' : titles[mode]}</h1>
        {localSignOut && <p className="notice">Signed out on this device. Server sign-out could not be confirmed. Reconnect before signing in again.</p>}
        {mode === 'preview' ? (
          <>
            <p>
              Fictional records for exploring each role. Changes last for this tab’s preview
              session.
            </p>
            {['owner', 'supervisor', 'employee', 'platform'].map((id, i) => (
              <button
                className="role-choice"
                key={id}
                onClick={async () => {
                  if (DATA_SOURCE !== 'sample') return
                  const { PERSONAS, setPersona } = await import('@/lib/dev-fixtures/persona')
                  const p = PERSONAS.find((item) => item.id === id)!
                  await clearCache()
                  setPersona(p.id)
                  await auth.refresh()
                  router.push(p.home)
                }}
              >
                <span>
                  <strong>
                    {['Organisation owner', 'Supervisor', 'Employee', 'Platform administrator'][i]}
                  </strong>
                  <small>
                    {
                      [
                        'Manage the team and switch organisations',
                        'Monitor the assigned warehouse',
                        'Clock shifts from a phone',
                        'Review subscriptions and support',
                      ][i]
                    }
                  </small>
                </span>
                <ArrowRight size={18} />
              </button>
            ))}
          </>
        ) : message ? (
          <div role="status">
            <p>{message}</p>
            <Link className="text-link" href={admin ? '/admin/sign-in' : '/sign-in'}>
              Go to sign in →
            </Link>
          </div>
        ) : needsToken && !trimmedToken ? (
          <p role="alert">Open the complete link from your email to continue.</p>
        ) : liveTokenError ? (
          <p role="alert">{liveTokenError}</p>
        ) : mode === 'invitation' && !invite.data ? (
          isTransientNetworkError(invite.error) ? <Wait queries={[invite]} /> : invite.error ? (
            <div className="notice" role="alert">
              <strong>Invitation unavailable</strong>
              <p>{invitationFailureMessage(invite.error)}</p>
              <Link className="text-link" href="/sign-in">
                Go to sign in →
              </Link>
            </div>
          ) : (
            <Wait queries={[invite]} />
          )
        ) : (
          <>
            {mode === 'sign-in' && auth.status === 'authenticated' && auth.session && (
              <div className="notice">
                <strong>Signed in as {auth.session.user.fullName}</strong>
                <p>
                  <Link className="text-link" href={home(auth.session, auth.selectedOrgSlug)}>
                    Continue to your workspace →
                  </Link>
                </p>
              </div>
            )}
            {invite.data && (
              <p>
                {invite.data.fullName}, join {invite.data.organisationName} as {invite.data.role}.
              </p>
            )}
            {invite.data?.attendanceSetupPending && (
              <p className="caption">After accepting, sign in on your attendance phone to set up your device.</p>
            )}
            {mode === 'register' && (
              <p>Start your 30-day trial, then check your email to activate your account.</p>
            )}
            {DATA_SOURCE !== 'api' && (
              <p className="notice">
                {DATA_SOURCE === 'sample'
                  ? 'Account services are not connected in the preview.'
                  : 'Account services are not connected yet.'}{' '}
                {DATA_SOURCE === 'sample' && (
                  <Link className="text-link" href="/preview">
                    Choose a preview role →
                  </Link>
                )}
              </p>
            )}
            <Form
              fields={fields}
              button={
                mode === 'sign-in'
                  ? 'Sign in'
                  : mode === 'register'
                    ? 'Create organisation'
                    : mode === 'forgot-password'
                      ? 'Send recovery link'
                      : 'Continue'
              }
              validate={(v) => {
                if (mode === 'register') {
                  if (v.fullName.length < 2 || v.fullName.length > 120) {
                    return 'Full name must be between 2 and 120 characters.'
                  }
                  if (
                    v.organisationName &&
                    (v.organisationName.length < 2 || v.organisationName.length > 120)
                  ) {
                    return 'Organisation name must be between 2 and 120 characters.'
                  }
                }
                if (mode !== 'forgot-password') {
                  if (v.password.length < passwordMin || v.password.length > 128) {
                    return mode === 'sign-in'
                      ? 'Password must be between 1 and 128 characters.'
                      : 'Password must be between 12 and 128 characters.'
                  }
                }
                if (admin && !/^\d{6}$/.test(v.otp)) {
                  return 'Authenticator code must be exactly 6 digits.'
                }
              }}
              submit={async (api, v) => {
                if (mode === 'sign-in') {
                  try {
                    if (localStorage.getItem(LOCAL_SIGN_OUT)) {
                      try { await api.signOut() } catch (error) { if (!isUnauthenticatedError(error)) throw error }
                    }
                    const session = await api.signIn({
                      email: v.email,
                      password: v.password,
                      ...(admin ? { otp: v.otp } : {}),
                    })
                    await auth.setAuthenticated(session)
                    router.replace(home(session))
                  } catch (error) {
                    if (isUnauthenticatedError(error)) {
                      throw new ApiError('validation', admin ? 'Check your credentials and current authenticator code.' : 'Check your email and password.')
                    }
                    throw error
                  }
                } else if (mode === 'register') {
                  const res = await api.registerOrganisation({
                    fullName: v.fullName,
                    organisationName: v.organisationName || undefined,
                    email: v.email,
                    password: v.password,
                  })
                  if (res && typeof res === 'object' && 'organisationSlug' in res && res.organisationSlug) {
                    await clearCache()
                    router.replace(`/workspace/${encodeURIComponent(res.organisationSlug)}/onboarding`)
                  } else {
                    setMessage(
                      'Registration request accepted. If this email address is eligible, activation instructions have been queued for delivery. Acceptance of this request does not confirm inbox delivery.',
                    )
                  }
                } else if (mode === 'forgot-password') {
                  await api.requestPasswordReset({ email: v.email })
                  setMessage(
                    'Recovery request accepted. If that email matches an eligible account, recovery instructions have been queued for delivery. Acceptance of this request does not confirm inbox delivery.',
                  )
                } else {
                  const input = { token: trimmedToken, password: v.password }
                  if (mode === 'activate') await api.activateAccount(input)
                  else if (mode === 'invitation') await api.acceptInvitation(input)
                  else await api.resetPassword(input)
                  setMessage('Your account is ready. Sign in with your password.')
                }
              }}
            />
          </>
        )}
        {admin ? (
          <div className="account-links">
            <Link href="/admin/forgot-password">Forgot password?</Link>
          </div>
        ) : (
          <div className="account-links">
            {mode === 'sign-in' ? (
              <>
                <Link href="/forgot-password">Forgot password?</Link>
                <Link href="/register">Register an organisation</Link>
              </>
            ) : (
              <Link href="/sign-in">← Back to sign in</Link>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

export function AccountSecurityPanel() {
  const auth = useAuthSession()
  const session = auth.session
  if (!session) return null
  return (
    <Panel title="Your account">
      <Form
        fields={[
          { name: 'fullName', label: 'Full name', value: session.user.fullName, maxLength: 120 },
          {
            name: 'phone',
            label: 'Phone',
            type: 'tel',
            optional: true,
            maxLength: 40,
            value: session.user.phone,
          },
        ]}
        validate={(v) => {
          if (v.fullName.length < 2 || v.fullName.length > 120) {
            return 'Full name must be between 2 and 120 characters.'
          }
          if (v.phone && v.phone.length > 40) {
            return 'Phone number must be 40 characters or fewer.'
          }
        }}
        submit={(api, v) =>
          api.updateProfile({
            fullName: v.fullName,
            phone: v.phone || undefined,
          })
        }
        refresh={['session', 'my-work', 'employees']}
        success="Profile updated"
      />
      <hr />
      <div className="row">
        <Modal label="Deactivate account" title="Deactivate your Nthawi account">
          {(close) => (
            <Form
              fields={[
                {
                  name: 'confirm',
                  type: 'checkbox',
                  label:
                    'I confirm that I want to deactivate my account and revoke all active sessions.',
                },
                {
                  name: 'password',
                  type: 'password',
                  label: 'Current password',
                  min: 1,
                  maxLength: 128,
                  autoComplete: 'current-password',
                },
              ]}
              validate={(v) => {
                if (v.confirm !== 'on') {
                  return 'Confirm account deactivation before continuing.'
                }
                if (!v.password) return 'Enter your current password.'
              }}
              button="Deactivate account"
              submit={async (api, v) => {
                await api.deactivateAccount(v.password)
                for (const key of pendingKeysForSignOut(session)) {
                  localStorage.removeItem(key)
                }
                await purgeOfflineDrafts(session.user.id).catch(() => {
                  window.alert('Could not clear all offline storage. Clear Nthawi site data before sharing this device.')
                })
                await auth.clearAuthenticated()
                close()
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign('/sign-in')
              }}
            />
          )}
        </Modal>
      </div>
    </Panel>
  )
}
