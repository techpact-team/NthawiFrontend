'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import {
  useCorrections,
  useEmployeeInvitationStatus,
  usePlans,
  useSubscription,
  useEmployees,
  useSchedules,
  useWorkplaces,
} from '@/lib/api/hooks'
import { DATA_SOURCE } from '@/lib/api/client'
import { ApiError, describeError } from '@/lib/api/errors'
import { useApiAction } from '@/lib/api/hooks'
import { WEEKDAY_LABELS, WEEK_ORDER, formatDateTime, formatDuration } from '@/lib/time'
import { summarise } from '@/lib/attendance/logic'
import { useShell } from './shell'
import { DayTable, useDayBook } from './attendance-data'
import {
  Action,
  badge,
  Empty,
  Filter,
  Grid,
  Heading,
  human,
  Metrics,
  Modal,
  Panel,
  Status,
  TaskModal,
  Wait,
  waiting,
  type Cell,
} from './work-ui'
import { EmployeeForm, ScheduleForm, WorkplaceForm } from './workforce-forms'
import { currentCredential, EmployerDeviceSection, useCredentialDirectory } from './device-registration'
import { Boundary, Poster } from './workplace-location'
import { CorrectionList } from './corrections'

function ShareActivationLink({ slug, employeeId }: { slug: string; employeeId: string }) {
  const { run, pending } = useApiAction()
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const generating = useRef(false)

  return (
    <Modal label="Share activation link" title="Shareable employee activation link">
      {() => (
        <div className="form">
          <p>
            Generate a 48-hour activation link to share directly with this employee. Generating a new
            link revokes any earlier pending link.
          </p>
          {link ? (
            <>
              <label className="field">
                Activation link
                <input type="text" readOnly value={link} />
              </label>
              <div className="row">
                <button
                  type="button"
                  className="btn outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link)
                      setCopied(true)
                      setCopyError('')
                    } catch {
                      setCopied(false)
                      setCopyError('Could not copy automatically. Select the link and copy it manually.')
                    }
                  }}
                >
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
              {copyError && <p role="alert" className="error">{copyError}</p>}
              <small>
                Existing Nthawi users can accept this link with their current password. New users
                should use an email invitation.
              </small>
            </>
          ) : (
            <button
              type="button"
              className="btn primary"
              disabled={pending}
              onClick={async () => {
                if (generating.current) return
                generating.current = true
                setCopied(false)
                setCopyError('')
                try {
                  const result = await run((api) => api.createEmployeeActivationLink(slug, employeeId))
                  if (result.ok) setLink(result.data.activationLink)
                } finally {
                  generating.current = false
                }
              }}
            >
              {pending ? 'Generating…' : 'Generate activation link'}
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}

function EmployeeInvitationSummary({
  status,
  error,
  timezone,
}: {
  status?: import('@/lib/domain/types').EmployeeInvitationStatus
  error?: unknown
  timezone: string
}) {
  if (error || !status || typeof status !== 'object' || !('deliveryStatus' in status)) {
    return (
      <p className="caption">
        An invitation was generated and the email queued. Acceptance of the email request does not
        confirm inbox delivery.
      </p>
    )
  }

  const expiryText = status.expiresAt ? ` Expires ${formatDateTime(status.expiresAt, timezone)}.` : ''
  if (
    status.deliveryStatus === 'temporary_failure' ||
    status.deliveryStatus === 'permanent_failure' ||
    status.deliveryStatus === 'exhausted'
  ) {
    return (
      <p className="caption" role="status">
        Invitation email could not be delivered ({human(status.deliveryStatus)}
        {status.failureReason ? ` · ${status.failureReason}` : ''}).{expiryText} Resend the
        invitation or generate a shareable activation link.
      </p>
    )
  }

  if (status.status === 'expired') {
    return (
      <p className="caption" role="status">
        The previous invitation expired.{expiryText} Issue a replacement invitation or shareable
        activation link.
      </p>
    )
  }

  if (status.providerAccepted && !status.confirmedDelivery) {
    return (
      <p className="caption" role="status">
        Invitation email was accepted by the mail provider; this is not confirmation of inbox
        delivery.{expiryText}
      </p>
    )
  }

  return (
    <p className="caption" role="status">
      An invitation was generated and the email queued ({human(status.status)} ·{' '}
      {human(status.deliveryStatus)}).{expiryText} Acceptance does not provide confirmed delivery.
    </p>
  )
}

function RemoveEmployeeAction({
  slug,
  employeeId,
  fullName,
  employeeCode,
  onRemoved,
}: {
  slug: string
  employeeId: string
  fullName: string
  employeeCode: string
  onRemoved: () => void
}) {
  const { run, pending } = useApiAction()
  const inFlight = useRef(false)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')

  return (
    <Modal
      label="Remove employee"
      title={`Permanently remove ${fullName}`}
      triggerClassName="btn outline danger-btn"
    >
      {(close) => (
        <div className="form">
          <p>
            Permanently remove <strong>{fullName}</strong> (<code>{employeeCode}</code>)? This action
            cannot be undone.
          </p>
          <ul className="caption" style={{ paddingLeft: '1.2rem', margin: 0 }}>
            <li>
              Personal contact details (name, email, phone), organisation access, assignments,
              pending invitations, and attendance device credentials will be removed or revoked,
              freeing their email address for future reuse.
            </li>
            <li>
              Historical attendance records, audit logs, and the <code>{employeeCode}</code>{' '}
              identifier reservation are retained for reporting and compliance integrity.
            </li>
            <li>
              Any open attendance sessions or pending correction requests must be resolved before
              permanent removal.
            </li>
          </ul>
          <label className="field confirmation-check">
            <span>
              <input
                type="checkbox"
                checked={confirmed}
                disabled={pending}
                onChange={(event) => {
                  setConfirmed(event.target.checked)
                  setError('')
                }}
              />{' '}
              I understand this permanently removes personal access while retaining historical
              attendance records.
            </span>
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row">
            <button
              type="button"
              className="btn outline danger-btn"
              disabled={pending || !confirmed}
              aria-busy={pending}
              onClick={async () => {
                if (inFlight.current || pending || !confirmed) return
                inFlight.current = true
                setError('')
                try {
                  const result = await run((api) => api.removeEmployee(slug, employeeId), {
                    success: `${fullName} permanently removed`,
                    invalidate: [
                      'employees',
                      'employee',
                      'employee-invitation',
                      'subscription',
                      'dashboard-summary',
                      'dashboard-analytics',
                      'reports',
                      'attendance',
                      'attendance-live',
                      'attendance-records',
                      'timesheets',
                      'credential-directory',
                      'my-work',
                      'device-status',
                      'audit-logs',
                      'tenants',
                    ],
                    onError: (err) => setError(describeError(err).description),
                  })
                  if (result.ok) {
                    close()
                    onRemoved()
                  }
                } finally {
                  inFlight.current = false
                }
              }}
            >
              {pending ? 'Removing…' : 'Permanently remove employee'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function EmployeeAllowance({ slug, base }: { slug: string; base: string }) {
  const subscription = useSubscription(slug)
  const plans = usePlans()
  const data = subscription.data
  const plan = plans.data?.find(p => p.id === data?.planId)
  // The server says the limit is suspended for the pilot: no allowance or upgrade prompt.
  if (data?.employeeLimitEnforced === false) return <section className="employee-allowance" aria-label="Employee allowance">
    <div className="row allowance-summary">
      <strong>Free pilot</strong>
      <span>{data.activeEmployees} active or invited</span>
    </div>
    <p className="caption">Employee limits are not applied during the pilot.</p>
  </section>
  if (!data || !plan) return <p className="caption" role="status">{subscription.error || plans.error
    ? 'Employee allowance could not be loaded. The server will check it when you save.'
    : 'Checking employee allowance…'}</p>
  const limit = plan.maxEmployees
  const full = limit !== null && data.activeEmployees >= limit
  return <section className="employee-allowance" aria-label="Employee allowance">
    <div className="row allowance-summary">
      <strong>{plan.name} plan</strong>
      <span>{data.activeEmployees} / {limit ?? 'Unlimited'} employees</span>
    </div>
    {limit !== null && limit > 0 && <progress aria-label="Employee allowance used" value={Math.min(data.activeEmployees, limit)} max={limit} />}
    <p className="caption">{full ? 'Your employee allowance is full. Active employees and pending invitations count toward it.'
      : 'Active employees and pending invitations count toward your allowance.'}</p>
    <Link className="text-link" href={`${base}/subscription`}>Manage subscription</Link>
  </section>
}

function DeleteWorkplace({ id, name, detail = false }: { id: string; name: string; detail?: boolean }) {
  const { base, slug } = useShell()
  const router = useRouter()
  return <Action
    label="Delete workplace"
    confirm={`Delete ${name}? This stops its QR code and PIN, ends assignments and removes unrecorded upcoming shifts. Employees and recorded attendance will be kept. This cannot be undone.`}
    success="Workplace deleted."
    submit={async api => {
      await api.deleteWorkplace(slug, id)
      if (detail) router.replace(`${base}/workplaces`)
    }}
    refresh={['workplaces', 'workplace', 'employees', 'employee', 'onboarding', 'dashboard-summary', 'dashboard-analytics', 'attendance', 'my-work', 'schedules']}
  />
}

function WorkplacesList({
  link,
}: {
  link: (href: string, text: string) => Cell
}) {
  const { slug, owner } = useShell()
  const workplacesQuery = useWorkplaces(slug)
  const employeesQuery = useEmployees(slug)
  if (waiting(workplacesQuery, employeesQuery)) {
    return <Wait queries={[workplacesQuery, employeesQuery]} />
  }
  const workplaces = workplacesQuery.data!
  const employees = employeesQuery.data!
  return (
    <>
      <Heading
        title="Workplaces"
        note="Manage locations and the codes your team uses to register a shift."
      >
        <Modal label="Add workplace">{(done) => <WorkplaceForm done={done} />}</Modal>
      </Heading>
      <Panel title="Workplace directory">
        <Grid
          headers={['Workplace', 'Address', 'Employees', 'Geofence', 'Status', ...(owner ? ['Actions'] : [])]}
          rows={workplaces.map((w) => [
            link(`workplaces/${w.id}`, w.name),
            w.address,
            employees.filter((e) => e.workplaceId === w.id && e.status !== 'deactivated' && e.status !== 'removed').length,
            w.geofenceEnabled ? `${w.radiusMeters} m` : 'Disabled',
            badge(w.status),
            ...(owner ? [{ text: '', view: <DeleteWorkplace id={w.id} name={w.name} /> }] : []),
          ])}
        />
      </Panel>
    </>
  )
}

function SchedulesList() {
  const { slug } = useShell()
  const schedulesQuery = useSchedules(slug)
  const employeesQuery = useEmployees(slug)
  if (waiting(schedulesQuery, employeesQuery)) {
    return <Wait queries={[schedulesQuery, employeesQuery]} />
  }
  const schedules = schedulesQuery.data!
  const employees = employeesQuery.data!
  return (
    <>
      <Heading
        title="Work schedules"
        note="Times use the organisation’s timezone. Assign employees from their profiles."
      >
        <Modal label="Add schedule">{(done) => <ScheduleForm done={done} />}</Modal>
      </Heading>
      <Panel title="Weekly schedule">
        <Grid
          className="attendance-table"
          headers={[
            'Schedule',
            ...WEEK_ORDER.map((d) => WEEKDAY_LABELS[d]),
            'Grace / break',
            'Employees',
            'Actions',
          ]}
          rows={schedules.map((s) => [
            s.name,
            ...WEEK_ORDER.map((d) => {
              const hours = s.workingDays?.find((day) => day.dayOfWeek === d)
              if (hours) return `${hours.startTime}–${hours.endTime}${hours.endsNextDay ? ' (+1 day)' : ''}`
              return !s.workingDays && s.days.includes(d) ? `${s.startTime}–${s.endTime}` : '—'
            }),
            `${s.flexible ? 'Flexible' : s.graceMinutes + ' min'} / ${
              s.workingDays?.some((day) => day.breakMinutes !== s.breakMinutes) ? 'Varies' : `${s.breakMinutes} min`
            }`,
            employees.filter((e) => e.scheduleId === s.id).length,
            {
              text: s.name,
              view: (
                <div className="row">
                  <Modal label="Edit" title={`Edit ${s.name}`}>
                    {(done) => <ScheduleForm done={done} schedule={s} />}
                  </Modal>
                  <Action
                    label="Delete"
                    confirm={`Delete ${s.name}? Assigned schedules must be reassigned first.`}
                    refresh={['schedules', 'my-work', 'my-attendance', 'dashboard-analytics', 'dashboard-summary']}
                    submit={(api) => api.deleteSchedule(slug, s.id)}
                  />
                </div>
              ),
            },
          ])}
        />
      </Panel>
    </>
  )
}

export function Workforce({ page, id }: { page: string; id?: string }) {
  const { base, owner, slug, search } = useShell(),
    [status, setStatus] = useState(''),
    [wp, setWp] = useState(''),
    [role, setRole] = useState('')

  const link = (href: string, text: string): Cell => ({
    text,
    view: (
      <Link className="text-link" href={`${base}/${href}`}>
        {text}
      </Link>
    ),
  })

  if (!id && page === 'workplaces') return <WorkplacesList link={link} />
  if (!id && page === 'schedules') return <SchedulesList />

  return (
    <WorkforceWithAttendance
      page={page}
      id={id}
      base={base}
      owner={owner}
      slug={slug}
      search={search}
      status={status}
      setStatus={setStatus}
      wp={wp}
      setWp={setWp}
      role={role}
      setRole={setRole}
      link={link}
    />
  )
}

function WorkforceWithAttendance({
  page,
  id,
  base,
  owner,
  slug,
  search,
  status,
  setStatus,
  wp,
  setWp,
  role,
  setRole,
  link,
}: {
  page: string
  id?: string
  base: string
  owner: boolean
  slug: string
  search: string
  status: string
  setStatus: (v: string) => void
  wp: string
  setWp: (v: string) => void
  role: string
  setRole: (v: string) => void
  link: (href: string, text: string) => Cell
}) {
  const router = useRouter()
  const { member } = useShell()
  const resending = useRef<string | null>(null)
  const book = useDayBook(id ? 30 : 1, false, {
      ...(id && page === 'employees' ? { employeeId: id } : {}),
      ...(id && page === 'workplaces' ? { workplaceId: id } : {}),
    }),
    cor = useCorrections(id && page === 'employees' ? slug : null),
    devices = useCredentialDirectory(slug, page === 'employees' && DATA_SOURCE === 'api'),
    invitationStatus = useEmployeeInvitationStatus(
      slug,
      id ?? null,
      Boolean(id && page === 'employees' && owner && DATA_SOURCE === 'api'),
    )
  // Load the plan allowance with the directory: EmployeeAllowance mounts after
  // the day book and reuses these SWR keys, saving a request round trip.
  const allowance = owner && !id && page === 'employees'
  useSubscription(allowance ? slug : null)
  usePlans(allowance)

  if (waiting(...book.queries) || (id && page === 'employees' && waiting(cor)) ||
      (page === 'employees' && DATA_SOURCE === 'api' && waiting(devices))) {
    return <Wait queries={[...book.queries, cor, devices]} />
  }
  const employees = book.employees.data!,
    workplaces = book.workplaces.data!,
    schedules = book.schedules.data!
  const supply = { workplaces, schedules }
  const devicesByEmployee = new Map<string, typeof devices.data>()
  for (const key of devices.data ?? []) {
    const rows = devicesByEmployee.get(key.employeeId) ?? []
    rows.push(key)
    devicesByEmployee.set(key.employeeId, rows)
  }
  const deviceCell = (employeeId: string): Cell => {
    if (DATA_SOURCE !== 'api') return '—'
    const rows = devicesByEmployee.get(employeeId) ?? []
    const approved = rows.find((key) => key.status === 'approved')
    const pending = rows.find((key) => key.status === 'pending')
    if (approved && pending) return {
      text: 'approved; replacement pending',
      view: <span><Status value="approved" /> <small>Replacement pending</small></span>,
    }
    const key = currentCredential(rows)
    return key
      ? { text: human(key.status), view: <Status value={key.status} /> }
      : badge('not_registered')
  }

  if (id && page === 'employees') {
    const e = employees.find((item) => item.id === id)
    if (!e) return <Empty>Employee not found in this workspace.</Empty>
    const history = book.rows.filter((r) => r.employee.id === id),
      s = summarise(history)
    return (
      <>
        <Heading title={e.fullName} note={`${e.employeeCode} · ${e.position}`}>
          {owner && (
            <Modal label="Edit employee">
              {(done) => <EmployeeForm employee={e} {...supply} done={done} />}
            </Modal>
          )}
        </Heading>
        <Panel title="Contact and assignment">
          <dl className="facts">
            <dt>Email</dt>
            <dd>{e.email}</dd>
            {e.phone && (
              <>
                <dt>Phone</dt>
                <dd>{e.phone}</dd>
              </>
            )}
            <dt>Workplace</dt>
            <dd>{workplaces.find((w) => w.id === e.workplaceId)?.name || 'Unassigned'}</dd>
            <dt>Schedule</dt>
            <dd>{schedules.find((sch) => sch.id === e.scheduleId)?.name || 'Unassigned'}</dd>
          </dl>
        </Panel>
        {DATA_SOURCE === 'api' && (
          <EmployerDeviceSection employeeId={e.id} employeeName={e.fullName} timezone={book.tz}
            replacementRequestedAt={e.replacementRequestedAt} />
        )}
        <Panel title="Account access">
          <p>
            {e.role === 'supervisor' ? 'Supervisor' : 'Employee'} ·{' '}
            <Status value={e.status === 'invited' ? 'invitation_pending'
              : e.status === 'active' ? 'account_activated' : e.status} />
          </p>
          {e.status === 'invited' && (
            <EmployeeInvitationSummary
              status={invitationStatus.data}
              error={invitationStatus.error}
              timezone={book.tz}
            />
          )}
          {owner && member?.employeeId !== e.id ? (
            <div className="row">
              <Action
                label={e.status === 'deactivated' ? 'Reactivate' : 'Deactivate'}
                confirm={
                  e.status === 'deactivated'
                    ? `Reactivate ${e.fullName}? Their organisation access will be restored (or an invitation issued if not yet activated) and future shifts will resume.`
                    : `Deactivate ${e.fullName}? Their access, pending invitations, and approved attendance credentials will be revoked, and future shifts will be cleared. Historical attendance records are retained.`
                }
                success={e.status === 'deactivated' ? `${e.fullName} reactivated` : `${e.fullName} deactivated`}
                refresh={[
                  'employees',
                  'employee',
                  'employee-invitation',
                  'subscription',
                  'dashboard-summary',
                  'dashboard-analytics',
                  'reports',
                  'attendance',
                  'attendance-live',
                  'attendance-records',
                  'timesheets',
                  'credential-directory',
                  'my-work',
                  'device-status',
                  'audit-logs',
                  'tenants',
                ]}
                submit={(api) => api.setEmployeeActive(slug, id, e.status === 'deactivated')}
              />
              {e.status === 'invited' && (
                <>
                  <Action
                    label="Resend invitation"
                    confirm="Generate a fresh invitation? The previous pending link will stop working. Email delivery is not confirmed by this action."
                    success="Invitation generated and queued for email delivery"
                    refresh={['employees', 'employee-invitation']}
                    submit={async (api) => {
                      // Issuance is not idempotent; block a second request for
                      // the same employee until the first one settles.
                      if (resending.current === id) {
                        throw new ApiError('conflict', 'An invitation is already being generated. Wait for it to finish.')
                      }
                      resending.current = id
                      try {
                        return await api.resendInvitation(slug, id)
                      } finally {
                        if (resending.current === id) resending.current = null
                      }
                    }}
                  />
                  <ShareActivationLink slug={slug} employeeId={id} />
                </>
              )}
              <RemoveEmployeeAction
                slug={slug}
                employeeId={e.id}
                fullName={e.fullName}
                employeeCode={e.employeeCode}
                onRemoved={() => router.replace(`${base}/employees`)}
              />
            </div>
          ) : owner ? (
            <p className="caption">Your own owner-linked employee record cannot be deactivated or removed here.</p>
          ) : null}
        </Panel>
        <Metrics
          items={[
            [
              DATA_SOURCE === 'api' ? 'Gross elapsed hours · 30 days' : 'Completed hours · 30 days',
              formatDuration(
                DATA_SOURCE === 'api'
                  ? history.reduce<number | null>((sum, item) =>
                      item.workedMinutes === null ? sum : (sum ?? 0) + item.workedMinutes, null)
                  : s.workedMinutes,
              ),
            ],
            ['Late arrivals', s.late],
            [
              DATA_SOURCE === 'api' ? 'Incomplete check-outs' : 'Missing check-outs',
              s.missingCheckout,
            ],
          ]}
        />
        <Panel title="Attendance history">
          <DayTable rows={history} tz={book.tz} base={base} />
        </Panel>
        <Panel title="Correction history">
          <CorrectionList
            requests={cor.data!.filter((c) => c.employeeId === id)}
            timezone={book.tz}
          />
        </Panel>
      </>
    )
  }

  if (id && page === 'workplaces') {
    const w = workplaces.find((item) => item.id === id)
    if (!w) return <Empty>Workplace not found.</Empty>
    return (
      <>
        <Heading title={w.name} note={w.address}>
          {owner && (
            <div className="row"><Modal label="Edit workplace">
              {(done) => <WorkplaceForm workplace={w} done={done} />}
            </Modal><DeleteWorkplace id={w.id} name={w.name} detail /></div>
          )}
        </Heading>
        <Panel title="Location and boundary">
          <Boundary point={w} confirmed={Boolean(w.locationSource)} />
        </Panel>
        <Poster key={w.credentials?.qrToken} workplace={w} />
        <Panel title="Assigned employees">
          <Grid
            className="attendance-table"
            headers={['Employee', 'Role']}
            rows={employees
              .filter((e) => e.workplaceId === id)
              .map((e) => [link(`employees/${e.id}`, e.fullName), e.position])}
          />
        </Panel>
        <Panel title="Today’s attendance">
          <DayTable
            rows={book.rows.filter((r) => r.workplace?.id === id && r.date === book.today)}
            tz={book.tz}
            base={base}
          />
        </Panel>
      </>
    )
  }

  return (
    <>
      <Heading
        title="Employees"
        note={
          owner
            ? 'Manage invitations, workplace assignments and employee access.'
            : 'Employees assigned to your workplaces.'
        }
      >
        {owner && (
          <TaskModal action="invite" label="Add employee">
            {(done) => <EmployeeForm done={done} {...supply} />}
          </TaskModal>
        )}
      </Heading>
      <Panel title="Employee directory">
        {owner && <EmployeeAllowance slug={slug} base={base} />}
        <div className="filters">
          <Filter
            label="Workplace"
            value={wp}
            set={setWp}
            all="All workplaces"
            options={workplaces.map((w) => [w.id, w.name])}
          />
          <Filter
            label="Account status"
            value={status}
            set={setStatus}
            all="All statuses"
            options={[
              ['active', 'Active'],
              ['invited', 'Invited'],
              ['deactivated', 'Deactivated'],
            ]}
          />
          <Filter
            label="Role"
            value={role}
            set={setRole}
            all="All roles"
            options={[
              ['employee', 'Employee'],
              ['supervisor', 'Supervisor'],
            ]}
          />
        </div>
        <Grid
          className="attendance-table mobile-records"
          headers={[
            'Employee',
            'Employee ID',
            'Workplace',
            'Position',
            'Account',
            'Attendance device',
            'Attendance today',
          ]}
          rows={employees
            .filter(
              (e) =>
                (!wp || wp === e.workplaceId) &&
                (!status || status === e.status) &&
                (!role || role === e.role) &&
                `${e.fullName} ${e.employeeCode}`.toLowerCase().includes(search.toLowerCase()),
            )
            .map((e) => [
              link(`employees/${e.id}`, e.fullName),
              e.employeeCode,
              workplaces.find((w) => w.id === e.workplaceId)?.name || 'Unassigned',
              e.position,
              badge(e.status === 'invited' ? 'invitation_pending'
                : e.status === 'active' ? 'account_activated' : e.status),
              deviceCell(e.id),
              badge(book.rows.find((r) => r.employee.id === e.id)?.status || null),
            ])}
        />
      </Panel>
    </>
  )
}
