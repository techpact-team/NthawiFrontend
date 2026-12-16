'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sparkles, Send, Plus, Building2, Users, CalendarDays, ClipboardList, HelpCircle, ShieldCheck, ChevronDown, XIcon } from 'lucide-react'
import { Dialog, DialogTitle, DialogTrigger, DialogDescription, DialogClose } from '@/components/ui/dialog'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { useSWRConfig } from 'swr'
import { useAuthSession } from '@/lib/api/session'
import { getApiClient } from '@/lib/api/client'
import { ApiHttpError } from '@/lib/api/errors'
import type { components } from '@/docs/contracts/v1/api-types'

type Reply = components['schemas']['CopilotReply']
type MessageBody = components['schemas']['CopilotMessageInput'] | components['schemas']['CopilotDecisionInput']
type Message = { role: 'user' | 'assistant'; text: string }
type Decision = { token: string; preview: string[] }
type Availability = 'checking' | 'ready' | 'restricted' | 'unavailable'

// Use the same generated, authenticated transport as other Nthawi services.
async function request(path: 'status' | 'message' | 'confirm' | 'cancel', body?: MessageBody, signal?: AbortSignal) {
  const api = getApiClient()
  const options = { signal, timeoutMs: 33000 }
  try {
    if (path === 'status') return await api.request('/copilot/status', 'get', options)
    if (path === 'message' && body && 'message' in body) return await api.request('/copilot/message', 'post', { ...options, body })
    if (body && 'confirmationToken' in body) {
      if (path === 'confirm') return await api.request('/copilot/confirm', 'post', { ...options, body })
      if (path === 'cancel') return await api.request('/copilot/cancel', 'post', { ...options, body })
    }
    throw Error('Invalid assistant request.')
  } catch (failure) {
    if (failure instanceof ApiHttpError) {
      if (failure.status === 429) {
        // Only display the fixed, non-sensitive rate-limit messages emitted by
        // the API; older servers still receive a truthful generic fallback.
        const known = /^(Copilot is busy within the shared minute allowance\. Try again in about a minute\.|The shared daily Copilot pilot allowance has been reached\. Try again after it resets\.|Your personal daily Copilot pilot allowance has been reached\. Try again after it resets\.|This request is too long for the pilot\. Shorten your message or start a new conversation\.|Groq is temporarily limiting Copilot requests\. Try again later\.|Groq is temporarily limiting Copilot requests\. Try again in about [1-9]\d{0,4} seconds\.)$/
        throw Error(known.test(failure.message) ? failure.message : 'Copilot is temporarily rate limited. Try again in about a minute; daily limits may take longer to reset.')
      }
      if (failure.status === 401) throw Error('Please sign in again.')
      if (failure.status === 403) throw Error('This operation is not permitted.')
      if (failure.status === 409) throw Error('This action is no longer pending. Check the workspace before trying again.')
    }
    throw Error('Copilot could not complete the request. Check the workspace before retrying an action.')
  }
}
function replyOf(value: unknown): Reply {
  if (!value || typeof value !== 'object' || !('text' in value) || typeof value.text !== 'string') throw Error('Invalid assistant response.')
  const reply = value as Reply
  if (reply.confirmationToken !== undefined && (typeof reply.confirmationToken !== 'string' || !Array.isArray(reply.preview) || !reply.preview.every(v => typeof v === 'string'))) throw Error('Invalid action preview.')
  return reply
}

