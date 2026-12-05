'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Check, Info, X } from 'lucide-react'
import { personalSecurity, type SecurityPolicy } from '@/lib/attendance/security'
import { DATA_SOURCE } from '@/lib/api/client'
import { ApiError, isConflictError } from '@/lib/api/errors'
import { useApiQuery, useEmployees } from '@/lib/api/hooks'
import { formatDateTime } from '@/lib/time'
import { Action, Empty, Form, Grid, human, Modal, Panel, Status, Wait, waiting, type Cell } from './work-ui'
import { useShell } from './shell'
import type { components } from '@/docs/contracts/v1/api-types'
import { classification, currentCredential, DeviceFacts, RegistrationCodeDialog, RevokeDevice, useCredentialDirectory } from './device-registration'

export const exceptionUrl = '/employee/history?action=credential-exception'
export { classification }

const policies: Record<SecurityPolicy, string> = {
  optional: 'Optional', required: 'Approved credential required', required_non_backup: 'Approved non-backup credential required',
}

function deviceId(key: components['schemas']['PersonalCredentialStatus']) {
  return <code className="device-id">{key.id}</code>
}

/**
 * Employer registration management. All rows come from the live credential
 * directory and employee list; no device details are fabricated.
 */
export function EmployerSecurity({ policy, timezone }: { policy?: SecurityPolicy; timezone: string }) {
  const { slug, member } = useShell()
  const keys = useCredentialDirectory(slug, DATA_SOURCE === 'api')
  const indicators = useApiQuery(DATA_SOURCE === 'api' ? ['security-indicators', slug] : null, () => personalSecurity.indicators(slug))
  const employees = useEmployees(slug)
  const [selected, setSelected] = useState('')
  const queries = [keys, indicators, employees]
  const employeeName = (id: string) => employees.data?.find((employee) => employee.id === id)?.fullName ?? id
  const replacementRequestedAt = (id: string) => employees.data?.find((employee) => employee.id === id)?.replacementRequestedAt
  const currentForEmployee = (id: string) => currentCredential(directory.filter((key) => key.employeeId === id))
  const directory = keys.data ?? []
  const allEmployees = employees.data ?? []
  const registeredIds = new Set(directory.map((key) => key.employeeId))
  const visibleDirectory = directory.filter((key) => !selected || key.employeeId === selected)
  const unregistered = allEmployees.filter(
    (employee) => !registeredIds.has(employee.id) && (!selected || employee.id === selected),
  )

  const details = (key: components['schemas']['PersonalCredentialStatus']) => (
    <Modal
      label="View registration details"
      triggerClassName="btn outline icon-action"
      triggerContent={<><span className="action-icon" aria-hidden="true"><Info size={16} /></span><span className="action-label">View registration details</span></>}
      triggerLabel="View registration details"
      triggerTitle="View registration details"
    >
      {() => (
        <>
          <dl className="detail-list">
            <dt>Employee</dt><dd>{employeeName(key.employeeId)}</dd>
          </dl>
          <DeviceFacts credential={key} timezone={timezone} />
          <p className="caption">The Device ID is issued by Nthawi. A credential proves that an
            authenticator responded; it does not identify who is holding the phone.</p>
        </>
      )}
    </Modal>
  )

  return <Panel title="Attendance security">
    {policy && <Form key={policy} fields={[{
      name: 'policy', label: 'Personal verification policy', value: policy, options: Object.entries(policies),
    }]} button="Save attendance policy" submit={(_, values) => personalSecurity.policy(slug, values.policy as SecurityPolicy)}
      success="Attendance policy saved" refresh={['organisation', 'my-work', 'audit-logs']} />}
    <p className="caption">
      {policy === 'required'
        ? 'Every attendance attempt must be verified by an approved credential.'
        : policy === 'required_non_backup'
          ? 'Every attempt must use an approved credential that cannot be restored from an authenticator backup.'
          : policy === 'optional' ? 'Credentials are optional for workplace QR and PIN attendance.' : 'Attendance policy unavailable.'}{' '}
      A credential proves that a registered authenticator responded, not who is holding the phone.
      Some passkeys synchronise between devices, so strict single-device verification may not be
      supported on every smartphone. Under the non-backup policy a synced passkey cannot be
      approved. Employees who lose a device can request a supervised replacement for you to review.
    </p>
    <h3>Registration management</h3>
    <p>
      Verify the employee’s identity in person, then issue a one-time registration code. Show the
      code or QR only to that employee; they must enter it on their intended attendance phone within
      five minutes. Approve the pending registration below. Approving a replacement revokes the
      previous credential.
    </p>
    {waiting(...queries) ? <Wait queries={queries} inline /> : <>
      <label className="field">
        Employee
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">All employees</option>
          {allEmployees.map((employee) => (
            <option key={employee.id} value={employee.id}>{employee.fullName}</option>
          ))}
        </select>
      </label>
      <Grid
        className="attendance-table review-table"
        headers={['Employee', 'Status', 'Device ID', 'Registered', 'Approval', 'Security', 'Review']}
        rows={[
          ...visibleDirectory.map((key): Cell[] => [
            employeeName(key.employeeId),
            { text: human(key.status), view: <Status value={key.status} /> },
            { text: key.id, view: deviceId(key) },
            { text: key.createdAt, view: <time dateTime={key.createdAt}>{formatDateTime(key.createdAt, timezone)}</time> },
            { text: key.approvedAt ?? '', view: key.approvedAt
              ? <time dateTime={key.approvedAt}>{formatDateTime(key.approvedAt, timezone)}</time>
              : key.status === 'pending' ? 'Awaiting approval' : '—' },
            classification(key),
            {
              text: key.status,
              view: <div key={key.id} className="row review-actions">
                {key.employeeId === member?.employeeId ? (
                  <span className="caption">Independent review required</span>
                ) : (
                  <>
                    {currentForEmployee(key.employeeId)?.id === key.id && (
                      (key.status === 'rejected' ||
                        (replacementRequestedAt(key.employeeId) && (key.status === 'approved' || key.status === 'revoked'))) &&
                      <RegistrationCodeDialog slug={slug} employeeId={key.employeeId}
                        name={employeeName(key.employeeId)} replacementRequestedAt={replacementRequestedAt(key.employeeId)}
                        timezone={timezone} />
                    )}
                    {key.status === 'approved' && currentForEmployee(key.employeeId)?.id === key.id && !replacementRequestedAt(key.employeeId) &&
                      <span className="caption">Employee request required before replacement.</span>}
                    {key.status === 'pending' && (
                      <>
                        <Action compact icon={<Check size={16} />} label="Approve registration"
                          success="Registration approved"
                          confirm={`Confirm that you verified ${employeeName(key.employeeId)}'s identity in person, then approve this registration?`}
                          submit={async () => {
                            try {
                              return await personalSecurity.review(slug, key.id, 'approve')
                            } catch (error) {
                              if (isConflictError(error) && policy === 'required_non_backup' && key.backupEligible) {
                                throw new ApiError('conflict', 'Approval was not recorded. This device supports backup; your policy requires a non-backup credential. Ask the employee to register a replacement.')
                              }
                              throw error
                            }
                          }}
                          refresh={['credential-directory', 'my-credentials', 'employees', 'audit-logs', 'security-indicators']} />
                        <Action compact icon={<X size={16} />} label="Reject registration"
                          success="Registration rejected"
                          confirm={`Reject this registration for ${employeeName(key.employeeId)}?`}
                          submit={() => personalSecurity.review(slug, key.id, 'reject')}
                          refresh={['credential-directory', 'my-credentials', 'employees', 'audit-logs', 'security-indicators']} />
                      </>
                    )}
                    {key.status === 'approved' && currentForEmployee(key.employeeId)?.id === key.id &&
                      <RevokeDevice slug={slug} credential={key} name={employeeName(key.employeeId)} />}
                  </>
                )}
                {details(key)}
              </div>,
            },
          ]),
          ...unregistered.map((employee): Cell[] => [
            employee.fullName,
            { text: 'Unregistered', view: <Status value="unregistered" /> },
            '—',
            '—',
            { text: replacementRequestedAt(employee.id) ?? '', view: replacementRequestedAt(employee.id)
              ? <>Replacement requested <time dateTime={replacementRequestedAt(employee.id)!}>{formatDateTime(replacementRequestedAt(employee.id)!, timezone)}</time></>
              : 'No approval' },
            '—',
            { text: 'unregistered', view: <div className="row review-actions">
              {employee.id === member?.employeeId ? <span className="caption">Independent review required</span> :
                <RegistrationCodeDialog slug={slug} employeeId={employee.id} name={employee.fullName}
                  replacementRequestedAt={employee.replacementRequestedAt} timezone={timezone} />}
              <span className="caption">No registration to review</span>
            </div> },
          ]),
        ]}
        empty="No employees or attendance registrations to review."
      />
      <h3>Review indicators · past seven days</h3>
      {indicators.data!.length ? <><p>These signals warrant review; they do not prove misconduct.</p>
        <Grid className="attendance-table" headers={['Employee', 'Indicator', 'Count']} rows={indicators.data!.map((row) => [employeeName(row.employeeId), human(row.indicator), row.count])} /></> : <Empty>No indicators reported.</Empty>}
    </>}
    <Link className="text-link" href={`/workspace/${encodeURIComponent(slug)}/attendance/corrections`}>Review attendance exceptions →</Link>
  </Panel>
}
