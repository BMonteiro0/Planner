import { useRef, useState, type ChangeEvent } from 'react'
import { ClassList } from '../components/ClassList'
import { Icon } from '../components/Icon'
import {
  byTime,
  classStates,
  classesOn,
  formatLocation,
  nextClassDay,
  shortTime,
  slotOf,
  slots,
  weekdayNames,
  weekdayShort,
  type ClassItem,
} from '../features/classes/schedule'
import { readSchedule, saveClasses, syncClasses, useClasses, useClassesSync } from '../features/classes/store'
import { formatLongDate } from '../lib/dates'

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

type Draft = ClassItem

/** Revisão da grade lida (ou edição da atual) antes de salvar. */
function Editor({
  initial,
  warnings,
  source,
  onClose,
}: {
  initial: Draft[]
  warnings: string[]
  source: 'import' | 'edit'
  onClose(): void
}) {
  const [rows, setRows] = useState<Draft[]>(() => [...initial].sort(byTime))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const update = (id: string, patch: Partial<Draft>) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  async function save() {
    const empty = rows.find((r) => !r.subject.trim())
    if (empty) {
      setError('Toda aula precisa do nome da matéria.')
      document.getElementById(`materia-${empty.id}`)?.focus()
      return
    }
    setSaving(true)
    setError(null)
    try {
      await saveClasses(rows.map((r) => ({ ...r, subject: r.subject.trim() })))
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card" aria-labelledby="editor-t">
      <div className="card-head">
        <h2 id="editor-t" className="card-title">
          {source === 'import' ? 'Confira a grade lida' : 'Editar grade'}
        </h2>
        <span className="small muted mono">
          {rows.length} {rows.length === 1 ? 'aula' : 'aulas'}
        </span>
      </div>
      {source === 'import' && (
        <p className="small muted">Corrija o que estiver errado antes de salvar. Salvar substitui a grade atual.</p>
      )}
      {warnings.map((w) => (
        <p key={w} className="notice small">
          {w}
        </p>
      ))}

      <ul className="class-edit-list">
        {rows.map((row) => {
          const slotValue = `${row.start}-${row.end}`
          const standard = slots.some((s) => `${s.start}-${s.end}` === slotValue)
          return (
            <li key={row.id} className="class-edit">
              <label className="field wide">
                Matéria
                <input
                  id={`materia-${row.id}`}
                  className="input"
                  value={row.subject}
                  onChange={(e) => update(row.id, { subject: e.target.value })}
                  aria-invalid={!row.subject.trim()}
                />
              </label>
              <label className="field">
                Dia
                <select className="select" value={row.weekday} onChange={(e) => update(row.id, { weekday: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {weekdayNames[d]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Horário
                <select
                  className="select"
                  value={slotValue}
                  onChange={(e) => {
                    const [start, end] = e.target.value.split('-')
                    update(row.id, { start, end })
                  }}
                >
                  {slots.map((s) => (
                    <option key={s.n} value={`${s.start}-${s.end}`}>
                      {s.n}º · {shortTime(s.start)} às {shortTime(s.end)}
                    </option>
                  ))}
                  {!standard && (
                    <option value={slotValue}>
                      {shortTime(row.start)} às {shortTime(row.end)}
                    </option>
                  )}
                </select>
              </label>
              <label className="field">
                Local
                <input
                  className="input"
                  value={row.location ?? ''}
                  onChange={(e) => update(row.id, { location: e.target.value })}
                  placeholder="CAMPUS I A-02 BL-D SL-101"
                />
              </label>
              <label className="field">
                Tipo
                <input className="input" value={row.kind ?? ''} onChange={(e) => update(row.id, { kind: e.target.value })} placeholder="Preleção" />
              </label>
              <button
                type="button"
                className="btn icon danger"
                aria-label={`Remover ${row.subject || 'aula'} de ${weekdayNames[row.weekday].toLowerCase()}`}
                onClick={() => setRows((list) => list.filter((r) => r.id !== row.id))}
              >
                <Icon name="trash" size={16} />
              </button>
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        className="btn"
        onClick={() => setRows((list) => [...list, { id: uid(), subject: '', weekday: 1, start: slots[0].start, end: slots[0].end }])}
      >
        <Icon name="plus" size={16} />
        Adicionar aula
      </button>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <div className="actions editor-actions">
        <button type="button" className="btn" onClick={onClose} disabled={saving}>
          Cancelar
        </button>
        <button type="button" className="btn primary" onClick={() => void save()} disabled={saving}>
          {saving ? 'Salvando…' : 'Salvar grade'}
        </button>
      </div>
    </section>
  )
}

function WeekTable({ classes, todayWeekday }: { classes: ClassItem[]; todayWeekday: number }) {
  const days = classes.some((c) => c.weekday === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]
  return (
    <>
      <div className="week-table-wrap">
        <table className="week-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Horário</span>
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className={d === todayWeekday ? 'today' : undefined} aria-current={d === todayWeekday ? 'date' : undefined}>
                  {weekdayShort[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => (
              <tr key={slot.n}>
                <th scope="row" className="slot">
                  {shortTime(slot.start)}
                  <span>{shortTime(slot.end)}</span>
                </th>
                {days.map((d) => {
                  const items = classes.filter((c) => c.weekday === d && slotOf(c.start) === slot.n)
                  return (
                    <td key={d} className={d === todayWeekday ? 'today' : undefined}>
                      {items.length === 0 ? (
                        <span className="free">Livre</span>
                      ) : (
                        items.map((c) => (
                          <div key={c.id} className="cell-class">
                            <strong>{c.subject}</strong>
                            {c.location && <span>{formatLocation(c.location)?.room}</span>}
                            {c.kind && <span className="kind">{c.kind}</span>}
                          </div>
                        ))
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* No celular a tabela vira uma lista por dia */}
      <div className="week-days">
        {days.map((d) => {
          const list = classesOn(classes, d)
          return (
            <div key={d}>
              <h3 className={`day-label${d === todayWeekday ? ' today' : ''}`}>
                {weekdayNames[d]}
                {d === todayWeekday ? ' · hoje' : ''}
              </h3>
              {list.length ? <ClassList classes={list} /> : <p className="subtle small day-empty">Sem aulas.</p>}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function ClassesPage() {
  const classes = useClasses()
  const sync = useClassesSync()
  const [now] = useState(() => new Date())
  const [editor, setEditor] = useState<{ n: number; rows: ClassItem[]; warnings: string[]; source: 'import' | 'edit' } | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const weekday = now.getDay()
  const today = classesOn(classes, weekday)
  const states = classStates(today, now)
  const upcoming = today.length ? null : nextClassDay(classes, now)

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setReadError(null)
    setReading(file.type === 'application/pdf' ? 'Lendo o PDF…' : 'Lendo a foto… isso leva alguns segundos.')
    try {
      const result = await readSchedule(file)
      setEditor({ n: Date.now(), rows: result.classes.map((c) => ({ ...c, id: uid() })), warnings: result.warnings, source: 'import' })
    } catch (e) {
      setReadError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.')
    } finally {
      setReading(null)
    }
  }

  const summary =
    classes.length === 0
      ? 'Importe sua grade para ver as aulas de cada dia.'
      : today.length
        ? `${today.length} ${today.length === 1 ? 'aula' : 'aulas'} hoje, a partir das ${shortTime(today[0].start)}.`
        : 'Sem aulas hoje.'

  return (
    <>
      <header className="page-header" data-enter>
        <div className="titles">
          <p className="muted small">Hoje é {formatLongDate(now).toLowerCase()}</p>
          <h1 className="page-title">Aulas</h1>
          <p className="muted">{summary}</p>
        </div>
        <div className="actions">
          {classes.length > 0 && !editor && (
            <button type="button" className="btn" onClick={() => setEditor({ n: Date.now(), rows: classes, warnings: [], source: 'edit' })}>
              <Icon name="pencil" size={16} />
              Editar grade
            </button>
          )}
          <label className={`btn primary file-btn${reading ? ' busy' : ''}`}>
            <Icon name="upload" size={16} />
            {reading ? 'Lendo…' : 'Importar grade'}
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              accept="application/pdf,image/*"
              onChange={(e) => void onFile(e)}
              disabled={Boolean(reading)}
            />
          </label>
        </div>
      </header>

      <div aria-live="polite">
        {reading && <p className="notice small">{reading}</p>}
        {readError && (
          <p className="alert" role="alert">
            {readError}
          </p>
        )}
      </div>

      {sync.status === 'error' && (
        <div className="alert alert-row" role="alert">
          <span>{sync.message}</span>
          <button type="button" className="btn" onClick={() => void syncClasses()}>
            Tentar novamente
          </button>
        </div>
      )}

      {editor ? (
        <Editor key={editor.n} initial={editor.rows} warnings={editor.warnings} source={editor.source} onClose={() => setEditor(null)} />
      ) : classes.length === 0 ? (
        <section className="card" aria-labelledby="vazio-t">
          <div className="empty">
            <strong id="vazio-t">Nenhuma grade cadastrada</strong>
            Envie o PDF da tela de horários do Sistema Alunos ou uma foto da grade. O Planner lê as matérias, os dias, os horários e
            as salas, e você confere antes de salvar.
            <button type="button" className="btn primary" onClick={() => fileRef.current?.click()} disabled={Boolean(reading)}>
              <Icon name="upload" size={16} />
              Importar grade
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="card" aria-labelledby="hoje-t">
            <div className="card-head">
              <h2 id="hoje-t" className="card-title">
                {today.length ? 'Hoje' : upcoming ? `Próximas aulas · ${weekdayNames[upcoming.date.getDay()].toLowerCase()}` : 'Hoje'}
              </h2>
            </div>
            {today.length ? (
              <ClassList classes={today} states={states} />
            ) : upcoming ? (
              <ClassList classes={upcoming.classes} />
            ) : (
              <p className="subtle small">Nenhuma aula na grade.</p>
            )}
          </section>

          <section className="card" aria-labelledby="semana-t">
            <h2 id="semana-t" className="card-title">
              Grade da semana
            </h2>
            <WeekTable classes={classes} todayWeekday={weekday} />
          </section>
        </>
      )}
    </>
  )
}
