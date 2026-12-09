'use client'

import { DATA_SOURCE } from '@/lib/api/client'
import { formatDateTime } from '@/lib/time'
import { useShell } from './shell'
import {
  useAllPayments,
  usePlatformAdminInvitations,
  usePlatformAdmins,
  usePlatformAuditLogs,
  usePlatformHealth,
  usePlatformMailStatus,
  usePlans,
  useSession,
  useSupportAccess,
  useSupportTickets,
  useTenants,
} from '@/lib/api/hooks'
import { type PlanId, type TenantStatus, type TicketStatus } from '@/lib/domain/types'
import { Payments } from './workspace-admin'
import {
  Action,
  badge,
  Empty,
  Form,
  Grid,
  Heading,
  human,
  Metrics,
  Modal,
  Panel,
  Wait,
  waiting,
} from './work-ui'

function Health() {
  const q = usePlatformHealth()
  if (waiting(q)) return <Wait queries={[q]} />
  return (
    <Panel title="Platform health">
      <p className="caption">Checked <time dateTime={q.data!.checkedAt}>{formatDateTime(q.data!.checkedAt, 'UTC')} UTC</time></p>
      <Grid
        headers={['Service', 'State', 'Details']}
        rows={q.data!.services.map((s) => [s.name, badge(s.state), s.note || '—'])}
      />
    </Panel>
  )
}

function Support() {
  const liveMode = DATA_SOURCE === 'api'
  const tickets = useSupportTickets(!liveMode),
    grants = useSupportAccess(!liveMode),
    tenants = useTenants()

  if (liveMode) {
    return (
      <Panel title="Support desk">
        <Empty>
          Support tickets and time-limited support access grants are not available in Nthawi API v1.
        </Empty>
      </Panel>
    )
  }

  if (waiting(tickets, grants, tenants)) return <Wait queries={[tickets, grants, tenants]} />
  return (
    <>
      <Panel title="Support tickets">
        <Grid
          headers={['Organisation', 'Requester', 'Subject', 'Details', 'State', 'Action']}
          rows={tickets.data!.map((t) => [
            t.organisationName,
            t.requesterName,
            t.subject,
            t.summary,
            badge(t.status),
            {
              text: 'Update',
              view: (
                <Modal label="Update ticket">
                  {(done) => (
                    <Form
                      fields={[
                        {
                          name: 'status',
                          label: 'Ticket status',
                          value: t.status,
                          options: [
                            ['open', 'Open'],
                            ['in_progress', 'In progress'],
                            ['resolved', 'Resolved'],
                          ],
                        },
                      ]}
                      submit={(api, v) => api.updateSupportTicket(t.id, v.status as TicketStatus)}
                      done={done}
                      refresh={['tickets']}
                    />
                  )}
                </Modal>
              ),
            },
          ])}
        />
      </Panel>
      <Panel title="Support access log">
        <p>
          Exceptional access needs a reason and an expiry. This log does not provide access to
          employee records.
        </p>
        <Modal label="Request time-limited access">
          {(done) => (
            <Form
              fields={[
                {
                  name: 'organisationId',
                  label: 'Organisation',
                  options: tenants.data!.map((t) => [t.id, t.name]),
                },
                { name: 'reason', label: 'Business reason', type: 'textarea' },
                {
                  name: 'hours',
                  label: 'Duration (hours)',
                  type: 'number',
                  min: 1,
                  max: 24,
                  value: 1,
                },
              ]}
              submit={(api, v) =>
                api.requestSupportAccess({
                  organisationId: v.organisationId,
                  reason: v.reason,
                  hours: Number(v.hours),
                })
              }
              done={done}
              refresh={['support-access']}
              button="Request access"
            />
          )}
        </Modal>
        <Grid
          headers={['Organisation', 'Operator', 'Reason', 'Granted (UTC)', 'Expires (UTC)']}
          rows={grants.data!.map((g) => [
            g.organisationName,
            g.grantedTo,
            g.reason,
            formatDateTime(g.grantedAt, 'UTC'),
            formatDateTime(g.expiresAt, 'UTC'),
          ])}
        />
      </Panel>
    </>
  )
}