export function Copilot({ organisation, organisationName, owner }: { organisation?: string; organisationName?: string; owner: boolean }) {
  const [availability, setAvailability] = useState<Availability>('checking')
  const [availabilityError, setAvailabilityError] = useState('')
  const [open, setOpen] = useState(false)
  const [online, setOnline] = useState(true)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [decision, setDecision] = useState<Decision | null>(null)
  const [error, setError] = useState('')
  const [createdWorkspace, setCreatedWorkspace] = useState('')
  const requestRef = useRef<AbortController | null>(null)
  const availabilityRef = useRef<AbortController | null>(null)
  const busy = useRef(false)
  const logRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const router = useRouter()
  const { mutate } = useSWRConfig()
  const auth = useAuthSession()

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      availabilityRef.current?.abort()
      requestRef.current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    const log = logRef.current
    if (open && log) {
      // A long answer starts at its first line; shorter replies and action cards
      // stay visible at the bottom of the independently scrolling transcript.
      const latest = log.lastElementChild
      if (latest && latest.clientHeight > log.clientHeight && !pending) {
        log.scrollTop += latest.getBoundingClientRect().top - log.getBoundingClientRect().top - 16
      } else {
        log.scrollTop = log.scrollHeight
      }
    }
  }, [open, availability, messages, pending, decision, error, createdWorkspace])

  async function checkAvailability() {
    availabilityRef.current?.abort()
    const controller = new AbortController()
    availabilityRef.current = controller
    setAvailability('checking')
    setAvailabilityError('')
    try {
      if (!navigator.onLine) throw Error('Copilot requires an internet connection.')
      const value = await request('status', undefined, controller.signal)
      if (controller.signal.aborted) return
      if (!value || typeof value !== 'object' || !('enabled' in value) || typeof value.enabled !== 'boolean') {
        throw Error('Copilot returned an invalid availability response.')
      }
      setAvailability(value.enabled ? 'ready' : 'restricted')
    } catch (failure) {
      if (controller.signal.aborted) return
      setAvailability('unavailable')
      setAvailabilityError(failure instanceof Error ? failure.message : 'Please try again.')
    } finally {
      if (availabilityRef.current === controller) availabilityRef.current = null
    }
  }

  function changeOpen(next: boolean) {
    if (busy.current) return
    setOpen(next)
    if (next) void checkAvailability()
    else availabilityRef.current?.abort()
  }

  async function run(path: 'message' | 'confirm' | 'cancel', body: MessageBody) {
    if (availability !== 'ready' || !online || busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    const controller = new AbortController()
    requestRef.current = controller
    const timer = window.setTimeout(() => controller.abort(), 35000)
    try {
      const reply = replyOf(await request(path, body, controller.signal))
      if (controller.signal.aborted) return
      setMessages(previous => [...previous, { role: 'assistant', text: reply.text }])
      setDecision(reply.confirmationToken && reply.preview ? { token: reply.confirmationToken, preview: reply.preview } : null)
      if (path === 'confirm') {
        await auth.refresh().catch(() => {})
        if (organisation) await mutate(key => Array.isArray(key) && key.includes(organisation)).catch(() => {})
        if (reply.workspaceSlug) setCreatedWorkspace(reply.workspaceSlug)
      }
    } catch (failure) {
      if (path === 'confirm') setDecision(null)
      setError(path === 'confirm' ? 'Confirmation outcome could not be verified. Check Employees or Workspaces before retrying. ' + (failure instanceof Error ? failure.message : '') :
        failure instanceof Error ? failure.message : 'Copilot is unavailable.')
    } finally {
      window.clearTimeout(timer)
      requestRef.current = null
      busy.current = false
      setPending(false)
    }
  }

  function send(text: string) {
    if (availability !== 'ready' || !text.trim() || busy.current || decision || !online) return
    // Never automatically send retrieved employee records or attendance results back to the model.
    const context = messages.filter(m => m.role === 'user').slice(-6).map(m => m.text).join('\n').slice(-1600)
    const message = text.trim().slice(0, 1500)
    setMessages(previous => [...previous, { role: 'user', text: message }])
    setInput('')
    void run('message', { message, ...(organisation ? { organisation } : {}), ...(context ? { context } : {}) })
  }

  const suggestions = !organisation
    ? [{ title: 'Create a workspace', detail: 'Set up a new team', prompt: 'Create a workspace', icon: Building2 },
       { title: 'Explore Nthawi', detail: 'Learn how it works', prompt: 'How do I use Nthawi?', icon: HelpCircle }]
    : owner
    ? [{ title: 'Add employees', detail: 'Register and invite a team', prompt: 'Add and invite employees', icon: Users },
       { title: 'Set up a schedule', detail: 'Plan working hours', prompt: 'Create a working schedule', icon: CalendarDays },
       { title: 'New workspace', detail: 'Organise another team', prompt: 'Create a workspace', icon: Building2 },
       { title: 'Attendance insights', detail: 'Review attendance totals', prompt: 'Summarize attendance', icon: ClipboardList }]
    : [{ title: 'Explore Nthawi', detail: 'Get help with your workspace', prompt: 'How do I use Nthawi?', icon: HelpCircle },
       { title: 'My attendance', detail: 'Review your attendance', prompt: 'Summarize my attendance', icon: ClipboardList }]
  const locked = pending || Boolean(decision) || !online
  function resetConversation() {
    if (busy.current || decision) return
    setMessages([])
    setInput('')
    setError('')
    setCreatedWorkspace('')
    inputRef.current?.focus()
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger className="nthawi-copilot-launcher" data-print-hide aria-label="Ask Nthawi Copilot">
        <Sparkles size={20} aria-hidden="true" />
        <span>Ask Nthawi Copilot</span>
      </DialogTrigger>
      {/* A dedicated docked popup avoids the shared modal's centered transforms. */}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="nthawi-copilot-backdrop" data-print-hide />
        <DialogPrimitive.Popup className="nthawi-copilot-panel" data-slot="dialog-content" data-print-hide>
        <header className="nthawi-copilot-heading">
          <div className="nthawi-copilot-avatar" aria-hidden="true"><Sparkles size={22} /></div>
          <div className="nthawi-copilot-identity">
            <DialogTitle>Nthawi Copilot</DialogTitle>
            <DialogDescription>{organisationName || 'Workspace setup'}</DialogDescription>
          </div>
          <span className="nthawi-copilot-pilot">Pilot</span>
          {availability === 'ready' && <button type="button" className="nthawi-copilot-icon-button" aria-label="New conversation" title="New conversation" disabled={pending || Boolean(decision)} onClick={resetConversation}><Plus size={20} aria-hidden="true" /></button>}
          <DialogClose className="nthawi-copilot-icon-button" aria-label="Close" disabled={pending} title="Close Copilot"><XIcon size={20} aria-hidden="true" /></DialogClose>
        </header>
        <div className="nthawi-copilot-meta">
          <span className="nthawi-copilot-presence"><span className={'nthawi-copilot-dot ' + (availability === 'ready' && online ? 'ready' : '')} aria-hidden="true" />{!online ? 'Offline' : availability === 'ready' ? 'Ready to help' : availability === 'checking' ? 'Connecting' : 'Unavailable'}</span>
          <span>Free pilot</span>
        </div>
        {availability !== 'ready' ? (
          <div className="nthawi-copilot-availability" aria-live="polite">
            <div className="nthawi-copilot-state-icon" aria-hidden="true">{availability === 'checking' ? <span className="nthawi-copilot-spinner" /> : <Sparkles size={26} />}</div>
            {availability === 'checking' ? (
              <p role="status">Checking Copilot availability…</p>
            ) : (
              <>
                <strong>{availability === 'restricted' ? 'Copilot is not enabled for your account yet.' : 'Could not check Copilot availability.'}</strong>
                <p>{availability === 'restricted' ? 'Access is currently limited to authorised pilot accounts. Contact your administrator for access.' : availabilityError}</p>
                <button type="button" className="nthawi-copilot-button primary-action" disabled={!online} onClick={() => void checkAvailability()}>Check again</button>
              </>
            )}
          </div>
        ) : <>
          <div ref={logRef} className="nthawi-copilot-log" role="log" aria-label="Conversation" aria-live="polite">
            {!messages.length && <div className="nthawi-copilot-welcome">
              <div className="nthawi-copilot-welcome-mark" aria-hidden="true"><Sparkles size={29} /></div>
              <h2>How can I help you today?</h2>
              <p>Your assistant for workforce management, attendance and everyday tasks.</p>
              <div className="nthawi-copilot-suggestions-label">Get started</div>
              <div className="nthawi-copilot-suggestions">
                {suggestions.map(({ title, detail, prompt, icon: Icon }) => <button type="button" className="nthawi-copilot-suggestion" key={title} disabled={locked} onClick={() => { setInput(prompt); inputRef.current?.focus() }}>
                  <Icon size={20} aria-hidden="true" />
                  <span><strong>{title}</strong><small>{detail}</small></span>
                  <ChevronDown className="nthawi-copilot-suggestion-arrow" size={15} aria-hidden="true" />
                </button>)}
              </div>
            </div>}
            {messages.map((message, index) => <div key={index} className={'nthawi-copilot-message ' + message.role}>
              {message.role === 'assistant' && <div className="nthawi-copilot-message-avatar" aria-hidden="true"><Sparkles size={15} /></div>}
              <div className="nthawi-copilot-message-body">
                <small>{message.role === 'user' ? 'You' : 'Copilot'}</small>
                <p>{message.text}</p>
              </div>
            </div>)}
            {decision && <section className="nthawi-copilot-preview" aria-label="Proposed action">
              <div className="nthawi-copilot-preview-heading"><ShieldCheck size={20} aria-hidden="true" /><div><strong>Review proposed changes</strong><small>Confirmation required</small></div></div>
              <ul>{decision.preview.map((line,index) => <li key={index}>{line}</li>)}</ul>
              <p>Nothing is executed until you confirm.</p>
              <div className="nthawi-copilot-actions">
                <button type="button" className="nthawi-copilot-button secondary-action" disabled={pending || !online} onClick={() => void run('cancel', { confirmationToken: decision.token })}>Cancel</button>
                <button type="button" className="nthawi-copilot-button primary-action" disabled={pending || !online} onClick={() => void run('confirm', { confirmationToken: decision.token })}>Confirm</button>
              </div>
            </section>}
            {createdWorkspace && <button type="button" className="nthawi-copilot-button secondary-action" disabled={pending} onClick={async () => { await auth.selectOrganisation(createdWorkspace); router.push('/workspace/' + encodeURIComponent(createdWorkspace) + '/dashboard') }}><Building2 size={16} aria-hidden="true" /> Open created workspace</button>}
            {pending && <div className="nthawi-copilot-pending" role="status"><span className="nthawi-copilot-spinner" aria-hidden="true" />Working on your request…</div>}
            {error && <div className="nthawi-copilot-notice error" role="alert">{error}</div>}
            {!online && <div className="nthawi-copilot-notice" role="status">Copilot requires an internet connection. Offline attendance remains available.</div>}
          </div>
          <footer className="nthawi-copilot-footer">
            {decision && <p className="nthawi-copilot-composer-note">Review or cancel the proposed action to continue chatting.</p>}
            <form className="nthawi-copilot-composer" onSubmit={event => { event.preventDefault(); send(input) }}>
              <textarea ref={inputRef} aria-label="Ask Nthawi Copilot" placeholder="Ask Nthawi anything…" rows={2} maxLength={1500} value={input} onChange={event => setInput(event.target.value)} disabled={locked}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    send(input)
                  }
                }} />
              <div className="nthawi-copilot-composer-tools">
                <span className="nthawi-copilot-keyboard-hint">Enter to send · Shift + Enter for a new line</span>
                <button type="submit" className="nthawi-copilot-send" aria-label="Send message" disabled={!input.trim() || locked}><Send size={19} aria-hidden="true" /></button>
              </div>
            </form>
          </footer>
        </>}
        <div className="nthawi-copilot-privacy"><ShieldCheck size={14} aria-hidden="true" /><span>Use fictional employee information only. AI can make mistakes.</span></div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </Dialog>
  )
}
