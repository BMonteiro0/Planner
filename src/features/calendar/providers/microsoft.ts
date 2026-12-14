import type { AccountInfo, PublicClientApplication } from '@azure/msal-browser'
import { config } from '../../../config'
import { ReconnectRequiredError, type CalendarEvent, type CalendarProvider } from '../types'

// Reuniões do Teams ficam no calendário do Outlook/Exchange, lido pelo Microsoft Graph.
const scopes = ['User.Read', 'Calendars.Read']
const graph = 'https://graph.microsoft.com/v1.0'

let clientPromise: Promise<PublicClientApplication> | null = null

function getClient(): Promise<PublicClientApplication> {
  const { clientId, tenant } = config.microsoft
  if (!clientId) return Promise.reject(new Error('VITE_MS_CLIENT_ID não configurado.'))
  clientPromise ??= (async () => {
    // Carregado sob demanda: a biblioteca da Microsoft é grande e só é útil com o Client ID configurado.
    const { PublicClientApplication } = await import('@azure/msal-browser')
    const client = new PublicClientApplication({
      auth: {
        clientId,
        authority: `https://login.microsoftonline.com/${tenant}`,
        redirectUri: `${window.location.origin}/redirect.html`,
      },
      cache: { cacheLocation: 'localStorage' },
    })
    await client.initialize()
    return client
  })()
  return clientPromise
}

function currentAccount(client: PublicClientApplication): AccountInfo | null {
  return client.getActiveAccount() ?? client.getAllAccounts()[0] ?? null
}

async function getToken(): Promise<string> {
  const client = await getClient()
  const account = currentAccount(client)
  if (!account) throw new ReconnectRequiredError()
  try {
    const result = await client.acquireTokenSilent({ scopes, account })
    return result.accessToken
  } catch (error) {
    const { InteractionRequiredAuthError } = await import('@azure/msal-browser')
    if (error instanceof InteractionRequiredAuthError) throw new ReconnectRequiredError()
    throw error
  }
}

type GraphDateTime = { dateTime: string; timeZone: string }
type GraphEvent = {
  id: string
  subject?: string
  isAllDay: boolean
  isCancelled?: boolean
  start: GraphDateTime
  end: GraphDateTime
  location?: { displayName?: string }
  onlineMeeting?: { joinUrl?: string } | null
  webLink?: string
}

/** O Graph devolve horários no fuso pedido no cabeçalho Prefer, sem offset: lemos como hora local. */
function parseLocal(value: GraphDateTime): Date {
  return new Date(value.dateTime.slice(0, 19))
}

export const microsoftProvider: CalendarProvider = {
  source: 'microsoft',
  label: 'Microsoft Teams / Outlook',
  configured: Boolean(config.microsoft.clientId),

  async restore() {
    if (!this.configured) return null
    const client = await getClient()
    const account = currentAccount(client)
    if (account) client.setActiveAccount(account)
    return account?.username ?? null
  },

  async connect() {
    const client = await getClient()
    const result = await client.loginPopup({ scopes, prompt: 'select_account' })
    client.setActiveAccount(result.account)
    return result.account.username
  },

  async disconnect() {
    const client = await getClient()
    const account = currentAccount(client)
    await client.clearCache(account ? { account } : undefined)
    client.setActiveAccount(null)
  },

  async listEvents(start, end) {
    const token = await getToken()
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const params = new URLSearchParams({
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString(),
      $top: '100',
      $orderby: 'start/dateTime',
      $select: 'id,subject,isAllDay,isCancelled,start,end,location,onlineMeeting,webLink',
    })
    let url: string | undefined = `${graph}/me/calendarView?${params}`
    const events: CalendarEvent[] = []

    for (let page = 0; url && page < 5; page++) {
      const response: Response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, Prefer: `outlook.timezone="${timeZone}"` },
      })
      if (response.status === 401) throw new ReconnectRequiredError()
      if (!response.ok) throw new Error(`Microsoft Graph respondeu ${response.status}.`)
      const body = (await response.json()) as { value: GraphEvent[]; '@odata.nextLink'?: string }
      for (const item of body.value) {
        if (item.isCancelled) continue
        events.push({
          id: `ms:${item.id}`,
          source: 'microsoft',
          title: item.subject?.trim() || '(sem título)',
          start: parseLocal(item.start),
          end: parseLocal(item.end),
          allDay: item.isAllDay,
          location: item.location?.displayName || undefined,
          joinUrl: item.onlineMeeting?.joinUrl,
          webUrl: item.webLink,
        })
      }
      url = body['@odata.nextLink']
    }
    return events
  },
}
