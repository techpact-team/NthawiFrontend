'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sparkles, Send, Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog'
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
      if (failure.status === 429) throw Error('The free pilot usage allowance has been reached. Try again later.')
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
    setMessages(previous => [...previous, { role: 'user', text }])
    setInput('')
    void run('message', { message: text.trim().slice(0, 1500), ...(organisation ? { organisation } : {}), ...(context ? { context } : {}) })
  }

  const suggestions = !organisation ? ['Create a workspace', 'How do I use Nthawi?'] : owner ? ['Add and invite employees', 'Create a working schedule', 'Create a workspace', 'Summarize attendance'] : ['How do I use Nthawi?', 'Summarize my attendance']
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger className="nthawi-copilot-launcher" data-print-hide aria-label="Ask Nthawi Copilot">
        <Sparkles size={20} aria-hidden="true" />
        <span>Ask Nthawi Copilot</span>
      </DialogTrigger>
      <DialogContent className="nthawi-copilot-panel">
        <div className="nthawi-copilot-heading">
          <DialogTitle><Sparkles size={18} /> Nthawi Copilot</DialogTitle>
          <DialogDescription>Free pilot · {organisationName || 'Workspace setup'} · Use fictional employee information only.</DialogDescription>
        </div>
        {availability !== 'ready' ? (
          <div className="nthawi-copilot-availability" aria-live="polite">
            {availability === 'checking' ? (
              <p role="status">Checking Copilot availability…</p>
            ) : (
              <>
                <strong>{availability === 'restricted' ? 'Copilot is not enabled for your account yet.' : 'Could not check Copilot availability.'}</strong>
                <p>{availability === 'restricted' ? 'Access is currently limited to authorised pilot accounts. Contact your administrator for access.' : availabilityError}</p>
                <button type="button" className="btn outline" disabled={!online} onClick={() => void checkAvailability()}>Check again</button>
              </>
            )}
          </div>
        ) : <>
        <div className="nthawi-copilot-log" role="log" aria-live="polite">
          {!messages.length && <div className="nthawi-copilot-welcome">
            <strong>How can I help you today?</strong>
            {suggestions.map(text => <button className="btn outline" key={text} disabled={!online || pending} onClick={() => send(text)}>{text}</button>)}
          </div>}
          {messages.map((message, index) => <div key={index} className={'nthawi-copilot-message ' + message.role}><small>{message.role === 'user' ? 'You' : 'Copilot'}</small><p>{message.text}</p></div>)}
          {decision && <section className="nthawi-copilot-preview" aria-label="Proposed action">
            <strong>Review proposed changes</strong>
            <ul>{decision.preview.map((line,index) => <li key={index}>{line}</li>)}</ul>
            <p>Nothing is executed until you confirm.</p>
            <div className="row">
              <button className="btn primary" disabled={pending || !online} onClick={() => void run('confirm', { confirmationToken: decision.token })}>Confirm</button>
              <button className="btn outline" disabled={pending || !online} onClick={() => void run('cancel', { confirmationToken: decision.token })}>Cancel</button>
            </div>
          </section>}
          {createdWorkspace && <button className="btn outline" disabled={pending} onClick={async () => { await auth.selectOrganisation(createdWorkspace); router.push('/workspace/' + encodeURIComponent(createdWorkspace) + '/dashboard') }}>Open created workspace</button>}
          {pending && <p role="status">Working on your request…</p>}
          {error && <p role="alert">{error}</p>}
          {!online && <p role="status">Copilot requires an internet connection. Offline attendance remains available.</p>}
        </div>
        <form className="nthawi-copilot-composer" onSubmit={event => { event.preventDefault(); send(input) }}>
          <button type="button" className="quick-trigger" aria-label="New conversation" title="New conversation" disabled={pending || Boolean(decision)} onClick={() => { setMessages([]); setError(''); setCreatedWorkspace('') }}><Plus size={18} /></button>
          <textarea aria-label="Ask Nthawi Copilot" placeholder="Ask Nthawi anything…" rows={2} maxLength={1500} value={input} onChange={event => setInput(event.target.value)} disabled={pending || Boolean(decision) || !online} />
          <button type="submit" className="btn primary" aria-label="Send message" disabled={!input.trim() || pending || Boolean(decision) || !online}><Send size={18} /></button>
        </form>
        </>}
      </DialogContent>
    </Dialog>
  )
}
