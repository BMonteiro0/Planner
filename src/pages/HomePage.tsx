import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ClassList } from '../components/ClassList'
import { EventList } from '../components/EventList'
import { Icon } from '../components/Icon'
import { config } from '../config'
import { useCalendar, useEvents } from '../features/calendar/CalendarContext'
import { classStates, classesOn, nextClassDay, weekdayNames } from '../features/classes/schedule'
import { useClasses } from '../features/classes/store'
import { useCourses } from '../features/courses/store'
import { addDays, dayKey, formatLongDate, formatWeekdayShort, greeting, isSameDay, startOfDay, startOfWeek } from '../lib/dates'

export function HomePage() {
  // Fixado ao abrir a página; "Atualizar agenda" recarrega os eventos.
  const [{ now, today, tomorrow, weekStart, rangeEnd }] = useState(() => {
    const now = new Date()
    const today = startOfDay(now)
    const weekStart = startOfWeek(now)
    const endOfTomorrow = addDays(today, 2)
    const endOfWeek = addDays(weekStart, 7)
    return { now, today, tomorrow: addDays(today, 1), weekStart, rangeEnd: endOfTomorrow > endOfWeek ? endOfTomorrow : endOfWeek }
  })

  const { statuses, refresh } = useCalendar()
  const { events, loading, hasConnection } = useEvents(weekStart, rangeEnd)
  const anyConfigured = statuses.microsoft.configured || statuses.google.configured
  const errors = Object.values(statuses).filter((s) => s.error)

  const upcomingToday = events.filter((e) => isSameDay(e.start, today) && (e.allDay || e.end > now))
  const upcomingTomorrow = events.filter((e) => isSameDay(e.start, tomorrow))
  const daysWithEvents = new Set(events.map((e) => dayKey(e.start)))

  const classes = useClasses()
  const classesToday = classesOn(classes, now.getDay())
  const classState = classStates(classesToday, now)
  const nextClasses = classesToday.length ? null : nextClassDay(classes, now)

  const courses = useCourses()
  const doing = courses
    .filter((c) => c.status === 'doing')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const wishlistCount = courses.filter((c) => c.status === 'wishlist').length

  const timedToday = upcomingToday.filter((e) => !e.allDay).length
  const summary = !hasConnection
    ? 'Conecte seus calendários para ver a agenda aqui.'
    : timedToday > 0
      ? `Hoje ainda há ${timedToday} ${timedToday === 1 ? 'compromisso' : 'compromissos'} na agenda.`
      : upcomingTomorrow.length > 0
        ? `Nada mais por hoje. Amanhã: ${upcomingTomorrow.length} ${upcomingTomorrow.length === 1 ? 'compromisso' : 'compromissos'}.`
        : 'Agenda livre para hoje e amanhã.'

  return (
    <>
      <header className="page-header" data-enter>
        <div className="titles">
          <p className="muted small">{formatLongDate(now)}</p>
          <h1 className="page-title">
            {greeting(now)}
            {config.userName ? `, ${config.userName}` : ''}.
          </h1>
          <p className="muted">{summary}</p>
        </div>
        <div className="actions">
          {hasConnection && (
            <button type="button" className="btn" onClick={refresh} disabled={loading}>
              <Icon name="refresh" size={16} />
              {loading ? 'Atualizando…' : 'Atualizar agenda'}
            </button>
          )}
          <Link to="/cursos?novo=1" className="btn primary">
            <Icon name="plus" size={16} />
            Adicionar curso
          </Link>
        </div>
      </header>

      <div className="columns">
        <section className="card col-wide" aria-labelledby="agenda-t" aria-busy={loading}>
          <div className="card-head">
            <h2 id="agenda-t" className="card-title">
              Agenda
            </h2>
            <Link to="/calendario" className="text-link">
              Ver calendário
            </Link>
          </div>

          {errors.map((s) => (
            <p key={s.account ?? s.error} className="alert" role="status">
              {s.error} <Link to="/calendario#conexoes">Abrir conexões</Link>
            </p>
          ))}

          {!hasConnection ? (
            <div className="empty">
              <strong>Nenhum calendário conectado</strong>
              {anyConfigured
                ? 'Conecte o Teams (Outlook) ou o Google Calendar para trazer seus compromissos.'
                : 'Para sincronizar, preencha os Client IDs da Microsoft e do Google no arquivo .env.local (veja o README).'}
              <Link to="/calendario#conexoes" className="btn">
                Conectar calendários
              </Link>
            </div>
          ) : loading && events.length === 0 ? (
            <p className="muted small">Carregando agenda…</p>
          ) : (
            <>
              <div>
                <h3 className="day-label">Hoje</h3>
                {upcomingToday.length ? <EventList events={upcomingToday} /> : <p className="subtle small day-empty">Nada pendente.</p>}
              </div>
              <div>
                <h3 className="day-label">Amanhã</h3>
                {upcomingTomorrow.length ? <EventList events={upcomingTomorrow} /> : <p className="subtle small day-empty">Agenda livre.</p>}
              </div>
            </>
          )}

          <div className="week-strip" aria-label="Esta semana">
            {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((day) => {
              const isToday = isSameDay(day, today)
              const busy = daysWithEvents.has(dayKey(day))
              return (
                <div
                  key={day.toISOString()}
                  className={`day${isToday ? ' today' : ''}${busy ? ' has-events' : ''}`}
                  aria-current={isToday ? 'date' : undefined}
                >
                  {formatWeekdayShort(day)}
                  <span className="num">{day.getDate()}</span>
                  {busy && <span className="sr-only">, com compromissos</span>}
                </div>
              )
            })}
          </div>
        </section>

        <div className="col-narrow">
          <section className="card" aria-labelledby="aulas-t">
            <div className="card-head">
              <h2 id="aulas-t" className="card-title">
                {classesToday.length || !nextClasses ? 'Aulas de hoje' : `Aulas · ${weekdayNames[nextClasses.date.getDay()].toLowerCase()}`}
              </h2>
              <Link to="/aulas" className="text-link">
                Ver grade
              </Link>
            </div>
            {classes.length === 0 ? (
              <div className="empty">
                <strong>Nenhuma grade cadastrada</strong>
                Envie o PDF ou uma foto da sua grade para ver as aulas do dia aqui.
                <Link to="/aulas" className="btn">
                  Importar grade
                </Link>
              </div>
            ) : classesToday.length ? (
              <ClassList classes={classesToday} states={classState} />
            ) : nextClasses ? (
              <>
                <p className="subtle small">Sem aulas hoje. As próximas:</p>
                <ClassList classes={nextClasses.classes} />
              </>
            ) : (
              <p className="subtle small">Sem aulas hoje.</p>
            )}
          </section>

          <section className="card" aria-labelledby="cursos-t">
            <div className="card-head">
              <h2 id="cursos-t" className="card-title">
                Cursos
              </h2>
              <Link to="/cursos" className="text-link">
                Ver cursos
              </Link>
            </div>
            {doing.length === 0 ? (
              <div className="empty">
                <strong>Nenhum curso em andamento</strong>
                Cadastre o que você está estudando para acompanhar o progresso.
                <Link to="/cursos?novo=1" className="btn">
                  Adicionar curso
                </Link>
              </div>
            ) : (
              doing.slice(0, 3).map((course) => (
                <Link key={course.id} to="/cursos" className="course-mini">
                  <div className="row">
                    <span>{course.title}</span>
                    <span className="mono muted">{course.progress}%</span>
                  </div>
                  <div
                    className="progress"
                    role="progressbar"
                    aria-label={course.title}
                    aria-valuenow={course.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span style={{ width: `${course.progress}%` }} />
                  </div>
                </Link>
              ))
            )}
            <div className="divider-row">
              <span>
                Quero fazer · {wishlistCount} {wishlistCount === 1 ? 'curso' : 'cursos'}
              </span>
              <Link to="/cursos?aba=wishlist" className="text-link">Ver lista</Link>
            </div>
          </section>

          <section className="card" aria-labelledby="fin-t">
            <h2 id="fin-t" className="card-title">
              Financeiro
            </h2>
            {config.financeUrl ? (
              <>
                <p className="muted small">Suas finanças ficam no app dedicado, que abre em uma nova aba.</p>
                <a href={config.financeUrl} target="_blank" rel="noreferrer" className="btn block">
                  Abrir app financeiro
                  <Icon name="external" size={14} />
                </a>
              </>
            ) : (
              <>
                <p className="muted small">
                  Informe o endereço do seu app financeiro em <code className="mono">VITE_FINANCE_URL</code> no arquivo{' '}
                  <code className="mono">.env.local</code> para ativar este atalho.
                </p>
                <button type="button" className="btn block" disabled>
                  Abrir app financeiro
                  <Icon name="external" size={14} />
                </button>
              </>
            )}
          </section>
        </div>
      </div>

      <section className="module-slot" aria-labelledby="mod-t">
        <span className="icon-tile">
          <Icon name="modules" size={20} />
        </span>
        <div className="text">
          <h2 id="mod-t">Espaço para o próximo módulo</h2>
          <p className="muted small">Hábitos, metas ou leituras: escolha o que entra no Planner a seguir.</p>
        </div>
        <Link to="/modulos" className="btn">
          Escolher módulo
        </Link>
      </section>
    </>
  )
}
