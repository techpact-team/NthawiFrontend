'use client'

import { useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useForm, type UseFormReturn } from 'react-hook-form'
import { z } from 'zod'
import {
  tableFeatures,
  useTable,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
} from '@tanstack/react-table'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Check, CircleAlert, CircleDashed, FileSearch } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ApiError, ApiHttpError, describeError, isTransientNetworkError } from '@/lib/api/errors'
import { formatDate } from '@/lib/time'
import { Loading, Recovery } from './recovery'
import { useApiAction } from '@/lib/api/hooks'
import type { NthawiApi } from '@/lib/api/contract'
import { downloadCsv } from '@/lib/csv'

export const human = (value: string) =>
  value.replace(/_/g, ' ').replace(/^./, (s) => s.toUpperCase())
export function Status({ value }: { value?: string | null }) {
  if (!value) return <>—</>
  const normalized = value.toLowerCase()
  const good = [
    'verified',
    'approved',
    'active',
    'registered',
    'on_time',
    'confirmed',
    'operational',
    'checked_out',
    'account_activated',
    'accepted',
  ].includes(normalized)
  const warn = [
    'late',
    'pending_review',
    'pending',
    'pending_enrolment',
    'required',
    'trialing',
    'missed_checkout',
    'missing_checkout',
    'awaiting_confirmation',
    'not_checked_in',
    'invitation_pending',
    'temporary_failure',
  ].includes(normalized)
  const bad = [
    'absent',
    'rejected',
    'suspended',
    'revoked',
    'deactivated',
    'removed',
    'outage',
    'expired',
    'cancelled',
    'permanent_failure',
    'exhausted',
  ].includes(normalized)
  const Icon = good ? Check : warn || bad ? CircleAlert : CircleDashed
  return (
    <span className={`status ${good ? 'good' : bad ? 'bad' : warn ? 'warn' : ''}`}>
      <Icon size={13} />
      {human(normalized)}
    </span>
  )
}
export function Heading({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children?: ReactNode
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children}
    </header>
  )
}
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  )
}
export function Metrics({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="metrics">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <FileSearch aria-hidden="true" size={21} />
      {children}
    </div>
  )
}
type Query = { data: unknown; error?: unknown; mutate: () => Promise<unknown> }
export function Wait({ queries, message = 'Retrieving records…', inline = false }: { queries: Query[]; message?: string; inline?: boolean }) {
  const failed = queries.find((q) => q.error)
  if (failed) {
    if (inline) {
      const { title, description } = describeError(failed.error)
      return <div className="notice" role="status"><strong>{title}</strong><p>{description}</p>
        <button className="btn outline" onClick={() => void failed.mutate()}>Try again</button></div>
    }
    return <Recovery error={failed.error} retry={() => void failed.mutate()} />
  }
  return <Loading message={message} />
}
export const waiting = (...queries: Query[]) => queries.some((q) => q.data === undefined || (q.error && !isTransientNetworkError(q.error)))
export function Filter({
  label,
  value,
  set,
  options,
  all,
}: {
  label: string
  value: string
  set: (v: string) => void
  options: [string, string][]
  all?: string
}) {
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {all && <option value="">{all}</option>}
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
type ModalProps = {
  label: string
  title?: string
  children: (close: () => void) => ReactNode
  triggerClassName?: string
  triggerContent?: ReactNode
  triggerLabel?: string
  triggerTitle?: string
}

function ModalFrame({
  label,
  title = label,
  children,
  open,
  setOpen,
  triggerClassName = 'btn outline',
  triggerContent,
  triggerLabel,
  triggerTitle,
}: ModalProps & {
  open: boolean
  setOpen: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={triggerClassName}
        aria-label={triggerLabel}
        title={triggerTitle}
      >
        {triggerContent ?? label}
      </DialogTrigger>
      <DialogContent ref={fitVisibleViewport} className="work-modal sm:max-w-lg">
        {/* The heading and close button stay put; only the body scrolls. */}
        <div className="work-modal-head">
          <DialogTitle>{title}</DialogTitle>
        </div>
        <div className="work-modal-body">{open && children(() => setOpen(false))}</div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Keeps a dialog inside the part of the screen that is actually visible. With
 * an on-screen keyboard open, mobile browsers shrink the visual viewport but
 * not the layout viewport, so a dialog centred on the layout viewport can sit
 * behind the keyboard. The CSS uses these values to centre and cap the dialog.
 */
function fitVisibleViewport(frame: HTMLDivElement | null) {
  const viewport = frame ? window.visualViewport : null
  if (!frame || !viewport) return
  const update = (event?: Event) => {
    frame.style.setProperty('--visible-height', `${viewport.height}px`)
    frame.style.setProperty('--visible-top', `${viewport.offsetTop}px`)
    const field = document.activeElement
    if (event?.type === 'resize' && field instanceof HTMLElement && frame.contains(field)) {
      field.scrollIntoView({ block: 'nearest' })
    }
  }
  update()
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  return () => {
    viewport.removeEventListener('resize', update)
    viewport.removeEventListener('scroll', update)
  }
}

export function Modal(props: ModalProps) {
  const [open, setOpen] = useState(false)
  return <ModalFrame {...props} open={open} setOpen={setOpen} />
}

/** The page button and the command palette open the same form, even on a direct link. */
export function TaskModal({ action, ...props }: ModalProps & { action: string }) {
  const params = useSearchParams()
  const path = usePathname()
  const router = useRouter()
  function setOpen(open: boolean) {
    const next = new URLSearchParams(params.toString())
    if (open) next.set('action', action)
    else next.delete('action')
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false })
  }
  return <ModalFrame {...props} open={params.get('action') === action} setOpen={setOpen} />
}
/** Generic or server-side failures carry the request ID so support can trace them. */
function withReference(error: unknown, message: string) {
  if (!(error instanceof ApiHttpError) || !error.requestId) return message
  const generic = error.code === 'CONFLICT' || error.code === 'SERVER_ERROR' || error.code === 'INVALID_RESPONSE' || (error.status ?? 0) >= 500
  return generic ? `${message} Reference: ${error.requestId.slice(0, 64)}` : message
}
export type FieldSpec = {
  name: string
  label: string
  type?: string
  value?: string | number
  options?: [string, string][]
  optional?: boolean
  min?: number | string
  max?: number | string
  maxLength?: number
  step?: number | string
  pattern?: string
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']
  autoComplete?: string
  readOnly?: boolean
  hint?: string
  group?: string
}
export type Values = Record<string, string>
export type FormControls = UseFormReturn<Record<string, string | boolean>>
type Submit = (api: NthawiApi, values: Values) => Promise<unknown>
/** Optional extras for a server error: the field to focus, and a follow-up action shown in the alert. */
export type ErrorDetail = { field?: string; action?: ReactNode } | undefined
export function Form({
  fields,
  submit,
  done,
  refresh = [],
  button = 'Save changes',
  success,
  validate,
  groupIntro,
  errorDetail,
}: {
  fields: FieldSpec[]
  submit: Submit
  done?: () => void
  refresh?: string[]
  button?: string
  success?: string
  validate?: (values: Values) => string | undefined
  groupIntro?: (group: string, form: FormControls) => ReactNode
  errorDetail?: (error: unknown) => ErrorDetail
}) {
  const { run, pending } = useApiAction()
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const [errorAction, setErrorAction] = useState<ReactNode>(null)
  const form = useForm<Record<string, string | boolean>>()
  const { register, handleSubmit } = form
  const groups = new Map<string, FieldSpec[]>()
  for (const field of fields) {
    const group = field.group || ''
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(field)
  }
  function fieldControl(f: FieldSpec) {
    const inputProps = register(f.name)
    return (
      <label className={f.type === 'checkbox' ? 'check' : 'field'} key={f.name}>
        {f.type === 'checkbox' ? (
          <>
            <input type="checkbox" {...inputProps} defaultChecked={f.value === 'on'} />
            {f.label}
          </>
        ) : (
          <>
            {f.label}
            {f.optional && ' (optional)'}
            {f.options ? (
              <select {...inputProps} required={!f.optional} defaultValue={f.value}>
                {f.options.map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea
                {...inputProps}
                required={!f.optional}
                defaultValue={f.value}
                maxLength={f.maxLength}
                readOnly={f.readOnly}
              />
            ) : (
              <input
                {...inputProps}
                type={f.type || 'text'}
                defaultValue={f.value}
                required={!f.optional}
                min={f.min}
                max={f.max}
                maxLength={f.maxLength}
                step={f.step}
                pattern={f.pattern}
                inputMode={f.inputMode}
                autoComplete={f.autoComplete}
                readOnly={f.readOnly}
                minLength={f.type === 'password' ? Number(f.min || 1) : undefined}
              />
            )}
          </>
        )}
        {f.hint && <small>{f.hint}</small>}
      </label>
    )
  }
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        if (pending || inFlight.current) return
        void handleSubmit(async (raw) => {
          const values: Values = Object.fromEntries(
            Object.entries(raw).map(([key, value]) => [
              key,
              typeof value === 'boolean' ? (value ? 'on' : '') : String(value ?? ''),
            ]),
          )
          for (const f of fields)
            if (f.type !== 'password') values[f.name] = values[f.name]?.trim() || ''
          const issue = fields.find((f) => f.type !== 'checkbox' && !f.optional && !values[f.name])
          const email = fields.find(
            (f) =>
              f.type === 'email' && values[f.name] && !z.email().safeParse(values[f.name]).success,
          )
          const message = issue
            ? `Enter ${issue.label.toLowerCase()}.`
            : email
              ? `Check ${email.label.toLowerCase()}.`
              : validate?.(values)
          setError(message || '')
          setErrorAction(null)
          if (message) return
          inFlight.current = true
          try {
            const result = await run((api) => submit(api, values), {
              invalidate: refresh,
              success,
              onError: (err) => {
                setError(
                  err instanceof ApiError && err.fields
                    ? Object.values(err.fields).join(' ')
                    : withReference(err, describeError(err).description),
                )
                const detail = errorDetail?.(err)
                setErrorAction(detail?.action ?? null)
                if (detail?.field && fields.some((f) => f.name === detail.field)) form.setFocus(detail.field)
              },
            })
            if (result.ok) done?.()
          } finally {
            inFlight.current = false
          }
        })(event)
      }}
    >
      {Array.from(groups, ([name, group]) =>
        name ? (
          <fieldset className="form-group" key={name}>
            <legend>{name}</legend>
            {groupIntro?.(name, form)}
            <div className="group-fields">{group.map(fieldControl)}</div>
          </fieldset>
        ) : (
          group.map(fieldControl)
        ),
      )}
      {error && (
        <p className="error" role="alert">
          {error}
          {errorAction && <> {errorAction}</>}
        </p>
      )}
      <button disabled={pending} aria-busy={pending} className="btn primary">
        {pending ? 'Please wait…' : button}
      </button>
    </form>
  )
}
export function Action({
  label,
  submit,
  refresh,
  confirm,
  icon,
  compact = false,
  success,
}: {
  label: string
  submit: (api: NthawiApi) => Promise<unknown>
  refresh: string[]
  confirm?: string
  icon?: ReactNode
  compact?: boolean
  success?: string
}) {
  const { run, pending } = useApiAction()
  const inFlight = useRef(false)
  const act = async () => {
    // Guard the whole click-to-settle window, not just React's pending state.
    if (inFlight.current) return { ok: false as const, error: undefined }
    inFlight.current = true
    try {
      return await run(submit, { invalidate: refresh, success })
    } finally {
      inFlight.current = false
    }
  }
  const className = compact ? 'btn outline icon-action' : 'btn outline'
  const content = (
    <>
      {icon && <span className="action-icon" aria-hidden="true">{icon}</span>}
      <span className={compact ? 'action-label' : undefined}>{label}</span>
    </>
  )
  const accessible = compact ? { 'aria-label': label, title: label } : {}
  if (confirm)
    return (
      <Modal
        label={label}
        triggerClassName={className}
        triggerContent={content}
        triggerLabel={compact ? label : undefined}
        triggerTitle={compact ? label : undefined}
      >
        {(close) => (
          <>
            <p>{confirm}</p>
            <button
              className="btn primary"
              disabled={pending}
              aria-busy={pending}
              onClick={async () => {
                if ((await act()).ok) close()
              }}
            >
              {pending ? 'Working…' : label}
            </button>
          </>
        )}
      </Modal>
    )
  return (
    <button
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={act}
      {...accessible}
    >
      {pending && compact ? <span className="action-spinner" aria-hidden="true" /> : content}
    </button>
  )
}

