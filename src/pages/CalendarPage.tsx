import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EventList } from '../components/EventList'
import { Icon } from '../components/Icon'
import { providers, useCalendar, useEvents } from '../features/calendar/CalendarContext'
import { sourceLabels, type CalendarEvent, type CalendarSource } from '../features/calendar/types'
import {
  addDays,
  dayKey,
  formatLongDate,
  formatMonthYear,
  formatShortDate,
  formatTime,
  isSameDay,
  startOfDay,
  startOfWeek,
} from '../lib/dates'

type View = 'mes' | 'semana'

const envNames: Record<CalendarSource, string> = {
  microsoft: 'VITE_MS_CLIENT_ID',
  google: 'VITE_GOOGLE_CLIENT_ID',
}

const weekdayLabels = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM']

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

function NotConnected() {
  return (
    <div className="empty">
      <strong>Nenhum calendário conectado</strong>
      Use o painel de conexões para trazer seus eventos do Teams e do Google.
    </div>
  )
}

function groupByDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>()
  for (const event of events) {
    // Eventos de vários dias aparecem em cada dia que ocupam.
    const first = startOfDay(event.start)
    // O fim é exclusivo: um evento até 00:00 (ou um dia inteiro) não ocupa o dia seguinte.
    let last = startOfDay(new Date(event.end.getTime() - 1))
    if (last < first) last = first
    let day = first
    for (let i = 0; day <= last && i < 62; i++, day = addDays(day, 1)) {
      const key = dayKey(day)
      map.set(key, [...(map.get(key) ?? []), event])
    }
  }
  return map
}

