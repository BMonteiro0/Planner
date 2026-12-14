import { config } from '../../../config'
import { ReconnectRequiredError, type CalendarProvider } from '../types'

// Google Identity Services (token client): login no navegador, sem servidor próprio.
const scope = 'https://www.googleapis.com/auth/calendar.readonly'
const api = 'https://www.googleapis.com/calendar/v3'
const tokenKey = 'planner.google.token'
const accountKey = 'planner.google.account'

type TokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string }
type TokenClient = { requestAccessToken(options?: { prompt?: string }): void }
type GoogleOAuth = {
  initTokenClient(options: {
    client_id: string
    scope: string
    callback: (response: TokenResponse) => void
    error_callback?: (error: { type: string; message?: string }) => void
  }): TokenClient
  revoke(token: string, done?: () => void): void
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth } }
  }
}

let scriptPromise: Promise<GoogleOAuth> | null = null

function loadGis(): Promise<GoogleOAuth> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const ready = window.google?.accounts?.oauth2
    if (ready) return resolve(ready)
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      const oauth = window.google?.accounts?.oauth2
      if (oauth) resolve(oauth)
      else reject(new Error('Não foi possível carregar o login do Google.'))
    }
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Não foi possível carregar o login do Google.'))
    }
    document.head.append(script)
  })
  return scriptPromise
}

type StoredToken = { accessToken: string; expiresAt: number }

function readToken(): StoredToken | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(tokenKey) ?? 'null') as StoredToken | null
    return stored && stored.expiresAt > Date.now() + 60_000 ? stored : null
  } catch {
    return null
  }
}

async function requestToken(prompt: string): Promise<string> {
  const { clientId } = config.google
  if (!clientId) throw new Error('VITE_GOOGLE_CLIENT_ID não configurado.')
  const oauth = await loadGis()
  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope,
      callback: (response) => {
        if (!response.access_token) {
          reject(new Error(response.error_description || response.error || 'Login do Google cancelado.'))
          return
        }
        const stored: StoredToken = {
          accessToken: response.access_token,
          expiresAt: Date.now() + (response.expires_in ?? 3600) * 1000,
        }
        sessionStorage.setItem(tokenKey, JSON.stringify(stored))
        resolve(stored.accessToken)
      },
      error_callback: (error) => reject(new Error(error.message || 'Login do Google cancelado.')),
    })
    client.requestAccessToken({ prompt })
  })
}

async function googleFetch<T>(path: string): Promise<T> {
  const token = readToken()
  if (!token) throw new ReconnectRequiredError()
  const response = await fetch(`${api}${path}`, { headers: { Authorization: `Bearer ${token.accessToken}` } })
  if (response.status === 401) {
    sessionStorage.removeItem(tokenKey)
    throw new ReconnectRequiredError()
  }
  if (!response.ok) throw new Error(`Google Calendar respondeu ${response.status}.`)
  return (await response.json()) as T
}

type GoogleTime = { date?: string; dateTime?: string }
type GoogleEvent = {
  id: string
  status?: string
  summary?: string
  start: GoogleTime
  end: GoogleTime
  location?: string
  hangoutLink?: string
  htmlLink?: string
}

function parseGoogleTime(value: GoogleTime): Date {
  if (value.dateTime) return new Date(value.dateTime)
  const [year, month, day] = (value.date ?? '').split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const googleProvider: CalendarProvider = {
  source: 'google',
  label: 'Google Calendar',
  configured: Boolean(config.google.clientId),

  async restore() {
    const account = localStorage.getItem(accountKey)
    if (!this.configured || !account) return null
    return account
  },

  async connect() {
    const hadAccount = Boolean(localStorage.getItem(accountKey))
    await requestToken(hadAccount ? '' : 'consent')
    // O id do calendário principal é o e-mail da conta: dispensa um escopo extra só para o perfil.
    const primary = await googleFetch<{ id: string }>('/calendars/primary')
    localStorage.setItem(accountKey, primary.id)
    return primary.id
  },

  async disconnect() {
    const token = readToken()
    sessionStorage.removeItem(tokenKey)
    localStorage.removeItem(accountKey)
    if (token) {
      const oauth = await loadGis().catch(() => null)
      oauth?.revoke(token.accessToken)
    }
  },

  async listEvents(start, end) {
    const params = new URLSearchParams({
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '250',
    })
    const body = await googleFetch<{ items?: GoogleEvent[] }>(`/calendars/primary/events?${params}`)
    return (body.items ?? [])
      .filter((item) => item.status !== 'cancelled')
      .map((item) => ({
        id: `g:${item.id}`,
        source: 'google' as const,
        title: item.summary?.trim() || '(sem título)',
        start: parseGoogleTime(item.start),
        end: parseGoogleTime(item.end),
        allDay: Boolean(item.start.date),
        location: item.location,
        joinUrl: item.hangoutLink,
        webUrl: item.htmlLink,
      }))
  },
}
