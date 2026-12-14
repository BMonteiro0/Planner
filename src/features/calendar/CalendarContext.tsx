import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { googleProvider } from './providers/google'
import { microsoftProvider } from './providers/microsoft'
import type { CalendarEvent, CalendarProvider, CalendarSource, ProviderStatus } from './types'

export const providers: Record<CalendarSource, CalendarProvider> = {
  microsoft: microsoftProvider,
  google: googleProvider,
}
const sources = Object.keys(providers) as CalendarSource[]

type Statuses = Record<CalendarSource, ProviderStatus>

type CalendarContextValue = {
  statuses: Statuses
  /** Muda a cada conexão/atualização: faz as listas de eventos recarregarem. */
  version: number
  connect(source: CalendarSource): Promise<void>
  disconnect(source: CalendarSource): Promise<void>
  refresh(): void
  report(source: CalendarSource, result: { error?: string }): void
}

const CalendarContext = createContext<CalendarContextValue | null>(null)

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Algo deu errado. Tente novamente.'
}

export function CalendarProviderRoot({ children }: { children: ReactNode }) {
  const [statuses, setStatuses] = useState<Statuses>(() => {
    const initial = {} as Statuses
    for (const source of sources) {
      initial[source] = { configured: providers[source].configured, connected: false, busy: providers[source].configured }
    }
    return initial
  })
  const [version, setVersion] = useState(0)

  const patch = useCallback((source: CalendarSource, change: Partial<ProviderStatus>) => {
    setStatuses((current) => ({ ...current, [source]: { ...current[source], ...change } }))
  }, [])

  useEffect(() => {
    for (const source of sources) {
      if (!providers[source].configured) continue
      providers[source]
        .restore()
        .then((account) => {
          patch(source, { connected: Boolean(account), account: account ?? undefined, busy: false })
          if (account) setVersion((v) => v + 1)
        })
        .catch((error: unknown) => patch(source, { busy: false, error: message(error) }))
    }
  }, [patch])

  const connect = useCallback(
    async (source: CalendarSource) => {
      patch(source, { busy: true, error: undefined })
      try {
        const account = await providers[source].connect()
        patch(source, { connected: true, account, busy: false })
        setVersion((v) => v + 1)
      } catch (error) {
        patch(source, { busy: false, error: message(error) })
      }
    },
    [patch],
  )

  const disconnect = useCallback(
    async (source: CalendarSource) => {
      patch(source, { busy: true })
      try {
        await providers[source].disconnect()
      } finally {
        patch(source, { connected: false, account: undefined, busy: false, error: undefined, lastSync: undefined })
        setVersion((v) => v + 1)
      }
    },
    [patch],
  )

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  const report = useCallback(
    (source: CalendarSource, result: { error?: string }) => {
      patch(source, result.error ? { error: result.error } : { error: undefined, lastSync: new Date() })
    },
    [patch],
  )

  const value = useMemo(
    () => ({ statuses, version, connect, disconnect, refresh, report }),
    [statuses, version, connect, disconnect, refresh, report],
  )
  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>
}

export function useCalendar(): CalendarContextValue {
  const context = useContext(CalendarContext)
  if (!context) throw new Error('useCalendar precisa estar dentro de CalendarProviderRoot')
  return context
}

/** Busca os eventos de todos os calendários conectados no intervalo [start, end). */
export function useEvents(start: Date, end: Date) {
  const { statuses, version, report } = useCalendar()
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(false)

  const connected = sources.filter((source) => statuses[source].connected)
  const connectedKey = connected.join(',')
  const startMs = start.getTime()
  const endMs = end.getTime()

  useEffect(() => {
    const active = connectedKey ? (connectedKey.split(',') as CalendarSource[]) : []
    if (active.length === 0) {
      setEvents([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    Promise.allSettled(active.map((source) => providers[source].listEvents(new Date(startMs), new Date(endMs)))).then(
      (results) => {
        if (cancelled) return
        const merged: CalendarEvent[] = []
        results.forEach((result, index) => {
          const source = active[index]
          if (result.status === 'fulfilled') {
            merged.push(...result.value)
            report(source, {})
          } else {
            report(source, { error: message(result.reason) })
          }
        })
        merged.sort((a, b) => a.start.getTime() - b.start.getTime())
        setEvents(merged)
        setLoading(false)
      },
    )
    return () => {
      cancelled = true
    }
  }, [connectedKey, startMs, endMs, version, report])

  return { events, loading, hasConnection: connected.length > 0 }
}
