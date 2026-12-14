import { formatDuration, formatTime } from '../lib/dates'
import { sourceLabels, type CalendarEvent } from '../features/calendar/types'
import { Icon } from './Icon'

export function EventList({ events }: { events: CalendarEvent[] }) {
  return (
    <ul className="event-list">
      {events.map((event) => (
        <li key={event.id} className="event-row">
          <span className="time">{event.allDay ? 'Dia' : formatTime(event.start)}</span>
          <div style={{ minWidth: 0 }}>
            <div className="title">
              {event.webUrl ? (
                <a href={event.webUrl} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
                  {event.title}
                </a>
              ) : (
                event.title
              )}
            </div>
            <div className="meta">
              {event.allDay ? 'Dia inteiro' : formatDuration(event.start, event.end)}
              {event.location ? ` · ${event.location}` : ''}
              {event.joinUrl && (
                <>
                  {' · '}
                  <a href={event.joinUrl} target="_blank" rel="noreferrer">
                    Entrar na reunião
                  </a>
                </>
              )}
            </div>
          </div>
          <span className="source">
            <span className={`dot sm ${event.source}`} />
            {sourceLabels[event.source]}
            {event.joinUrl && <Icon name="video" size={14} label="reunião online" />}
          </span>
        </li>
      ))}
    </ul>
  )
}
