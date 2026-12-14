import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import {
  addCourse,
  removeCourse,
  statusLabels,
  updateCourse,
  syncCourses,
  useCourses,
  useCoursesSync,
  type Course,
  type CourseStatus,
} from '../features/courses/store'

const tabs: CourseStatus[] = ['doing', 'wishlist', 'done']

function isTab(value: string | null): value is CourseStatus {
  return tabs.includes(value as CourseStatus)
}

function NewCourseForm({ defaultStatus, autoFocus, onDone }: { defaultStatus: CourseStatus; autoFocus: boolean; onDone(status: CourseStatus): void }) {
  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState('')
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<CourseStatus>(defaultStatus)
  const [error, setError] = useState<string | null>(null)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (autoFocus) titleRef.current?.focus()
  }, [autoFocus])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Dê um nome ao curso.')
      titleRef.current?.focus()
      return
    }
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) {
      setError('O link precisa começar com http:// ou https://')
      return
    }
    addCourse({ title, platform, url, status })
    setTitle('')
    setPlatform('')
    setUrl('')
    setError(null)
    onDone(status)
    titleRef.current?.focus()
  }

  return (
    <section className="card" aria-labelledby="novo-t">
      <h2 id="novo-t" className="card-title">
        Novo curso
      </h2>
      <form className="form-grid" onSubmit={submit} noValidate>
        <label className="field">
          Nome do curso
          <input
            ref={titleRef}
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={error === 'Dê um nome ao curso.'}
            placeholder="Ex.: React avançado"
          />
        </label>
        <label className="field">
          Plataforma (opcional)
          <input className="input" value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="Ex.: Alura, Udemy" />
        </label>
        <label className="field">
          Link (opcional)
          <input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        </label>
        <label className="field">
          Situação
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as CourseStatus)}>
            {tabs.map((tab) => (
              <option key={tab} value={tab}>
                {statusLabels[tab]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn primary">
          <Icon name="plus" size={16} />
          Adicionar
        </button>
      </form>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function CourseCard({ course }: { course: Course }) {
  return (
    <li className="card course-card">
      <div className="course-head">
        <div>
          <h3>{course.title}</h3>
          {course.platform && <p className="small subtle">{course.platform}</p>}
        </div>
        <span className="mono muted small">{course.progress}%</span>
      </div>

      {course.status === 'wishlist' ? (
        <p className="small muted">Na sua lista para fazer.</p>
      ) : (
        <label className="controls small muted">
          <span className="sr-only">Progresso de {course.title}</span>
          <input
            type="range"
            className="range"
            min={0}
            max={100}
            step={5}
            value={course.progress}
            onChange={(e) => updateCourse(course.id, { progress: Number(e.target.value) })}
          />
        </label>
      )}

      <div className="controls">
        {course.status === 'wishlist' && (
          <button type="button" className="btn primary" onClick={() => updateCourse(course.id, { status: 'doing' })}>
            Começar
          </button>
        )}
        {course.status === 'doing' && (
          <button type="button" className="btn" onClick={() => updateCourse(course.id, { status: 'done' })}>
            Concluir
          </button>
        )}
        {course.status === 'done' && (
          <button type="button" className="btn" onClick={() => updateCourse(course.id, { status: 'doing', progress: 95 })}>
            Reabrir
          </button>
        )}
        {course.url && (
          <a href={course.url} target="_blank" rel="noreferrer" className="btn">
            Abrir curso
            <Icon name="external" size={14} />
          </a>
        )}
        <button
          type="button"
          className="btn icon danger"
          aria-label={`Remover ${course.title}`}
          onClick={() => {
            if (window.confirm(`Remover "${course.title}"? Essa ação não pode ser desfeita.`)) removeCourse(course.id)
          }}
          style={{ marginLeft: 'auto' }}
        >
          <Icon name="trash" size={16} />
        </button>
      </div>
    </li>
  )
}

export function CoursesPage() {
  const courses = useCourses()
  const sync = useCoursesSync()
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('aba')
  const active: CourseStatus = isTab(tabParam) ? tabParam : 'doing'
  const focusForm = params.get('novo') === '1'

  const select = (tab: CourseStatus) => setParams({ aba: tab }, { replace: true })
  const visible = courses.filter((c) => c.status === active)

  return (
    <>
      <header className="page-header">
        <div className="titles">
          <p className="muted small">
            {courses.length} {courses.length === 1 ? 'curso cadastrado' : 'cursos cadastrados'}
            {sync.status === 'ok' && ' · salvos no PC'}
            {sync.status === 'loading' && ' · sincronizando…'}
          </p>
          <h1 className="page-title">Cursos</h1>
        </div>
      </header>

      {sync.status === 'error' && (
        <div className="alert" role="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <span style={{ flex: '1 1 240px' }}>{sync.message}</span>
          <button type="button" className="btn" onClick={() => void syncCourses()}>
            Tentar novamente
          </button>
        </div>
      )}

      <NewCourseForm key={active} defaultStatus={active === 'done' ? 'doing' : active} autoFocus={focusForm} onDone={select} />

      <div>
        <div className="tabs" role="tablist" aria-label="Situação dos cursos">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`tab-${tab}`}
              aria-selected={tab === active}
              aria-controls="painel-cursos"
              className="tab"
              onClick={() => select(tab)}
            >
              {statusLabels[tab]}
              <span className="count">{courses.filter((c) => c.status === tab).length}</span>
            </button>
          ))}
        </div>
      </div>

      <div id="painel-cursos" role="tabpanel" aria-labelledby={`tab-${active}`}>
        {visible.length === 0 ? (
          <div className="empty">
            <strong>
              {active === 'doing' ? 'Nenhum curso em andamento' : active === 'wishlist' ? 'Sua lista está vazia' : 'Nenhum curso concluído ainda'}
            </strong>
            {active === 'done' ? 'Os cursos aparecem aqui quando chegam a 100%.' : 'Use o formulário acima para adicionar.'}
          </div>
        ) : (
          <ul className="course-list">
            {visible.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
