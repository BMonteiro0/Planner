import { formatLocation, shortTime, type ClassItem, type ClassState } from '../features/classes/schedule'

const stateLabels: Partial<Record<ClassState, string>> = { now: 'Agora', next: 'Próxima' }

/** Aulas de um dia: horário, matéria e onde fica a sala. */
export function ClassList({ classes, states }: { classes: ClassItem[]; states?: Map<string, ClassState> }) {
  return (
    <ul className="class-list">
      {classes.map((c) => {
        const place = formatLocation(c.location)
        const state = states?.get(c.id)
        return (
          <li key={c.id} className={`class-row${state ? ` ${state}` : ''}`}>
            <span className="class-time">
              {shortTime(c.start)}
              <span className="end">{shortTime(c.end)}</span>
            </span>
            <div className="class-body">
              <span className="class-subject">{c.subject}</span>
              {place && <span className="class-room">{place.room}</span>}
              {(place?.campus || c.kind) && (
                <span className="class-meta">{[place?.campus, c.kind].filter(Boolean).join(' · ')}</span>
              )}
            </div>
            {state && stateLabels[state] && <span className={`badge state-${state}`}>{stateLabels[state]}</span>}
          </li>
        )
      })}
    </ul>
  )
}
