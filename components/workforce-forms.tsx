'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import type {
  Employee,
  EmployeeInput,
  Schedule,
  ScheduleInput,
  Workplace,
  WorkplaceInput,
} from '@/lib/domain/types'
import { DATA_SOURCE } from '@/lib/api/client'
import { ApiError, ApiHttpError, isTransientNetworkError } from '@/lib/api/errors'
import { creationRequest, creationStorageKey, forgetCreationRequest, type CreationRequest } from '@/lib/api/employee-request'
import { useOrganisation } from '@/lib/api/hooks'
import { WEEKDAY_NAMES, WEEK_ORDER } from '@/lib/time'
import { GEOFENCE } from '@/lib/config/map'
import { isValidLatitude, isValidLongitude } from '@/lib/geo'
import { Form, type ErrorDetail, type FieldSpec } from './work-ui'
import { EmployerDeviceSection } from './device-registration'
import { useShell } from './shell'
import { WorkplaceLocationPicker, pinIssue, type Candidate, type ConfirmedPin } from './workplace-pin'
import { shiftLengthMinutes } from '@/lib/attendance/logic'

export function EmployeeForm({
  employee: e,
  workplaces,
  schedules,
  done,
}: {
  employee?: Employee
  workplaces: Workplace[]
  schedules: Schedule[]
  done: () => void
}) {
  const { slug, session, base } = useShell()
  const requestRef = useRef<CreationRequest | null>(null)
  const requestKey = creationStorageKey(session.user.id, slug)
  const activeWorkplaces = workplaces.filter(w => w.status === 'active')
  const invalidWorkplace = Boolean(e?.workplaceId && !activeWorkplaces.some(w => w.id === e.workplaceId))
  const organisation = useOrganisation(slug)
  const timezone = organisation.data?.timezone ?? 'Africa/Blantyre'
  const emailLocked = Boolean(e?.membershipId)
  const createdEmployee = useRef<Employee | null>(null)
  const [savedEmployee, setSavedEmployee] = useState<Employee | null>(null)
  if (savedEmployee) return <div className="form">
    <p role="status">
      <strong>{savedEmployee.fullName} has been saved.</strong>{' '}
      Employee ID: <code>{savedEmployee.employeeCode}</code>.{' '}
      {DATA_SOURCE === 'api' && organisation.data?.registrationMode === 'automatic'
        ? 'Invited employees can register their first device after signing in. Review their request in Settings. Only issue a code for supervised setup.'
        : DATA_SOURCE === 'api'
        ? 'You can issue an attendance registration code now or finish this later from the employee record.'
        : 'You can finish setup or manage assignments from the employee record.'}
    </p>
    {DATA_SOURCE === 'api' && (
      <EmployerDeviceSection employeeId={savedEmployee.id} employeeName={savedEmployee.fullName} timezone={timezone}
        replacementRequestedAt={savedEmployee.replacementRequestedAt} />
    )}
    <button type="button" className="btn outline" onClick={done}>Done</button>
  </div>
  return (
    <>
    <Form
      done={() => { if (!createdEmployee.current) done() }}
      refresh={['employees', 'subscription', 'tenants', 'organisation', 'onboarding', 'dashboard-summary', 'dashboard-analytics', 'reports', 'my-work', 'my-attendance']}
      button={e ? 'Save employee' : 'Create invitation'}
      fields={[
        {
          group: 'Identity and contact',
          name: 'fullName',
          label: 'Full name',
          value: e?.fullName,
          maxLength: 120,
        },
        ...(e
          ? [
              {
                group: 'Identity and contact',
                name: 'employeeCode',
                label: 'Employee ID',
                value: e.employeeCode,
                maxLength: 50,
                readOnly: true,
                optional: true,
                hint: 'Employee ID is generated automatically and preserved during editing.',
              } satisfies FieldSpec,
            ]
          : []),
        {
          group: 'Identity and contact',
          name: 'email',
          label: 'Email address',
          type: 'email',
          value: e?.email,
          maxLength: 254,
          readOnly: emailLocked,
          hint: emailLocked
            ? 'Email cannot be changed once the employee has accepted their invitation.'
            : undefined,
        },
        {
          group: 'Identity and contact',
          name: 'phone',
          label: 'Phone',
          type: 'tel',
          optional: true,
          value: e?.phone,
          maxLength: 40,
        },
        {
          group: 'Assignment and access',
          name: 'position',
          label: 'Position',
          value: e?.position,
          maxLength: 100,
        },
        {
          group: 'Assignment and access',
          name: 'workplaceId',
          label: 'Assigned workplace',
          value: invalidWorkplace ? '' : e?.workplaceId || '',
          optional: true,
          hint: invalidWorkplace ? 'The previous workplace is inactive or unavailable. Choose an active workplace or leave unassigned.' : undefined,
          options: [['', 'Unassigned'], ...activeWorkplaces.map((w): [string, string] => [w.id, w.name])],
        },
        {
          group: 'Assignment and access',
          name: 'scheduleId',
          label: 'Working schedule',
          value: e?.scheduleId || '',
          optional: true,
          options: [['', 'Unassigned'], ...schedules.map((s): [string, string] => [s.id, s.name])],
        },
        {
          group: 'Assignment and access',
          name: 'role',
          label: 'Role',
          value: e?.role,
          options: [
            ['employee', 'Employee'],
            ['supervisor', 'Supervisor of assigned workplace'],
          ],
        },
      ]}
      errorDetail={(error): ErrorDetail => {
        if (!(error instanceof ApiHttpError)) return
        if (error.code === 'EMPLOYEE_LIMIT_REACHED')
          return { action: <Link className="text-link" href={`${base}/subscription`}>Review subscription</Link> }
        const field = ({ WORKPLACE_UNAVAILABLE: 'workplaceId', SCHEDULE_UNAVAILABLE: 'scheduleId', EMPLOYEE_EMAIL_EXISTS: 'email' } as Partial<Record<string, string>>)[error.code]
        return field ? { field } : undefined
      }}
      validate={(v) => {
        if (v.fullName.length < 2 || v.fullName.length > 120) {
          return 'Full name must be between 2 and 120 characters.'
        }
        if (v.position.length < 1 || v.position.length > 100) {
          return 'Position must be between 1 and 100 characters.'
        }
        if (v.phone && v.phone.length > 40) {
          return 'Phone number must be 40 characters or fewer.'
        }
      }}
      submit={async (api, v) => {
        const input: EmployeeInput = {
          fullName: v.fullName,
          email: v.email,
          ...(e ? { employeeCode: e.employeeCode } : {}),
          phone: v.phone || undefined,
          position: v.position,
          workplaceId: v.workplaceId || null,
          scheduleId: v.scheduleId || null,
          role: v.role as EmployeeInput['role'],
        }
        if (e) return api.updateEmployee(slug, e.id, input)
        if (DATA_SOURCE === 'api') {
          requestRef.current = await creationRequest(requestKey, input, requestRef.current)
          input.clientRequestId = requestRef.current.id
        }
        try {
          const created = await api.createEmployee(slug, input)
          forgetCreationRequest(requestKey)
          requestRef.current = null
          createdEmployee.current = created
          setSavedEmployee(created)
          return created
        } catch (error) {
          if (error instanceof ApiHttpError && error.code === 'EMPLOYEE_REQUEST_CONFLICT') {
            forgetCreationRequest(requestKey)
            requestRef.current = null
          }
          // The outcome is unknown: the server may have created the employee.
          // The same request ID is kept, so submitting again cannot duplicate it.
          if (DATA_SOURCE === 'api' && isTransientNetworkError(error))
            throw new ApiError('network', 'Nthawi did not confirm whether this employee was created. Your entries are kept — select Create invitation again. The same request is reused, so no duplicate employee will be created.')
          throw error
        }
      }}
    />
    {e && DATA_SOURCE === 'api' && (
      <EmployerDeviceSection employeeId={e.id} employeeName={e.fullName} timezone={timezone}
        replacementRequestedAt={e.replacementRequestedAt} />
    )}
    </>
  )
}
export function WorkplaceForm({ workplace: w, done }: { workplace?: Workplace; done: () => void }) {
  const { slug } = useShell()
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [confirmed, setConfirmed] = useState<ConfirmedPin | null>(null)
  const [locationMessage, setLocationMessage] = useState('')
  return (
    <div>
      <Form
        done={done}
        groupIntro={(group, form) =>
          group === 'Attendance boundary' && (
            <WorkplaceLocationPicker
              form={form}
              workplace={w}
              candidate={candidate}
              confirmed={confirmed}
              message={locationMessage}
              onCandidate={setCandidate}
              onConfirm={setConfirmed}
              onMessage={setLocationMessage}
            />
          )
        }
        refresh={['workplaces', 'my-work', 'my-attendance', 'organisation', 'onboarding', 'dashboard-analytics', 'dashboard-summary']}
        button={w ? 'Save workplace' : 'Create workplace and codes'}
        fields={[
          {
            group: 'Workplace details',
            name: 'name',
            label: 'Workplace name',
            value: w?.name,
            maxLength: 120,
          },
          {
            group: 'Workplace details',
            name: 'address',
            label: 'Street address',
            value: w?.address,
            maxLength: 300,
          },
          {
            group: 'Workplace details',
            name: 'status',
            label: 'Workplace status',
            options: [
              ['active', 'Active'],
              ['inactive', 'Inactive'],
            ],
            value: w?.status,
          },
          {
            group: 'Attendance boundary',
            name: 'radiusMeters',
            label: 'Allowed radius (metres)',
            type: 'number',
            min: 1,
            max: 1000,
            value: w?.radiusMeters || GEOFENCE.defaultRadius,
          },
          {
            group: 'Attendance boundary',
            name: 'maxAccuracyMetres',
            label: 'Maximum GPS uncertainty (metres)',
            type: 'number',
            optional: true,
            min: 1,
            max: 500,
            value: w?.maxAccuracyMetres ?? 50,
          },
        ]}
        validate={(v) => {
          const radius = Number(v.radiusMeters)
          if (!Number.isInteger(radius) || radius < 1 || radius > 1000) {
            return 'Allowed radius must be a whole number from 1 to 1000 metres.'
          }
          if (v.maxAccuracyMetres) {
            const acc = Number(v.maxAccuracyMetres)
            if (!Number.isInteger(acc) || acc < 1 || acc > 500) {
              return 'Maximum GPS uncertainty must be a whole number from 1 to 500 metres.'
            }
          }
          const maxAccuracy = Number(v.maxAccuracyMetres || w?.maxAccuracyMetres || 50)
          if (candidate && (!confirmed || confirmed.radiusMeters !== radius || confirmed.maxAccuracyMetres !== maxAccuracy)) {
            return 'Confirm the staged workplace location and boundary or keep the saved pin before saving.'
          }
          if (!confirmed && w &&
            (!isValidLatitude(w.latitude) || !isValidLongitude(w.longitude) ||
              (w.latitude === 0 && w.longitude === 0))) {
            return 'This saved location is a placeholder. Reconfirm the workplace location before saving.'
          }
          const boundary = confirmed ?? w
          if (!boundary || boundary.radiusMeters !== radius ||
            (boundary.maxAccuracyMetres ?? 50) !== maxAccuracy) {
            return 'Review and confirm the workplace location and boundary before saving.'
          }
          return confirmed ? pinIssue(confirmed) : undefined
        }}
        submit={async (api, v) => {
          const input: WorkplaceInput = {
            name: v.name,
            address: v.address,
            latitude: (confirmed ?? w)!.latitude,
            longitude: (confirmed ?? w)!.longitude,
            confirmation: confirmed?.locationSource === 'DEVICE_GEOLOCATION'
              ? { locationSource: confirmed.locationSource, locationAccuracyMetres: confirmed.locationAccuracyMetres,
                  locationCapturedAt: confirmed.locationCapturedAt }
              : confirmed ? { locationSource: 'MANUAL_MAP' } : undefined,
            radiusMeters: Number(v.radiusMeters),
            ...(v.maxAccuracyMetres ? { maxAccuracyMetres: Number(v.maxAccuracyMetres) } : {}),
            geofenceEnabled: true,
            status: v.status as WorkplaceInput['status'],
          }
          try {
            return await (w ? api.updateWorkplace(slug, w.id, input) : api.createWorkplace(slug, input))
          } catch (error) {
            // A failed reconfirmation must not leave the staged pin presented as if
            // it replaced the location stored by the server.
            if (w && (confirmed || candidate)) {
              setConfirmed(null)
              setCandidate(null)
              setLocationMessage('')
            }
            if (error instanceof ApiHttpError && (error.code === 'INVALID_INPUT' || error.code === 'CONFLICT')) {
              window.dispatchEvent(new Event('nthawi:check-update'))
            }
            throw error
          }
        }}
      />
    </div>
  )
}
export function ScheduleForm({ schedule: s, done }: { schedule?: Schedule; done: () => void }) {
  const { slug } = useShell()
  const dayOverrides = s?.workingDays?.filter((day) =>
    day.startTime !== s.startTime || day.endTime !== s.endTime || day.breakMinutes !== s.breakMinutes,
  ) ?? []
  const fields: FieldSpec[] = [
    { name: 'name', label: 'Schedule name', value: s?.name, maxLength: 120 },
    ...WEEK_ORDER.map((day) => ({
      group: 'Working days',
      name: `day${day}`,
      type: 'checkbox',
      label: WEEKDAY_NAMES[day],
      value: (s ? s.days.includes(day) : day >= 1 && day <= 5) ? 'on' : '',
    })),
    {
      group: 'Shift hours',
      name: 'startTime',
      type: 'time',
      label: 'Start time',
      value: s?.startTime || '08:00',
    },
    {
      group: 'Shift hours',
      name: 'endTime',
      type: 'time',
      label: 'End time',
      value: s?.endTime || '17:00',
      hint: 'An end at or before the start means the next day.',
    },
    {
      group: 'Time rules',
      name: 'graceMinutes',
      type: 'number',
      label: 'Grace period (minutes)',
      min: 0,
      max: 240,
      value: s?.graceMinutes ?? 10,
    },
    {
      group: 'Time rules',
      name: 'breakMinutes',
      type: 'number',
      label: 'Unpaid break (minutes)',
      min: 0,
      max: 240,
      value: s?.breakMinutes ?? 0,
    },
    ...(DATA_SOURCE === 'sample'
      ? [
          {
            group: 'Time rules',
            name: 'flexible',
            label: 'Flexible start — record presence without judging lateness',
            type: 'checkbox',
            value: s?.flexible ? 'on' : '',
          } satisfies FieldSpec,
        ]
      : []),
  ]
  return (<>
    {dayOverrides.length > 0 && (
      <p className="caption">Changing default hours keeps existing day-specific hours for selected working days.</p>
    )}
    <Form
      fields={fields}
      done={done}
      refresh={['schedules', 'my-work', 'my-attendance', 'organisation', 'onboarding', 'dashboard-analytics', 'dashboard-summary']}
      validate={(v) =>
        !WEEK_ORDER.some((d) => v[`day${d}`])
          ? 'Choose at least one working day.'
          : !Number.isInteger(Number(v.graceMinutes)) ||
              Number(v.graceMinutes) < 0 ||
              Number(v.graceMinutes) > 240
            ? 'Grace period must be between 0 and 240 minutes.'
            : !Number.isInteger(Number(v.breakMinutes)) ||
                Number(v.breakMinutes) < 0 ||
                Number(v.breakMinutes) > 240
              ? 'Break duration must be between 0 and 240 minutes.'
              : Number(v.breakMinutes) >= shiftLengthMinutes(v.startTime, v.endTime)
                ? 'The break must be shorter than the shift.'
                : undefined
      }
      submit={(api, v) => {
        const input: ScheduleInput = {
          name: v.name,
          days: WEEK_ORDER.filter((d) => v[`day${d}`]),
          startTime: v.startTime,
          endTime: v.endTime,
          graceMinutes: Number(v.graceMinutes),
          breakMinutes: Number(v.breakMinutes),
          dayOverrides: dayOverrides.filter(({ dayOfWeek }) => v[`day${dayOfWeek}`])
            .map(({ dayOfWeek, startTime, endTime, breakMinutes }) => ({ dayOfWeek, startTime, endTime, breakMinutes })),
          flexible: DATA_SOURCE === 'sample' ? v.flexible === 'on' : false,
        }
        return s ? api.updateSchedule(slug, s.id, input) : api.createSchedule(slug, input)
      }}
    />
  </>)
}
