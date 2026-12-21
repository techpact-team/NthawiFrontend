import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import { rememberIssuedPin } from '@/lib/api/ephemeral-pins'
import type {
  Employee,
  EmployeeInput,
  EmployeeInvitationStatus,
  EmployeeStatus,
  ID,
  Schedule,
  ScheduleInput,
  Weekday,
  Workplace,
  WorkplaceInput,
} from '@/lib/domain/types'

type EmployeeResponse = components['schemas']['EmployeeResponse']
type WorkplaceResponse = components['schemas']['WorkplaceResponse']
type ScheduleResponse = components['schemas']['ScheduleResponse']

export function mapEmployee(employee: EmployeeResponse): Employee {
  return {
    id: employee.id,
    organisationId: employee.organisationId,
    membershipId: employee.membershipId,
    fullName: employee.fullName,
    email: employee.email,
    phone: employee.phone ?? undefined,
    employeeCode: employee.employeeCode,
    position: employee.position,
    workplaceId: employee.workplaceId,
    scheduleId: employee.scheduleId,
    role: employee.role,
    supervisedWorkplaceIds: employee.supervisedWorkplaceIds,
    status: employee.status as EmployeeStatus,
    createdAt: employee.createdAt,
    replacementRequestedAt: employee.replacementRequestedAt,
    attendanceRegistrationState: employee.attendanceRegistrationState,
    attendanceReady: employee.attendanceReady,
    approvedAttendanceDeviceId: employee.approvedAttendanceDeviceId,
  }
}

export function mapWorkplace(workplace: WorkplaceResponse): Workplace {
  if (workplace.credentials?.pin) {
    rememberIssuedPin(workplace.id, workplace.credentials)
  }
  return {
    id: workplace.id,
    organisationId: workplace.organisationId,
    name: workplace.name,
    address: workplace.address,
    latitude: workplace.latitude,
    longitude: workplace.longitude,
    radiusMeters: workplace.radiusMeters,
    locationSource: workplace.locationSource,
    locationAccuracyMetres: workplace.locationAccuracyMetres,
    locationCapturedAt: workplace.locationCapturedAt,
    locationConfirmedAt: workplace.locationConfirmedAt,
    locationConfirmedBy: workplace.locationConfirmedBy,
    maxAccuracyMetres: workplace.maxAccuracyMetres,
    geofenceEnabled: workplace.geofenceEnabled,
    status: workplace.status,
    createdAt: workplace.createdAt,
    credentials: workplace.credentials
      ? {
          qrToken: workplace.credentials.qrToken,
          pin: workplace.credentials.pin,
          updatedAt: workplace.credentials.updatedAt,
        }
      : null,
  }
}

export function mapSchedule(schedule: ScheduleResponse): Schedule {
  return {
    id: schedule.id,
    organisationId: schedule.organisationId,
    name: schedule.name,
    days: schedule.days as Weekday[],
    workingDays: schedule.workingDays,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    graceMinutes: schedule.graceMinutes,
    breakMinutes: schedule.breakMinutes,
    flexible: schedule.flexible,
  }
}

function buildEmployeeBody(input: EmployeeInput): components['schemas']['EmployeeInput'] {
  const phone = input.phone?.trim()
  const employeeCode = input.employeeCode?.trim()
  return {
    fullName: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    ...(phone ? { phone } : {}),
    ...(employeeCode ? { employeeCode } : {}),
    ...(input.clientRequestId ? { clientRequestId: input.clientRequestId } : {}),
    position: input.position.trim(),
    role: input.role,
    workplaceId: input.workplaceId || null,
    scheduleId: input.scheduleId || null,
  }
}

function buildWorkplaceBody(input: WorkplaceInput): components['schemas']['WorkplaceInput'] {
  return {
    name: input.name.trim(),
    address: input.address.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    radiusMeters: Math.round(input.radiusMeters),
    ...input.confirmation,
    ...(input.maxAccuracyMetres !== undefined
      ? { maxAccuracyMetres: Math.round(input.maxAccuracyMetres) }
      : {}),
    geofenceEnabled: true,
    ...(input.timezone ? { timezone: input.timezone } : {}),
    ...(input.status ? { status: input.status } : {}),
  }
}

function buildCreateWorkplaceBody(
  input: WorkplaceInput,
): components['schemas']['CreateWorkplaceInput'] {
  if (!input.confirmation) {
    throw new Error('Confirm the workplace location before saving.')
  }
  const body = buildWorkplaceBody(input)
  return { ...body, locationSource: input.confirmation.locationSource }
}

function buildScheduleBody(input: ScheduleInput): components['schemas']['ScheduleInput'] {
  return {
    name: input.name.trim(),
    days: Array.from(new Set(input.days)),
    startTime: input.startTime,
    endTime: input.endTime,
    graceMinutes: Math.round(input.graceMinutes),
    breakMinutes: Math.round(input.breakMinutes),
    ...(input.dayOverrides?.length ? { dayOverrides: input.dayOverrides } : {}),
    flexible: false,
  }
}