export type Cell = string | number | { text: string; view: ReactNode }
export const cellText = (cell: Cell) => (typeof cell === 'object' ? cell.text : String(cell))
export const badge = (s: string | null): Cell => ({
  text: s ? human(s) : '—',
  view: <Status value={s} />,
})
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
})
export function Grid({
  headers,
  rows,
  exportName,
  empty = 'No matching records.',
  pageSize = 12,
  className,
}: {
  headers: string[]
  rows: Cell[][]
  exportName?: string
  empty?: string
  pageSize?: number
  className?: string
}) {
  const [page, setPage] = useState(0)
  const [order, setOrder] = useState({ index: -1, dir: 1 })
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const current = Math.min(page, last)
  const columns = useMemo(
    () =>
      headers.map((header, i) => ({
        id: String(i),
        header,
        accessorFn: (r: Cell[]) => cellText(r[i]),
        sortFn: 'alphanumeric' as const,
      })),
    [headers],
  )
  const table = useTable({
    features,
    columns,
    data: rows,
    state: { sorting: order.index < 0 ? [] : [{ id: String(order.index), desc: order.dir < 0 }] },
  })
  const sorted = table.getRowModel().rows.map((r) => r.original)
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <>
      {className?.includes('mobile-records') && <div className="mobile-record-sort">
        <label className="field">Sort records
          <select value={order.index < 0 ? '' : `${order.index}:${order.dir}`} onChange={event => {
            const [index, dir] = event.target.value.split(':').map(Number)
            setPage(0)
            setOrder(event.target.value ? { index, dir } : { index: -1, dir: 1 })
          }}>
            <option value="">Default order</option>
            {headers.flatMap((header, i) => [
              <option key={`${i}:1`} value={`${i}:1`}>{header} (ascending)</option>,
              <option key={`${i}:-1`} value={`${i}:-1`}>{header} (descending)</option>,
            ])}
          </select>
        </label>
      </div>}
      <div className="table-scroll" tabIndex={0} aria-label="Scrollable records">
        <table className={className} role="table">
          <thead role="rowgroup">
            <tr role="row">
              {headers.map((h, i) => (
                <th
                  key={h}
                  role="columnheader"
                  scope="col"
                  aria-label={h}
                  aria-sort={
                    order.index !== i ? 'none' : order.dir === 1 ? 'ascending' : 'descending'
                  }
                >
                  <button
                    onClick={() => {
                      setPage(0)
                      setOrder({ index: i, dir: order.index === i ? -order.dir : 1 })
                    }}
                  >
                    {h} {order.index === i && (order.dir === 1 ? '↑' : '↓')}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {sorted.slice(current * pageSize, (current + 1) * pageSize).map((r, i) => (
              <tr key={i} role="row">
                {r.map((c, j) => (
                  <td key={j} role="cell" data-column={headers[j]}>{typeof c === 'object' ? c.view :
                    typeof c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c)
                      ? <time dateTime={c}>{formatDate(c, 'numeric')}</time> : c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row grid-foot">
        <small>
          {current * pageSize + 1}–{Math.min((current + 1) * pageSize, rows.length)} of{' '}
          {rows.length}
        </small>
        {last > 0 && (
          <>
            <button disabled={current === 0} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            <button disabled={current === last} onClick={() => setPage(current + 1)}>
              Next
            </button>
          </>
        )}
        {exportName && (
          <button
            onClick={() =>
              downloadCsv(
                exportName,
                headers,
                sorted.map((r) => r.map(cellText)),
              )
            }
          >
            Export CSV ↓
          </button>
        )}
      </div>
    </>
  )
}
