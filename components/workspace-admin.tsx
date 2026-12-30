'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  useAuditLogs,
  useEmployees,
  useNotifications,
  useOnboarding,
  useOrganisation,
  usePayments,
  usePlans,
  useSchedules,
  useSubscription,
  useWorkplaces,
} from '@/lib/api/hooks'
import { DATA_SOURCE } from '@/lib/api/client'
import { formatMoney, formatPlanPrice, formatPlanRange } from '@/lib/config/plans'
import type { Organisation, Payment, PaymentMethod, PlanId } from '@/lib/domain/types'
import { formatDate, formatDateTime, localDate } from '@/lib/time'
import { useShell } from './shell'
import {
  Action,
  badge,
  Empty,
  Filter,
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
import { EmployeeForm, ScheduleForm, WorkplaceForm } from './workforce-forms'
import { Poster } from './workplace-location'
import { Contact } from './marketing'
import { AccountSecurityPanel } from './account'
import { EmployerSecurity } from './attendance-security'

export function Payments({
  payments,
  platform = false,
  timezone = 'UTC',
}: {
  payments: Payment[]
  platform?: boolean
  timezone?: string
}) {
  return (
    <Grid
      headers={[
        'Organisation',
        platform ? 'Submitted (UTC)' : 'Submitted',
        'Plan',
        'Amount',
        'Method',
        'Reference',
        'Status',
        ...(platform ? ['Review'] : []),
      ]}
      rows={payments.map((p) => [
        p.organisationName,
        localDate(p.submittedAt, timezone),
        human(p.planId),
        formatMoney(p.amount),
        human(p.method),
        p.reference,
        badge(p.status),
        ...(platform
          ? [
              {
                text: p.status,
                view:
                  p.status === 'awaiting_confirmation' ? (
                    <div className="row">
                      {(['confirmed', 'rejected'] as const).map((decision) => (
                        <Action
                          key={decision}
                          label={decision === 'confirmed' ? 'Confirm payment' : 'Reject'}
                          confirm={`Record payment as ${decision}? Check the reference against the actual transaction first.`}
                          refresh={['all-payments', 'payments', 'tenants', 'subscription']}
                          submit={(api) => api.reviewPayment(p.id, decision)}
                        />
                      ))}
                    </div>
                  ) : (
                    'Reviewed'
                  ),
              },
            ]
          : []),
      ])}
      empty="No payments submitted."
    />
  )
}
export function SubscriptionView() {
  const { slug } = useShell(),
    sub = useSubscription(slug),
    org = useOrganisation(slug),
    plans = usePlans(),
    payments = usePayments(slug)
  if (waiting(sub, org, plans, payments)) return <Wait queries={[sub, org, plans, payments]} />
  const timezone = org.data!.timezone
  const s = sub.data!,
    current = plans.data!.find((p) => p.id === s.planId),
    // Only the server's own statement turns the allowance off.
    pilot = s.employeeLimitEnforced === false
  return (
    <>
      <Heading
        title="Subscription"
        note="Review your allowance, renewal and manual payment references."
      />
      <Metrics
        items={[
          ['Current plan', current?.name || s.planId],
          ['Employees', pilot ? String(s.activeEmployees) : `${s.activeEmployees} / ${current?.maxEmployees ?? 'Unlimited'}`],
          ['Status', human(s.status)],
        ]}
      />
      {pilot && <p className="caption">Free pilot: employee limits are not applied, so you can add employees without changing plan.</p>}
      <Panel title="Billing dates">
        <p>
           Trial ends: {s.trialEndsAt ? formatDate(localDate(s.trialEndsAt, timezone), 'numeric') : '—'} · Renewal:{' '}
           {s.currentPeriodEnd ? formatDate(localDate(s.currentPeriodEnd, timezone), 'numeric') : '—'}
        </p>
      </Panel>
      <Panel title="Available plans">
        <p className="caption">All plan prices and payment amounts are shown in whole MWK.</p>
        <Grid
          headers={['Plan', 'Allowance', 'Monthly price']}
          rows={plans.data!.map((p) => [p.name, formatPlanRange(p), formatPlanPrice(p)])}
        />
      </Panel>
      <Panel title="Manual payment">
        <p>
          After paying by bank transfer or mobile money, submit the transaction reference for
          manual review. Submitting a reference records it as awaiting confirmation and does not
          initiate a transfer.
        </p>
        <Modal label="Submit payment reference">
          {(done) => (
            <Form
              fields={[
                {
                  name: 'planId',
                  label: 'Plan',
                  value: s.planId,
                  options: plans
                    .data!.filter(
                      (p) =>
                        p.monthlyPrice !== null &&
                        (p.maxEmployees === null || p.maxEmployees >= s.activeEmployees),
                    )
                    .map((p) => [p.id, `${p.name} · ${formatPlanPrice(p)}`]),
                },
                {
                  name: 'method',
                  label: 'Paid using',
                  options: [
                    ['bank_transfer', 'Bank transfer'],
                    ['mobile_money_manual', 'Mobile money'],
                  ],
                },
                {
                  name: 'reference',
                  label: 'Transaction reference',
                  maxLength: 120,
                  hint: '3 to 120 characters from your transfer receipt.',
                },
              ]}
              validate={(v) => {
                if (!v.planId) return 'Choose a plan.'
                if (v.reference.length < 3 || v.reference.length > 120) {
                  return 'Transaction reference must be between 3 and 120 characters.'
                }
              }}
              submit={(api, v) =>
                api.submitPayment(slug, {
                  planId: v.planId as PlanId,
                  method: v.method as PaymentMethod,
                  reference: v.reference,
                })
              }
              refresh={['payments', 'all-payments']}
              done={done}
              button="Submit for confirmation"
            />
          )}
        </Modal>
      </Panel>
      <Panel title="Payment history">
        <Payments payments={payments.data!} timezone={timezone} />
      </Panel>
    </>
  )
}
export function Notifications() {
  const { slug, base } = useShell(),
    q = useNotifications(slug),
    org = useOrganisation(slug),
    [filter, setFilter] = useState('')
  if (waiting(q, org)) return <Wait queries={[q, org]} />
  const unreadCount = q.data!.filter((n) => !n.readAt).length
  const items = q.data!.filter(n => filter === 'unread' ? !n.readAt
    : filter === 'corrections' ? n.kind === 'correction_request' : true)
  return (
    <>
      <Heading
        title="Notifications"
        note={`Recent attendance and account updates · ${unreadCount} unread (showing up to latest 200).`}
      >
        {unreadCount > 0 && (
          <Action
            label="Mark all read"
            refresh={['notifications']}
            submit={(api) => api.markNotificationsRead(slug, 'all')}
          />
        )}
      </Heading>
      <Panel title="Inbox">
        <Filter
          label="Show"
          value={filter}
          set={setFilter}
          all="All notifications"
          options={[['unread', 'Unread only'], ['corrections', 'Attendance corrections']]}
        />
        {!items.length && <Empty>No notifications to show.</Empty>}
        {items.map((n) => (
          <article className="inbox-item" data-unread={!n.readAt} key={n.id}>
            <div>
            <h3>{n.title.replace(/[._]/g, ' ')}</h3>
            <small>
              {formatDateTime(n.createdAt, org.data!.timezone)} · {n.readAt ? 'Read' : 'Unread'}
            </small>
            {!n.body.includes('See the corresponding workspace record.') && <p>{n.body}</p>}
            </div>
            <div className="row">
              {n.target && (
                <Link className="text-link" href={`${base}/${n.target}`}>
                  {n.kind === 'correction_request' ? 'View correction →' : 'View details →'}
                </Link>
              )}
              {!n.readAt && (
                <Action
                  label="Mark read"
                  submit={(api) => api.markNotificationsRead(slug, [n.id])}
                  refresh={['notifications']}
                />
              )}
            </div>
          </article>
        ))}
      </Panel>
    </>
  )
}
function OrgForm({ org, done }: { org: Organisation; done?: () => void }) {
  const { slug } = useShell()
  return (
    <Form
      fields={[
        { name: 'name', label: 'Organisation name', value: org.name, maxLength: 120 },
        { name: 'industry', label: 'Industry', value: org.industry, optional: true, maxLength: 120 },
        { name: 'contactEmail', type: 'email', label: 'Contact email', value: org.contactEmail },
        {
          name: 'contactPhone',
          type: 'tel',
          label: 'Contact phone',
          value: org.contactPhone,
          optional: true,
          maxLength: 40,
        },
        {
          name: 'timezone',
          label: 'Timezone',
          value: org.timezone,
          hint: 'Use a named timezone, for example Africa/Blantyre.',
        },
      ]}
      validate={(v) => {
        if (v.name.length < 2 || v.name.length > 120) {
          return 'Organisation name must be between 2 and 120 characters.'
        }
        if (v.industry && v.industry.length > 120) {
          return 'Industry must be 120 characters or fewer.'
        }
        if (v.contactPhone && v.contactPhone.length > 40) {
          return 'Contact phone must be 40 characters or fewer.'
        }
        try {
          new Intl.DateTimeFormat('en', { timeZone: v.timezone })
        } catch {
          return 'Enter a valid timezone.'
        }
      }}
      submit={(api, v) => api.updateOrganisation(slug, v)}
      refresh={['organisation', 'onboarding', 'session']}
      done={done}
      success="Organisation saved"
    />
  )
}
export function SettingsView() {
  const { slug, base, owner } = useShell()
  const orgQuery = useOrganisation(slug)
  const auditQuery = useAuditLogs(slug, owner)
  if (waiting(orgQuery) || (owner && waiting(auditQuery))) {
    return <Wait queries={owner ? [orgQuery, auditQuery] : [orgQuery]} />
  }
  const org = orgQuery.data!,
    settings = org.settings,
    keys = [
      'allowPinEntry',
      'notifyLateArrivals',
      'notifyMissedCheckouts',
      'notifyCorrectionRequests',
      'dailySummaryEmail',
    ] as const
  const labels = [
    'Allow workplace PIN entry',
    'Notify on late arrivals',
    'Notify on missed check-outs',
    'Notify on correction requests',
    'Send a daily summary',
  ]
  return (
    <>
      <Heading
        title="Settings"
        note="Organisation details, attendance rules and account preferences."
      />
      <Panel title="Organisation profile">
        <OrgForm org={org} />
      </Panel>
      <Panel title="Workspace preferences">
        {DATA_SOURCE === 'sample' ? (
          <Form
            fields={[
              {
                group: 'Attendance verification',
                name: 'minGpsAccuracyMeters',
                type: 'number',
                label: 'Maximum GPS uncertainty (metres)',
                min: 1,
                max: 500,
                value: settings.minGpsAccuracyMeters ?? undefined,
              },
              ...keys.map((k, i) => ({
                group: k === 'allowPinEntry' ? 'Attendance verification' : 'Notification delivery',
                name: k,
                label: labels[i],
                type: 'checkbox',
                value: settings[k] ? 'on' : '',
              })),
            ]}
            submit={(api, v) =>
              api.updateOrganisation(slug, {
                settings: {
                  minGpsAccuracyMeters: Number(v.minGpsAccuracyMeters),
                  ...Object.fromEntries(keys.map((k) => [k, v[k] === 'on'])),
                },
              })
            }
            refresh={['organisation', 'my-work']}
            success="Preferences saved"
          />
        ) : (
          <>
            <dl className="facts">
              <dt>Country</dt>
              <dd>{org.country || '—'}</dd>
              <dt>Workplace PIN length</dt>
              <dd>{settings.pinLength} digits</dd>
              <dt>PIN entry fallback</dt>
              <dd>{settings.allowPinEntry === null ? '—' : settings.allowPinEntry ? 'Allowed' : 'Disabled'}</dd>
              <dt>Default maximum GPS uncertainty</dt>
              <dd>{settings.minGpsAccuracyMeters === null ? '—' : `${settings.minGpsAccuracyMeters} m`}</dd>
              <dt>Late arrival notifications</dt>
              <dd>{settings.notifyLateArrivals === null ? '—' : settings.notifyLateArrivals ? 'Enabled' : 'Disabled'}</dd>
              <dt>Missed check-out notifications</dt>
              <dd>{settings.notifyMissedCheckouts === null ? '—' : settings.notifyMissedCheckouts ? 'Enabled' : 'Disabled'}</dd>
              <dt>Correction request notifications</dt>
              <dd>{settings.notifyCorrectionRequests === null ? '—' : settings.notifyCorrectionRequests ? 'Enabled' : 'Disabled'}</dd>
              <dt>Daily summary email</dt>
              <dd>{settings.dailySummaryEmail === null ? '—' : settings.dailySummaryEmail ? 'Enabled' : 'Disabled'}</dd>
            </dl>
            <p className="caption">
              Organisation-level attendance and notification defaults are managed by the API in this
              release. Geofence radius and GPS uncertainty can be customised per workplace.
            </p>
          </>
        )}
      </Panel>
      {owner && DATA_SOURCE === 'api' && <EmployerSecurity registrationMode={org.registrationMode} policy={org.attendanceSecurity} timezone={org.timezone} />}
      <Panel title="Team roles">
        <Link className="text-link" href={`${base}/employees`}>
          Manage employee and supervisor roles →
        </Link>
      </Panel>
      {owner && (
        <Panel title="Audit log">
          <p className="caption">Showing up to the latest 100 security and setup events.</p>
          <Grid
            headers={['Time', 'Action', 'Resource ID', 'Actor ID']}
            rows={(auditQuery.data ?? []).map((entry) => [
              formatDateTime(entry.createdAt, org.timezone),
              entry.action,
              entry.resourceId,
              entry.actorUserId ?? 'System',
            ])}
            empty="No audit events recorded yet."
          />
        </Panel>
      )}
      <AccountSecurityPanel />
    </>
  )
}
export function Help() {
  return (
    <>
      <Heading title="Help and support" />
      <Panel title="Checking in">
        <p>
          Scan the workplace poster or use its PIN. Both need a fresh location reading. Allow
          location access in your browser and try again near the workplace entrance.
        </p>
      </Panel>
      <Panel title="A shift is missing">
        <p>
          Open History in the employee app and request a correction. The reviewer can compare your
          proposed times with the original record.
        </p>
      </Panel>
      <Panel title="Contact">
        <Contact />
      </Panel>
    </>
  )
}
export function Onboarding() {
  const { slug, base } = useShell(),
    router = useRouter()
  const orgQuery = useOnboarding(slug),
    workplacesQuery = useWorkplaces(slug),
    schedulesQuery = useSchedules(slug),
    employeesQuery = useEmployees(slug)
  const [reviewIndex, setReviewIndex] = useState<number | null>(null)
  if (waiting(orgQuery, workplacesQuery, schedulesQuery, employeesQuery)) {
    return <Wait queries={[orgQuery, workplacesQuery, schedulesQuery, employeesQuery]} />
  }
  const org = orgQuery.data!,
    workplaces = workplacesQuery.data!,
    schedules = schedulesQuery.data!,
    employees = employeesQuery.data!
  const steps = ['organisation', 'workplace', 'hours', 'employees', 'qr', 'done'] as const
  const labels = [
    'Organisation profile',
    'First workplace',
    'Working hours',
    'Invite employees',
    'Workplace poster',
    'Setup complete',
  ]
  const savedIndex = steps.indexOf(org.onboardingStep)
  const index = Math.min(reviewIndex ?? savedIndex, savedIndex), step = steps[index],
    next = steps[index + 1]
  const canComplete = workplaces.length > 0 && schedules.length > 0 && employees.length > 0
  const ready =
    step === 'workplace'
      ? workplaces.length > 0
      : step === 'hours'
        ? schedules.length > 0
        : step === 'employees'
          ? employees.length > 0
          : step === 'qr'
            ? canComplete
            : true
  return (
    <>
      <Heading title="Workspace setup" note={`Step ${index + 1} of 6 · ${org.name}`} />
      <ol className="steps">
        {labels.map((l, i) => (
          <li aria-current={i === index ? 'step' : undefined} key={l}>
            {i + 1}. {l}
          </li>
        ))}
      </ol>
      <Panel title={labels[index]}>
        {step === 'organisation' && <OrgForm org={org} />}
        {step === 'workplace' && (
          <>
            {DATA_SOURCE === 'api' && (
              <details style={{ marginBottom: '1rem' }}>
                <summary>Review organisation details ({org.name})</summary>
                <OrgForm org={org} />
              </details>
            )}
            {workplaces.length ? (
              <p>{workplaces[0].name} is ready.</p>
            ) : (
              <WorkplaceForm done={() => {}} />
            )}
          </>
        )}
        {step === 'hours' &&
          (schedules.length ? (
            <p>
              {schedules[0].name}: {schedules[0].startTime}–{schedules[0].endTime}
            </p>
          ) : (
            <ScheduleForm done={() => {}} />
          ))}
        {step === 'employees' &&
          (employees.length ? (
            <p>{employees.length} employee invitation(s) created.</p>
          ) : (
            <EmployeeForm workplaces={workplaces} schedules={schedules} done={() => {}} />
          ))}
        {step === 'qr' && workplaces[0] && <Poster workplace={workplaces[0]} />}
        {step === 'done' && <p>Your workforce workspace is ready.</p>}
        <div className="row">
          {index > 0 && <button className="btn outline" onClick={() => setReviewIndex(index - 1)}>← Previous step</button>}
          {index < savedIndex && <button className="btn primary" onClick={() => setReviewIndex(index + 1 === savedIndex ? null : index + 1)}>Next step →</button>}
          {index === savedIndex && next && ready && (
            <Action
              label={step === 'qr' ? 'Complete setup' : 'Continue setup'}
              refresh={['organisation', 'onboarding']}
              submit={(api) => api.setOnboardingStep(slug, next)}
            />
          )}
          <button className="btn outline" onClick={() => router.push(`${base}/dashboard`)}>
            {step === 'done' ? 'Open dashboard' : 'Save and leave'}
          </button>
        </div>
      </Panel>
    </>
  )
}