function MonthGrid({
  month,
  selected,
  onSelect,
  byDay,
}: {
  month: Date
  selected: Date
  onSelect(day: Date): void
  byDay: Map<string, CalendarEvent[]>
}) {
  const [today] = useState(() => new Date())
  const gridStart = startOfWeek(month)
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))

  return (
    <div className="month" role="grid" aria-label={formatMonthYear(month)}>
      <div className="month-head" role="row">
        {weekdayLabels.map((label) => (
          <span key={label} role="columnheader">
            {label}
          </span>
        ))}
      </div>
      {Array.from({ length: 6 }, (_, week) => (
        <div key={week} className="month-row" role="row">
          {days.slice(week * 7, week * 7 + 7).map((day) => {
            const events = byDay.get(dayKey(day)) ?? []
            const outside = day.getMonth() !== month.getMonth()
            const isToday = isSameDay(day, today)
            const isSelected = isSameDay(day, selected)
            const label = `${formatLongDate(day)}${events.length ? `, ${events.length} ${events.length === 1 ? 'evento' : 'eventos'}` : ''}`
            return (
              <div key={day.toISOString()} role="gridcell" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`month-cell${outside ? ' outside' : ''}${isSelected ? ' selected' : ''}`}
                  onClick={() => onSelect(day)}
                  aria-label={label}
                  aria-current={isToday ? 'date' : undefined}
                >
                  <span className={`month-num${isToday ? ' today' : ''}`}>{day.getDate()}</span>
                  <span className="month-chips" aria-hidden="true">
                    {events.slice(0, 3).map((event) => (
                      <span key={event.id} className="chip">
                        <span className={`dot sm ${event.source}`} />
                        <span className="chip-text">
                          {event.allDay ? '' : `${formatTime(event.start)} `}
                          {event.title}
                        </span>
                      </span>
                    ))}
                    {events.length > 3 && <span className="chip more">+{events.length - 3} mais</span>}
                  </span>
                  {events.length > 0 && (
                    <span className="month-dots" aria-hidden="true">
                      {events.slice(0, 3).map((event) => (
                        <span key={event.id} className={`dot sm ${event.source}`} />
                      ))}
                    </span>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function DayPanel({ day, events, loading }: { day: Date; events: CalendarEvent[]; loading: boolean }) {
  return (
    <section className="card" aria-labelledby="dia-t" aria-live="polite">
      <div className="card-head">
        <h2 id="dia-t" className="card-title">
          {formatLongDate(day)}
        </h2>
      </div>
      {events.length ? (
        <EventList events={events} />
      ) : (
        <p className="subtle small">{loading ? 'Carregando…' : 'Nada agendado neste dia.'}</p>
      )}
      {events.length > 0 && (
        <p className="subtle xsmall">
          {(Object.keys(sourceLabels) as CalendarSource[])
            .map((source) => [sourceLabels[source], events.filter((e) => e.source === source).length] as const)
            .filter(([, count]) => count > 0)
            .map(([label, count]) => `${label}: ${count}`)
            .join(' · ')}
        </p>
      )}
    </section>
  )
}

export function CalendarPage() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('visao') === 'semana' ? 'semana' : 'mes'
  const [today] = useState(() => startOfDay(new Date()))
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today))

  const range = useMemo(() => {
    if (view === 'semana') return { start: weekStart, end: addDays(weekStart, 7) }
    const start = startOfWeek(month)
    return { start, end: addDays(start, 42) }
  }, [view, weekStart, month])

  const { events, loading, hasConnection } = useEvents(range.start, range.end)
  const { refresh } = useCalendar()
  const byDay = useMemo(() => groupByDay(events), [events])

  const setView = (next: View) => setParams(next === 'mes' ? {} : { visao: next }, { replace: true })

  function shift(direction: -1 | 1) {
    if (view === 'semana') {
      setWeekStart(addDays(weekStart, 7 * direction))
    } else {
      const next = new Date(month.getFullYear(), month.getMonth() + direction, 1)
      setMonth(next)
      setSelected(next.getMonth() === today.getMonth() && next.getFullYear() === today.getFullYear() ? today : next)
    }
  }

  function goToday() {
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    setWeekStart(startOfWeek(today))
    setSelected(today)
  }

  function selectDay(day: Date) {
    setSelected(day)
    if (day.getMonth() !== month.getMonth()) setMonth(new Date(day.getFullYear(), day.getMonth(), 1))
  }

  const isCurrent =
    view === 'semana'
      ? isSameDay(weekStart, startOfWeek(today))
      : month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear()

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  return (
    <>
      <header className="page-header">
        <div className="titles">
          <p className="muted small">
            {view === 'semana' ? `${formatShortDate(weekStart)} – ${formatShortDate(addDays(weekStart, 6))}` : 'Calendário'}
          </p>
          <h1 className="page-title">{view === 'semana' ? 'Semana' : formatMonthYear(month)}</h1>
        </div>
        <div className="actions">
          <div className="segmented" role="group" aria-label="Visualização">
            <button type="button" aria-pressed={view === 'mes'} onClick={() => setView('mes')}>
              Mês
            </button>
            <button type="button" aria-pressed={view === 'semana'} onClick={() => setView('semana')}>
              Semana
            </button>
          </div>
          <div className="actions" style={{ flexWrap: 'nowrap', gap: 'var(--space-8)' }}>
          <button type="button" className="btn icon" aria-label={view === 'semana' ? 'Semana anterior' : 'Mês anterior'} onClick={() => shift(-1)}>
            <Icon name="chevronLeft" />
          </button>
          <button type="button" className="btn" onClick={goToday} disabled={isCurrent && isSameDay(selected, today)}>
            Hoje
          </button>
          <button type="button" className="btn icon" aria-label={view === 'semana' ? 'Próxima semana' : 'Próximo mês'} onClick={() => shift(1)}>
            <Icon name="chevronRight" />
          </button>
          </div>
          {hasConnection && (
            <button type="button" className="btn icon" aria-label="Atualizar eventos" onClick={refresh} disabled={loading}>
              <Icon name="refresh" size={16} />
            </button>
          )}
        </div>
      </header>

      {!hasConnection && (
        <p className="notice small">
          Nenhum calendário conectado ainda: o calendário aparece vazio até você conectar o Teams ou o Google em{' '}
          <a href="#conexoes">Conexões</a>.
        </p>
      )}

      {view === 'mes' ? (
        <>
          <section className="card" aria-label="Mês" aria-busy={loading}>
            <MonthGrid month={month} selected={selected} onSelect={selectDay} byDay={byDay} />
          </section>
          <div className="columns">
            <div className="col-wide">
              <DayPanel day={selected} events={byDay.get(dayKey(selected)) ?? []} loading={loading} />
            </div>
            <div className="col-narrow">
              <Connections />
            </div>
          </div>
        </>
      ) : (
        <div className="columns">
          <section className="card col-wide" aria-label="Eventos da semana" aria-busy={loading}>
            {!hasConnection ? (
              <NotConnected />
            ) : (
              weekDays.map((day) => {
                const dayEvents = byDay.get(dayKey(day)) ?? []
                const isToday = isSameDay(day, today)
                return (
                  <div key={day.toISOString()}>
                    <h3 className="day-label" style={isToday ? { color: 'var(--color-primary-text)' } : undefined}>
                      {formatLongDate(day)}
                      {isToday ? ' · hoje' : ''}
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
      )}
    </>
  )
}
