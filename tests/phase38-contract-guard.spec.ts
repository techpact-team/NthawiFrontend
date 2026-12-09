import { expect, test } from '@playwright/test'
import { attendanceFailureMessage } from '../lib/attendance/feedback'
import { credentialError } from '../lib/attendance/security'
import contract from '../docs/contracts/v1/openapi.v1.json'

test('the verified Phase 38 device lifecycle routes are represented in the contract', () => {
  const paths = contract.paths
  expect(paths).toHaveProperty('/api/v1/organisations/{org}/attendance/security/employees/{id}/registration-code')
  expect(paths['/api/v1/organisations/{org}/attendance/security/employees/{id}/registration-code']).toHaveProperty('post')
  expect(paths['/api/v1/organisations/{org}/attendance/security/employees/{id}/registration-code']).toHaveProperty('delete')
  expect(paths).toHaveProperty('/api/v1/organisations/{org}/attendance/security/replacement-requests')
  expect(paths).toHaveProperty('/api/v1/organisations/{org}/attendance/security/managers/{id}')
  expect(paths).toHaveProperty('/api/v1/organisations/{org}/attendance/security/assertion/options')
})

test('the API issues Device IDs and lifecycle timestamps, and requires a complete signed attempt', () => {
  const credential = contract.components.schemas.PersonalCredentialStatus as {
    properties: Record<string, unknown>
  }
  expect(credential.properties).toHaveProperty('id')
  expect(credential.properties).toHaveProperty('attendanceDeviceId')
  expect(credential.properties).toHaveProperty('createdAt')
  expect(credential.properties).toHaveProperty('approvedAt')
  expect(credential.properties).toHaveProperty('lastVerifiedAt')
  expect(credential.properties).toHaveProperty('revokedAt')
  expect(credential.properties).not.toHaveProperty('deviceId')

  const context = contract.components.schemas.AttendanceContextResponse as {
    properties: Record<string, unknown>
  }
  expect(context.properties).toHaveProperty('date')
  expect(context.properties).toHaveProperty('scheduleDay')
  const schedule = contract.components.schemas.ScheduleResponse as {
    properties: Record<string, unknown>
  }
  expect(schedule.properties).toHaveProperty('workingDays')
  const invitation = contract.components.schemas.InvitationPreviewResponse as {
    properties: Record<string, unknown>
  }
  expect(invitation.properties).toHaveProperty('attendanceSetupPending')

  const assertion = contract.components.schemas.AssertionRequest as {
    required: string[]
    properties: Record<string, unknown>
  }
  expect(assertion.required).toEqual(expect.arrayContaining(['clientRequestId', 'action', 'credential', 'location']))
  expect(assertion.properties).toHaveProperty('credential')
  expect(assertion.properties).toHaveProperty('location')
})

test('security and attendance errors stay concise and actionable', () => {
  expect(attendanceFailureMessage('credential_pending')).toContain('awaiting employer approval')
  expect(attendanceFailureMessage('credential_revoked')).toContain('authorise a replacement')
  expect(attendanceFailureMessage('attendance_verification_failed')).toContain('could not be verified')
  expect(attendanceFailureMessage('low_accuracy', 'boundary_overlap')).toContain('workplace boundary')
  expect(credentialError('cancelled').message).toBe('Device verification was cancelled. Try again when you are ready.')
  expect(credentialError('unsupported').message).toContain('not supported')
  expect(credentialError().message).toContain('could not be verified')
  expect(credentialError().message).not.toMatch(/InvalidStateError|NotAllowedError|challenge|Assertion/)
})

test('Phase 41 endpoints and schemas are represented in the OpenAPI contract', () => {
  const paths = contract.paths
  expect(paths['/api/v1/organisations/{org}/dashboard/analytics']).toHaveProperty('get')
  expect(paths['/api/v1/organisations/{org}/employees/{id}']).toHaveProperty('delete')
  expect(paths['/api/v1/organisations/{org}/employees/{id}/invitation']).toHaveProperty('get')
  expect(paths['/api/v1/organisations/{org}/attendance/security/status']).toHaveProperty('get')
  expect(paths['/api/v1/platform/auth/invitations/preview']).toHaveProperty('post')
  expect(paths['/api/v1/platform/auth/invitations/enrol']).toHaveProperty('post')
  expect(paths['/api/v1/platform/auth/invitations/activate']).toHaveProperty('post')
  expect(paths['/api/v1/platform/auth/forgot-password']).toHaveProperty('post')
  expect(paths['/api/v1/platform/auth/reset-password']).toHaveProperty('post')
  expect(paths['/api/v1/platform/admins']).toHaveProperty('get')
  expect(paths['/api/v1/platform/admins/invitations']).toHaveProperty('post')
  expect(paths['/api/v1/platform/mail/status']).toHaveProperty('get')

  expect(attendanceFailureMessage('device_registration_required')).toContain('device registration')
  expect(attendanceFailureMessage('inactive_employee')).toContain('inactive')
  expect(attendanceFailureMessage('missing_schedule_assignment')).toContain('No work schedule')
  expect(attendanceFailureMessage('no_scheduled_shift')).toContain('no scheduled shift')
  expect(attendanceFailureMessage('clock_in_window_not_open')).toContain('not open yet')
  expect(attendanceFailureMessage('clock_in_window_closed')).toContain('has closed')
})
