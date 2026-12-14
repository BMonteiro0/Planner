export type CalendarSource = 'microsoft' | 'google'

export type CalendarEvent = {
  id: string
  source: CalendarSource
  title: string
  start: Date
  end: Date
  allDay: boolean
  location?: string
  /** Link para entrar na reunião (Teams ou Meet), quando houver. */
  joinUrl?: string
  /** Link para abrir o evento no calendário de origem. */
  webUrl?: string
}

export type ProviderStatus = {
  configured: boolean
  connected: boolean
  busy: boolean
  account?: string
  lastSync?: Date
  error?: string
}

/** A sessão expirou e só uma ação do usuário (clique) pode renovar o acesso. */
export class ReconnectRequiredError extends Error {
  constructor(message = 'A conexão expirou. Clique em Reconectar.') {
    super(message)
    this.name = 'ReconnectRequiredError'
  }
}

export type CalendarProvider = {
  source: CalendarSource
  label: string
  configured: boolean
  /** Recupera uma sessão salva. Retorna a conta, `null` se não havia sessão. */
  restore(): Promise<string | null>
  /** Abre o login (deve ser chamado a partir de um clique). Retorna a conta conectada. */
  connect(): Promise<string>
  disconnect(): Promise<void>
  listEvents(start: Date, end: Date): Promise<CalendarEvent[]>
}

export const sourceLabels: Record<CalendarSource, string> = {
  microsoft: 'Teams',
  google: 'Google',
}
