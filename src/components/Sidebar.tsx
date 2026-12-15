import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useCalendar } from '../features/calendar/CalendarContext'
import type { CalendarSource, ProviderStatus } from '../features/calendar/types'
import { formatRelative } from '../lib/dates'
import { modules } from '../modules/registry'
import { Icon } from './Icon'

const syncNames: Record<CalendarSource, string> = { microsoft: 'Teams', google: 'Google' }

function describe(status: ProviderStatus, now: Date): { tone: string; text: string } {
  if (!status.configured) return { tone: '', text: 'não configurado' }
  if (status.busy) return { tone: '', text: 'conectando…' }
  if (status.error) return { tone: 'warning', text: 'reconectar' }
  if (!status.connected) return { tone: '', text: 'desconectado' }
  return { tone: 'success', text: status.lastSync ? formatRelative(status.lastSync, now) : 'conectado' }
}

export function Sidebar() {
  const { statuses } = useCalendar()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <nav className="sidebar" aria-label="Principal">
      <Link to="/" className="brand">
        <span className="brand-mark" aria-hidden="true" />
        Planner
      </Link>

      <div className="nav primary-nav">
        {modules.map((module) =>
          module.kind === 'internal' ? (
            <NavLink key={module.id} to={module.path} end={module.path === '/'} className="nav-link">
              <Icon name={module.icon} />
              {module.label}
            </NavLink>
          ) : module.url ? (
            <a key={module.id} href={module.url} target="_blank" rel="noreferrer" className="nav-link">
              <Icon name={module.icon} />
              {module.label}
              <Icon name="external" size={14} label="abre em outro app" className="trailing" />
            </a>
          ) : (
            <span key={module.id} className="nav-link" aria-disabled="true" title={module.hint}>
              <Icon name={module.icon} />
              {module.label}
              <Icon name="external" size={14} label="abre em outro app" className="trailing" />
            </span>
          ),
        )}
      </div>

      <div className="nav modules-nav">
        <span className="eyebrow">Módulos</span>
        <NavLink to="/modulos" className="nav-link" style={{ border: '1px dashed var(--color-border-strong)' }}>
          <Icon name="plus" size={16} />
          Adicionar módulo
        </NavLink>
      </div>

      <section className="sync-card" aria-label="Sincronização de calendários">
        <span className="eyebrow">Sincronização</span>
        {(Object.keys(statuses) as CalendarSource[]).map((source) => {
          const { tone, text } = describe(statuses[source], now)
          return (
            <div key={source} className="sync-row">
              <span className={`dot ${tone}`} aria-hidden="true" />
              {syncNames[source]}
              <span className="meta">{text}</span>
            </div>
          )
        })}
        <Link to="/calendario#conexoes" className="text-link">
          Gerenciar conexões
        </Link>
      </section>
    </nav>
  )
}