export const workforceService = {
  async listEmployees(org: string): Promise<Employee[]> {
    const rows = await getApiClient().request('/organisations/{org}/employees', 'get', {
      pathParams: { org },
    })
    return rows.map(mapEmployee)
  },

  async getEmployee(org: string, id: ID): Promise<Employee> {
    const row = await getApiClient().request('/organisations/{org}/employees/{id}', 'get', {
      pathParams: { org, id },
    })
    return mapEmployee(row)
  },

  async createEmployee(org: string, input: EmployeeInput): Promise<Employee> {
    const row = await getApiClient().request('/organisations/{org}/employees', 'post', {
      pathParams: { org },
      body: buildEmployeeBody(input),
    })
    return mapEmployee(row)
  },

  async updateEmployee(org: string, id: ID, input: EmployeeInput): Promise<Employee> {
    const row = await getApiClient().request('/organisations/{org}/employees/{id}', 'put', {
      pathParams: { org, id },
      body: buildEmployeeBody(input),
    })
    return mapEmployee(row)
  },

  async setEmployeeActive(org: string, id: ID, active: boolean): Promise<Employee> {
    const row = await getApiClient().request(
      '/organisations/{org}/employees/{id}/status',
      'patch',
      {
        pathParams: { org, id },
        body: { active },
      },
    )
    return mapEmployee(row)
  },

  async removeEmployee(org: string, id: ID): Promise<void> {
    await getApiClient().request('/organisations/{org}/employees/{id}', 'delete', {
      pathParams: { org, id },
    })
  },

  async getEmployeeInvitationStatus(org: string, id: ID): Promise<EmployeeInvitationStatus> {
    return getApiClient().request('/organisations/{org}/employees/{id}/invitation', 'get', {
      pathParams: { org, id },
    })
  },

  async resendInvitation(org: string, id: ID): Promise<void> {
    await getApiClient().request('/organisations/{org}/employees/{id}/invitation', 'post', {
      pathParams: { org, id },
    })
  },

  async createEmployeeActivationLink(org: string, id: ID): Promise<{ activationLink: string }> {
    return getApiClient().request('/organisations/{org}/employees/{id}/activation-link', 'post', {
      pathParams: { org, id },
    })
  },

  async listWorkplaces(org: string): Promise<Workplace[]> {
    const rows = await getApiClient().request('/organisations/{org}/workplaces', 'get', {
      pathParams: { org },
    })
    return rows.map(mapWorkplace)
  },

  async getWorkplace(org: string, id: ID): Promise<Workplace> {
    const row = await getApiClient().request('/organisations/{org}/workplaces/{id}', 'get', {
      pathParams: { org, id },
    })
    return mapWorkplace(row)
  },

  async createWorkplace(org: string, input: WorkplaceInput): Promise<Workplace> {
    const row = await getApiClient().request('/organisations/{org}/workplaces', 'post', {
      pathParams: { org },
      body: buildCreateWorkplaceBody(input),
    })
    return mapWorkplace(row)
  },

  async updateWorkplace(org: string, id: ID, input: WorkplaceInput): Promise<Workplace> {
    const row = await getApiClient().request('/organisations/{org}/workplaces/{id}', 'put', {
      pathParams: { org, id },
      body: buildWorkplaceBody(input),
    })
    return mapWorkplace(row)
  },

  async deleteWorkplace(org: string, id: ID): Promise<void> {
    await getApiClient().request('/organisations/{org}/workplaces/{id}', 'delete', { pathParams: { org, id } })
  },

  async revealWorkplacePin(org: string, id: ID, password: string) {
    return getApiClient().request('/organisations/{org}/workplaces/{id}/reveal-pin', 'post', {
      pathParams: { org, id }, body: { password },
    })
  },

  async regenerateWorkplaceCredential(
    org: string,
    id: ID,
    kind: 'qr' | 'pin' | 'both',
  ): Promise<Workplace> {
    const row = await getApiClient().request(
      '/organisations/{org}/workplaces/{id}/credentials/{kind}',
      'post',
      {
        pathParams: { org, id, kind },
      },
    )
    return mapWorkplace(row)
  },

  async listSchedules(org: string): Promise<Schedule[]> {
    const rows = await getApiClient().request('/organisations/{org}/schedules', 'get', {
      pathParams: { org },
    })
    return rows.map(mapSchedule)
  },

  async createSchedule(org: string, input: ScheduleInput): Promise<Schedule> {
    const row = await getApiClient().request('/organisations/{org}/schedules', 'post', {
      pathParams: { org },
      body: buildScheduleBody(input),
    })
    return mapSchedule(row)
  },

  async updateSchedule(org: string, id: ID, input: ScheduleInput): Promise<Schedule> {
    const row = await getApiClient().request('/organisations/{org}/schedules/{id}', 'put', {
      pathParams: { org, id },
      body: buildScheduleBody(input),
    })
    return mapSchedule(row)
  },

  async deleteSchedule(org: string, id: ID): Promise<void> {
    await getApiClient().request('/organisations/{org}/schedules/{id}', 'delete', {
      pathParams: { org, id },
    })
  },
}