function formatAuditMetadata(metadata: Record<string, unknown> | null) {
  if (!metadata) return '—'
  const entries = Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${key}: ${typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : JSON.stringify(value)}`)
  return entries.length ? entries.join(' · ') : '—'
}

function PlatformAdministrators() {
  const admins = usePlatformAdmins()
  const invitations = usePlatformAdminInvitations()
  const auditLogs = usePlatformAuditLogs()
  const mail = usePlatformMailStatus()
  const session = useSession()
  const { search } = useShell()

  if (waiting(admins, invitations, auditLogs, mail)) {
    return <Wait queries={[admins, invitations, auditLogs, mail]} />
  }

  const term = search.trim().toLowerCase()
  const adminRows = admins.data!.filter(
    (a) =>
      !term ||
      a.fullName.toLowerCase().includes(term) ||
      a.email.toLowerCase().includes(term) ||
      a.status.toLowerCase().includes(term),
  )
  const invitationRows = invitations.data!.filter(
    (inv) =>
      !term ||
      inv.fullName.toLowerCase().includes(term) ||
      inv.email.toLowerCase().includes(term) ||
      inv.status.toLowerCase().includes(term),
  )
  const mailStatus = mail.data!
  const mailFailureCount =
    mailStatus.temporaryFailure + mailStatus.permanentFailure + mailStatus.exhausted
  const currentUserId = session.data?.user?.id
  const currentEmail = session.data?.user?.email?.toLowerCase()

  return (
    <>
      <Heading
        title="Super administrators"
        note="Manage platform operators, invitation-only onboarding, mandatory TOTP security, and mail acceptance visibility."
      >
        <Modal label="Invite administrator">
          {(done) => (
            <Form
              fields={[
                { name: 'fullName', label: 'Full name', autoComplete: 'name' },
                { name: 'email', label: 'Work email', type: 'email', autoComplete: 'email' },
              ]}
              submit={(api, v) =>
                api.invitePlatformAdmin({
                  fullName: v.fullName.trim(),
                  email: v.email.trim(),
                })
              }
              done={done}
              refresh={['platform-admin-invitations', 'platform-audit-logs', 'platform-mail-status']}
              button="Create invitation"
              success="Administrator invitation queued for dispatch. Provider acceptance does not confirm inbox delivery."
            />
          )}
        </Modal>
      </Heading>

      <div className="notice" role="status">
        <strong>Private Super Admin directory</strong>
        <p>
          Public administrator registration is disabled. New operators can only be enrolled via a
          signed invitation with verified email and mandatory authenticator app setup (TOTP).
        </p>
      </div>

      <Metrics
        items={[
          ['Administrators', admins.data!.length],
          ['Active', admins.data!.filter((a) => a.status === 'ACTIVE').length],
          ['Pending invitations', invitations.data!.filter((i) => i.status === 'pending').length],
          ['Mail alerts', mailFailureCount],
        ]}
      />

      <Panel title="Administrator accounts">
        <Grid
          headers={['Name', 'Email', 'Status', 'MFA', 'Last sign-in (UTC)', 'Actions']}
          rows={adminRows.map((a) => {
            const isSelf =
              (currentUserId && a.userId === currentUserId) ||
              (currentEmail && a.email.toLowerCase() === currentEmail)
            return [
              isSelf ? `${a.fullName} (you)` : a.fullName,
              a.email,
              badge(a.status.toLowerCase()),
              a.mfaEnrolled ? 'TOTP enrolled' : 'Enrolment required',
              a.lastLoginAt ? formatDateTime(a.lastLoginAt, 'UTC') : 'Never',
              {
                text: 'Actions',
                view: (
                  <div className="row wrap">
                    {!isSelf && a.status === 'ACTIVE' && (
                      <Action
                        label="Suspend"
                        confirm={`Suspend ${a.fullName}? They will not be able to sign in until reactivated.`}
                        submit={(api) => api.updatePlatformAdminStatus(a.id, 'SUSPENDED')}
                        refresh={['platform-admins', 'platform-audit-logs']}
                        success={`${a.fullName} suspended.`}
                      />
                    )}
                    {!isSelf && a.status === 'SUSPENDED' && (
                      <Action
                        label="Activate"
                        confirm={`Reactivate Super Admin access for ${a.fullName}?`}
                        submit={(api) => api.updatePlatformAdminStatus(a.id, 'ACTIVE')}
                        refresh={['platform-admins', 'platform-audit-logs']}
                        success={`${a.fullName} activated.`}
                      />
                    )}
                    {!isSelf && (a.status === 'ACTIVE' || a.status === 'SUSPENDED') && (
                      <Action
                        label="Revoke access"
                        confirm={`Revoke Super Admin access for ${a.fullName}? At least one active MFA-enrolled administrator must remain.`}
                        submit={(api) => api.updatePlatformAdminStatus(a.id, 'REVOKED')}
                        refresh={['platform-admins', 'platform-audit-logs']}
                        success={`Administrator access revoked for ${a.fullName}.`}
                      />
                    )}
                    {a.status !== 'REVOKED' && (
                      <Action
                        label="Revoke sessions"
                        confirm={`End all active Super Admin sessions for ${a.fullName}?`}
                        submit={(api) => api.revokePlatformAdminSessions(a.id)}
                        refresh={['platform-audit-logs']}
                        success={`All active sessions revoked for ${a.fullName}.`}
                      />
                    )}
                  </div>
                ),
              },
            ]
          })}
          empty="No matching Super Administrators."
        />
      </Panel>

      <Panel title="Administrator invitations">
        <Grid
          headers={['Name', 'Email', 'Kind', 'Status', 'Expires (UTC)', 'Actions']}
          rows={invitationRows.map((inv) => [
            inv.fullName,
            inv.email,
            human(inv.kind),
            badge(inv.status),
            formatDateTime(inv.expiresAt, 'UTC'),
            {
              text: inv.status,
              view: (
                <div className="row wrap">
                  {(inv.status === 'pending' || inv.status === 'expired') && (
                    <Action
                      label="Resend"
                      submit={(api) => api.resendPlatformAdminInvitation(inv.id)}
                      refresh={[
                        'platform-admin-invitations',
                        'platform-audit-logs',
                        'platform-mail-status',
                      ]}
                      success={`Invitation re-queued for ${inv.email}. Provider acceptance does not confirm inbox arrival.`}
                    />
                  )}
                  {inv.status === 'pending' && (
                    <Action
                      label="Revoke"
                      confirm={`Revoke the pending Super Admin invitation for ${inv.email}?`}
                      submit={(api) => api.revokePlatformAdminInvitation(inv.id)}
                      refresh={['platform-admin-invitations', 'platform-audit-logs']}
                      success={`Invitation revoked for ${inv.email}.`}
                    />
                  )}
                </div>
              ),
            },
          ])}
          empty="No administrator invitations recorded."
        />
      </Panel>

      <Panel title="Mail dispatch status">
        <p className="caption">
          {mailStatus.providerAcceptanceOnly || !mailStatus.confirmedDeliverySupported
            ? 'SMTP and provider responses reflect handoff acceptance only and do not confirm inbox receipt.'
            : 'Mail queue and recent dispatch state.'}
        </p>
        <Metrics
          items={[
            ['Queued', mailStatus.queued],
            ['Sending', mailStatus.sending],
            ['Accepted by provider', mailStatus.accepted],
            ['Temporary failures', mailStatus.temporaryFailure],
            ['Permanent failures', mailStatus.permanentFailure],
            ['Exhausted', mailStatus.exhausted],
          ]}
        />
        {mailStatus.recentFailures.length > 0 && (
          <Grid
            headers={['Mail kind', 'Status', 'Attempts', 'Last attempt (UTC)', 'Reason']}
            rows={mailStatus.recentFailures.map((job) => [
              human(job.kind.toLowerCase()),
              badge(job.status),
              job.attempts,
              job.lastAttemptAt ? formatDateTime(job.lastAttemptAt, 'UTC') : '—',
              job.reason || '—',
            ])}
          />
        )}
      </Panel>

      <Panel title="Authentication and admin audit log">
        <Grid
          headers={['Time (UTC)', 'Action', 'Details']}
          rows={auditLogs.data!.map((entry) => [
            formatDateTime(entry.createdAt, 'UTC'),
            human(entry.action.toLowerCase()),
            formatAuditMetadata(entry.metadata),
          ])}
          empty="No platform authentication events recorded yet."
        />
      </Panel>
    </>
  )
}

export function Platform({ page }: { page: string }) {
  const liveMode = DATA_SOURCE === 'api'
  const { search } = useShell()
  if (page === 'administrators') return <PlatformAdministrators />
  if (page === 'support')
    return (
      <>
        <Heading title="Support desk" />
        <Support />
      </>
    )
  if (page === 'settings')
    return (
      <>
        <Heading
          title="Platform settings"
          note="Service availability and operational access policy."
        />
        <Health />
        <Panel title="Access policy">
          <p>
            Platform operators manage customer accounts, Super Admin access, and billing within the
            isolated administrative workspace. Confidential employee attendance records remain inside
            each organisation.
          </p>
        </Panel>
      </>
    )
  return <PlatformDirectoryAndOverview page={page} liveMode={liveMode} search={search} />
}

function PlatformDirectoryAndOverview({
  page,
  liveMode,
  search,
}: {
  page: string
  liveMode: boolean
  search: string
}) {
  const tenants = useTenants(),
    plans = usePlans(),
    pay = useAllPayments(),
    tickets = useSupportTickets(!liveMode)
  const queries = liveMode ? [tenants, plans, pay] : [tenants, plans, pay, tickets]
  if (waiting(...queries)) return <Wait queries={queries} />
  const all = tenants.data!
  if (page === 'subscriptions')
    return (
      <>
        <Heading
          title="Subscriptions"
          note="Verify external payment references before confirming a subscription."
        />
        <Panel title="Payment queue">
          <Payments platform payments={pay.data!} />
        </Panel>
      </>
    )
  return (
    <>
      <Heading
        title={page === 'dashboard' ? 'Platform overview' : 'Organisations'}
        note="Customer accounts and subscription administration."
      />
      {page === 'dashboard' && (
        <>
          <Metrics
            items={[
              ['Organisations', all.length],
              ['Active', all.filter((t) => t.status === 'active').length],
              ['On trial', all.filter((t) => t.status === 'trial').length],
              ...(!liveMode
                ? [['Open tickets', tickets.data!.filter((t) => t.status !== 'resolved').length] as [string, number]]
                : []),
              [
                'Payments to review',
                pay.data!.filter((p) => p.status === 'awaiting_confirmation').length,
              ],
            ]}
          />
          <Health />
        </>
      )}
      <Panel title="Organisation register">
        <Grid
          headers={[
            'Organisation',
            'Registered',
            'Plan',
            'Employees',
            'Account',
            'Trial expiry',
            'Action',
          ]}
          rows={all
            .filter((t) => t.name.toLowerCase().includes(search.toLowerCase()))
            .map((t) => [
              t.name,
              t.registeredAt.slice(0, 10),
              human(t.planId),
              t.employeeCount,
              badge(t.status),
              t.trialEndsAt?.slice(0, 10) || '—',
              {
                text: 'Manage',
                view: (
                  <Modal label="Manage" title={t.name}>
                    {(done) => (
                      <Form
                        fields={[
                          {
                            name: 'status',
                            label: 'Account status',
                            value: t.status,
                            options: [
                              ['trial', 'Trial'],
                              ['active', 'Active'],
                              ['suspended', 'Suspended'],
                              ['cancelled', 'Cancelled'],
                            ],
                          },
                          {
                            name: 'planId',
                            label: 'Subscription plan',
                            value: t.planId,
                            options: plans.data!.map((p) => [p.id, p.name]),
                          },
                          {
                            name: 'trialEndsAt',
                            label: 'Trial expiry (UTC)',
                            type: 'date',
                            optional: true,
                            value: t.trialEndsAt?.slice(0, 10),
                          },
                        ]}
                        submit={(api, v) =>
                          api.updateTenant(t.id, {
                            status: v.status as TenantStatus,
                            planId: v.planId as PlanId,
                            ...(v.trialEndsAt ? { trialEndsAt: `${v.trialEndsAt}T23:59:59Z` } : {}),
                          })
                        }
                        done={done}
                        refresh={['tenants', 'subscription']}
                      />
                    )}
                  </Modal>
                ),
              },
            ])}
        />
      </Panel>
    </>
  )
}
