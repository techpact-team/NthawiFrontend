'use client'

import { useRef } from 'react'
import type { CorrectionRequest, CorrectionType, Employee } from '@/lib/domain/types'
import { formatDate, formatDateTime, formatTime } from '@/lib/time'
import { invalidate, useCorrections, useEmployees, useOrganisation } from '@/lib/api/hooks'
import { Empty, Form, Heading, human, Modal, Panel, Status, Wait, waiting } from './work-ui'
import { useShell } from './shell'

function isRealCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function uniqueReasonLines(reason: string, supportingInfo?: string) {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const raw of reason.split('\n')) {
    const trimmed = raw.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    lines.push(trimmed)
  }
  const support = supportingInfo?.trim()
  if (support && !seen.has(support)) {
    lines.push(support)
  }
  return lines
}

export function CorrectionRequestForm({
  slug,
  today,
  requestingCredentialException,
  done,
}: {
  slug: string
  today: string
  requestingCredentialException: boolean
  done: () => void
}) {
  const requestIdRef = useRef<string>(crypto.randomUUID())
  const lastSignatureRef = useRef<string>('')

  return (
    <Form
      fields={[
        {
          group: 'Shift to correct',
          name: 'date',
          label: 'Shift date',
          type: 'date',
          max: today,
          value: today,
        },
        {
          name: 'type',
          group: 'Shift to correct',
          label: 'Correction type',
          value: requestingCredentialException ? 'credential_exception' : undefined,
          options: (requestingCredentialException
            ? ['credential_exception']
            : [
                'missed_check_in',
                'missed_check_out',
                'connection_failed',
                'location_unverified',
                'incorrect_record',
              ]
          ).map((v) => [v, human(v)]),
        },
        {
          name: 'proposedCheckIn',
          group: 'Proposed times',
          label: requestingCredentialException ? 'Attempted check-in time, if applicable' : 'Proposed check-in',
          type: 'time',
          optional: true,
        },
        {
          name: 'proposedCheckOut',
          group: 'Proposed times',
          label: requestingCredentialException ? 'Attempted check-out time, if applicable' : 'Proposed check-out',
          type: 'time',
          optional: true,
        },
        {
          group: 'Reason and evidence',
          name: 'reason',
          label: 'Reason',
          type: 'textarea',
          maxLength: 2000,
        },
        {
          name: 'supportingInfo',
          group: 'Reason and evidence',
          label: 'Supporting details',
          type: 'textarea',
          optional: true,
          maxLength: 2000,
        },
      ]}
      validate={(v) => {
        if (!isRealCalendarDate(v.date)) {
          return 'Enter a valid shift calendar date.'
        }
        if (!v.proposedCheckIn && !v.proposedCheckOut) {
          return requestingCredentialException
            ? 'Enter the actual check-in or check-out time you are asking the employer to review.'
            : 'Enter at least one proposed time.'
        }
        if (v.reason.length < 5 || v.reason.length > 2000) {
          return 'Reason must be between 5 and 2000 characters.'
        }
        if (v.supportingInfo && v.supportingInfo.length > 2000) {
          return 'Supporting details must be 2000 characters or fewer.'
        }
      }}
      submit={async (api, v) => {
        const signature = JSON.stringify([
          v.date,
          v.type,
          v.reason,
          v.supportingInfo || '',
          v.proposedCheckIn || '',
          v.proposedCheckOut || '',
        ])
        if (lastSignatureRef.current && lastSignatureRef.current !== signature) {
          requestIdRef.current = crypto.randomUUID()
        }
        lastSignatureRef.current = signature

        const created = await api.createCorrection(slug, {
          date: v.date,
          type: v.type as CorrectionType,
          reason: v.reason,
          proposedCheckIn: v.proposedCheckIn || undefined,
          proposedCheckOut: v.proposedCheckOut || undefined,
          supportingInfo: v.supportingInfo || undefined,
          clientRequestId: requestIdRef.current,
        })
        requestIdRef.current = crypto.randomUUID()
        lastSignatureRef.current = ''
        return created
      }}
      done={done}
      success="Correction request submitted for review."
      refresh={[
        'my-work',
        'my-attendance',
        'my-corrections',
        'corrections',
        'notifications',
        'dashboard-summary',
        'dashboard-analytics',
      ]}
      button="Submit for review"
    />
  )
}

