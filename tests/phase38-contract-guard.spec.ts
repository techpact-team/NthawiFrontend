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
