import { useMemo, useState } from 'react'
import { EventList } from '../components/EventList'
import { Icon } from '../components/Icon'
import { providers, useCalendar, useEvents } from '../features/calendar/CalendarContext'
import type { CalendarSource } from '../features/calendar/types'
import { addDays, formatLongDate, formatShortDate, isSameDay, startOfWeek } from '../lib/dates'

const envNames: Record<CalendarSource, string> = {
  microsoft: 'VITE_MS_CLIENT_ID',
  google: 'VITE_GOOGLE_CLIENT_ID',
}

function Connections() {
  const { statuses, connect, disconnect } = useCalendar()
  return (
    <section className="card" id="conexoes" aria-labelledby="conexoes-t">
      <h2 id="conexoes-t" className="card-title">
        Conexões
      </h2>
      <div>
        {(Object.keys(providers) as CalendarSource[]).map((source) => {
          const status = statuses[source]
          const provider = providers[source]
          return (
            <div key={source} className="connection">
              <div className="info">
                <span className="name">
                  <span className={`dot ${status.error ? 'warning' : status.connected ? 'success' : ''}`} aria-hidden="true" />
                  {provider.label}
                </span>
                <span className="small muted">
                  {!status.configured
                    ? `Não configurado: preencha ${envNames[source]} no .env.local.`
                    : status.connected
                      ? `Conectado como ${status.account}`
                      : 'Não conectado'}
                </span>
                {status.error && (
                  <span className="field-error" role="alert">
                    {status.error}
                  </span>
                )}
              </div>
              {status.configured && (
                <div className="actions">
                  {(!status.connected || status.error) && (
                    <button type="button" className="btn primary" onClick={() => connect(source)} disabled={status.busy}>
                      {status.busy ? 'Aguarde…' : status.connected ? 'Reconectar' : 'Conectar'}
                    </button>
                  )}
                  {status.connected && (
                    <button type="button" className="btn" onClick={() => disconnect(source)} disabled={status.busy}>
                      Desconectar
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p className="subtle xsmall">
        O Planner só lê seus calendários (Calendars.Read / calendar.readonly). O login acontece direto na Microsoft e no Google.
      </p>
    </section>
  )
}

export function CalendarPage() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const weekEnd = useMemo(() => addDays(weekStart, 7), [weekStart])
  const { events, loading, hasConnection } = useEvents(weekStart, weekEnd)
  const { refresh } = useCalendar()
  const [today] = useState(() => new Date())
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const isCurrentWeek = isSameDay(weekStart, startOfWeek(today))

  return (
    <>
      <header className="page-header">
        <div className="titles">
          <p className="muted small">
            {formatShortDate(weekStart)} – {formatShortDate(addDays(weekStart, 6))}
          </p>
          <h1 className="page-title">Calendário</h1>
        </div>
        <div className="actions">
          <button type="button" className="btn icon" aria-label="Semana anterior" onClick={() => setWeekStart(addDays(weekStart, -7))}>
            <Icon name="chevronLeft" />
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setWeekStart(startOfWeek(new Date()))}
            disabled={isCurrentWeek}
          >
            Esta semana
          </button>
          <button type="button" className="btn icon" aria-label="Próxima semana" onClick={() => setWeekStart(addDays(weekStart, 7))}>
            <Icon name="chevronRight" />
          </button>
          {hasConnection && (
            <button type="button" className="btn" onClick={refresh} disabled={loading}>
              <Icon name="refresh" size={16} />
              {loading ? 'Atualizando…' : 'Atualizar'}
            </button>
          )}
        </div>
      </header>

      <div className="columns">
        <section className="card col-wide" aria-labelledby="semana-t" aria-busy={loading}>
          <h2 id="semana-t" className="card-title">
            Semana
          </h2>
          {!hasConnection ? (
            <div className="empty">
              <strong>Nenhum calendário conectado</strong>
              Use o painel de conexões para trazer seus eventos do Teams e do Google.
            </div>
          ) : (
            days.map((day) => {
              const dayEvents = events.filter((e) => isSameDay(e.start, day))
              return (
                <div key={day.toISOString()}>
                  <h3 className="day-label" style={isSameDay(day, today) ? { color: 'var(--color-primary-text)' } : undefined}>
                    {formatLongDate(day)}
                    {isSameDay(day, today) ? ' · hoje' : ''}
                  </h3>
                  {dayEvents.length ? (
                    <EventList events={dayEvents} />
                  ) : (
                    <p className="subtle small" style={{ padding: '0 8px' }}>
                      {loading ? 'Carregando…' : 'Livre'}
                    </p>
                  )}
                </div>
              )
            })
          )}
        </section>
        <div className="col-narrow">
          <Connections />
        </div>
      </div>
    </>
  )
}