export function CorrectionList({
  requests,
  employees = [],
  timezone,
  review = false,
}: {
  requests: CorrectionRequest[]
  employees?: Employee[]
  timezone: string
  review?: boolean
}) {
  const { slug, session } = useShell()
  if (!requests.length) return <Empty>No correction requests.</Empty>
  return (
    <div>
      {requests.map((r) => {
        const isSelf = Boolean(r.requestedBy && r.requestedBy === session.user.id)
        const requesterName = employees.find((e) => e.id === r.employeeId)?.fullName
        const detailsLines = uniqueReasonLines(r.reason, r.supportingInfo)
        return (
          <details className="request" key={r.id}>
            <summary>
              {requesterName && `${requesterName} · `}<time dateTime={r.date}>{formatDate(r.date, 'numeric')}</time> · {human(r.type)} <Status value={r.status} />
            </summary>
            {detailsLines.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
            <dl className="facts">
              <dt>Original in / out</dt>
              <dd>
                {formatTime(r.originalCheckInAt, timezone)} /{' '}
                {formatTime(r.originalCheckOutAt, timezone)}
              </dd>
              <dt>Proposed in / out</dt>
              <dd>
                {r.proposedCheckIn || 'Unchanged'} / {r.proposedCheckOut || 'Unchanged'}
              </dd>
            </dl>
            <ol className="history">
              {r.history.map((h, i) => (
                <li key={i}>
                  <strong>{human(h.action)}</strong> ·{' '}
                  {h.actorName === session.user.id ? session.user.fullName : h.actorName} ·{' '}
                  {formatDateTime(h.at, timezone)} {h.note && <p>{h.note}</p>}
                </li>
              ))}
            </ol>
            {review && r.status === 'pending' && (
              isSelf ? (
                <p className="caption">You cannot review your own correction request.</p>
              ) : (
                <Modal label="Review request">
                  {(done) => (
                    <Form
                      fields={[
                        {
                          name: 'decision',
                          label: 'Decision',
                          options: [
                            ['', 'Choose a decision'],
                            ['approved', 'Approve correction'],
                            ['rejected', 'Reject correction'],
                          ],
                        },
                        {
                          name: 'note',
                          label: 'Review note',
                          type: 'textarea',
                          optional: r.type !== 'credential_exception',
                          maxLength: 2000,
                        },
                      ]}
                      validate={(v) => {
                        if (v.decision !== 'approved' && v.decision !== 'rejected') {
                          return 'Choose approve or reject.'
                        }
                        if (v.note && v.note.length > 2000) {
                          return 'Review note must be 2000 characters or fewer.'
                        }
                        if (r.type === 'credential_exception' && v.note.trim().length < 5) {
                          return 'Add a review note of at least five characters for this attendance exception.'
                        }
                      }}
                      submit={async (api, v) => {
                        try {
                          return await api.reviewCorrection(slug, r.id, {
                            decision: v.decision as 'approved' | 'rejected',
                            note: v.note || undefined,
                          })
                        } catch (error) {
                          await invalidate('corrections')
                          throw error
                        }
                      }}
                      done={done}
                      success="Correction decision recorded."
                      button="Record decision"
                      refresh={[
                        'corrections',
                        'attendance',
                        'attendance-live',
                        'attendance-records',
                        'timesheets',
                        'my-corrections',
                        'my-attendance',
                        'my-work',
                        'dashboard-summary',
                        'dashboard-analytics',
                        'reports',
                      ]}
                    />
                  )}
                </Modal>
              )
            )}
          </details>
        )
      })}
    </div>
  )
}
export function Corrections() {
  const { slug } = useShell(),
    q = useCorrections(slug),
    employees = useEmployees(slug),
    org = useOrganisation(slug)
  if (waiting(q, employees, org)) return <Wait queries={[q, employees, org]} />
  return (
    <>
      <Heading
        title="Correction requests"
        note="Compare the original record with the requested times before recording a decision."
      />
      <Panel title="Requests and decisions">
        <CorrectionList
          requests={q.data!}
          employees={employees.data!}
          timezone={org.data!.timezone}
          review
        />
      </Panel>
    </>
  )
}
