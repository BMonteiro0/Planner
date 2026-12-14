import { useSyncExternalStore } from 'react'

export type CourseStatus = 'doing' | 'wishlist' | 'done'

export type Course = {
  id: string
  title: string
  platform?: string
  url?: string
  status: CourseStatus
  /** 0 a 100 */
  progress: number
  createdAt: string
  updatedAt: string
}

export const statusLabels: Record<CourseStatus, string> = {
  doing: 'Em andamento',
  wishlist: 'Quero fazer',
  done: 'Concluídos',
}

export type SyncState = { status: 'loading' | 'ok' | 'error'; message?: string }

/*
 * Os cursos ficam no servidor deste PC (data/courses.json, via /api/courses), então o PC e o
 * celular veem a mesma lista. O localStorage guarda só uma cópia para a tela abrir na hora.
 */
const api = '/api/courses'
const cacheKey = 'planner.courses.cache.v2'
const legacyKey = 'planner.courses.v1' // versão antiga, salva só no navegador
const saveDelay = 400

type Snapshot = { courses: Course[]; sync: SyncState }

const listeners = new Set<() => void>()
let snapshot: Snapshot = { courses: readLocal(cacheKey), sync: { status: 'loading' } }
const pendingSaves = new Map<string, number>()
/** Aumenta a cada alteração local: uma recarga que começou antes dela é descartada. */
let localEdits = 0

function readLocal(key: string): Course[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown
    return Array.isArray(parsed) ? (parsed as Course[]) : []
  } catch {
    return []
  }
}

function editLocal(courses: Course[]) {
  localEdits++
  emit({ courses })
}

function emit(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next }
  if (next.courses) localStorage.setItem(cacheKey, JSON.stringify(next.courses))
  listeners.forEach((listener) => listener())
}

function fail(error: unknown) {
  const offline = error instanceof TypeError
  emit({
    sync: {
      status: 'error',
      message: offline
        ? 'Sem conexão com o Planner no PC. As alterações podem não ter sido salvas.'
        : error instanceof Error
          ? error.message
          : 'Não foi possível salvar no servidor.',
    },
  })
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  const body = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(body.error ?? `O servidor respondeu ${response.status}.`)
  return body
}

/** Busca a lista do servidor. Na primeira vez, leva os cursos salvos só no navegador para o servidor. */
export async function syncCourses() {
  if (pendingSaves.size > 0) return // espera as alterações locais chegarem antes de recarregar
  const editsAtStart = localEdits
  try {
    let { courses } = await request<{ courses: Course[] }>('')
    const legacy = readLocal(legacyKey)
    if (legacy.length > 0) {
      if (courses.length === 0) {
        ;({ courses } = await request<{ courses: Course[] }>('/import', {
          method: 'POST',
          body: JSON.stringify({ courses: legacy }),
        }))
      }
      localStorage.removeItem(legacyKey)
    }
    if (localEdits !== editsAtStart || pendingSaves.size > 0) return // houve alteração no meio do caminho
    emit({ courses, sync: { status: 'ok' } })
  } catch (error) {
    fail(error)
  }
}

function persist(course: Course, immediate = false) {
  window.clearTimeout(pendingSaves.get(course.id))
  const run = () => {
    request(`/${encodeURIComponent(course.id)}`, { method: 'PUT', body: JSON.stringify(course) })
      .then(() => {
        if (pendingSaves.get(course.id) === timer) pendingSaves.delete(course.id)
        if (snapshot.sync.status !== 'ok') emit({ sync: { status: 'ok' } })
      })
      .catch((error: unknown) => {
        pendingSaves.delete(course.id)
        fail(error)
      })
  }
  // O controle deslizante dispara várias mudanças seguidas: envia só a última.
  const timer = window.setTimeout(run, immediate ? 0 : saveDelay)
  pendingSaves.set(course.id, timer)
}

// Recarrega ao voltar para a aba ou app (por exemplo, depois de editar no celular).
if (typeof window !== 'undefined') {
  window.addEventListener('focus', () => void syncCourses())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncCourses()
  })
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void syncCourses()
  }, 60_000)
  void syncCourses()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCourses(): Course[] {
  return useSyncExternalStore(subscribe, () => snapshot.courses)
}

export function useCoursesSync(): SyncState {
  return useSyncExternalStore(subscribe, () => snapshot.sync)
}

function clamp(progress: number): number {
  return Math.min(100, Math.max(0, Math.round(progress)))
}

export function addCourse(input: { title: string; platform?: string; url?: string; status: CourseStatus }) {
  const now = new Date().toISOString()
  const course: Course = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    platform: input.platform?.trim() || undefined,
    url: input.url?.trim() || undefined,
    status: input.status,
    progress: input.status === 'done' ? 100 : 0,
    createdAt: now,
    updatedAt: now,
  }
  editLocal([course, ...snapshot.courses])
  persist(course, true)
}

export function updateCourse(id: string, change: Partial<Pick<Course, 'status' | 'progress' | 'title'>>) {
  const current = snapshot.courses.find((course) => course.id === id)
  if (!current) return
  const next = { ...current, ...change, updatedAt: new Date().toISOString() }
  next.progress = clamp(next.progress)
  // Chegar a 100% conclui o curso; marcar como concluído completa o progresso.
  if (change.progress !== undefined && next.progress === 100) next.status = 'done'
  if (change.progress !== undefined && next.progress < 100 && current.status === 'done') next.status = 'doing'
  if (change.status === 'done') next.progress = 100
  editLocal(snapshot.courses.map((course) => (course.id === id ? next : course)))
  persist(next, change.progress === undefined)
}

export function removeCourse(id: string) {
  window.clearTimeout(pendingSaves.get(id))
  pendingSaves.delete(id)
  editLocal(snapshot.courses.filter((course) => course.id !== id))
  request(`/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(fail)
}
