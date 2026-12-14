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

// Os cursos ficam salvos neste navegador. Trocar por uma API depois só exige mudar este arquivo.
const storageKey = 'planner.courses.v1'
const listeners = new Set<() => void>()
let courses: Course[] = load()

function load(): Course[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as unknown
    return Array.isArray(parsed) ? (parsed as Course[]) : []
  } catch {
    return []
  }
}

function commit(next: Course[]) {
  courses = next
  localStorage.setItem(storageKey, JSON.stringify(next))
  listeners.forEach((listener) => listener())
}

window.addEventListener('storage', (event) => {
  if (event.key !== storageKey) return
  courses = load()
  listeners.forEach((listener) => listener())
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCourses(): Course[] {
  return useSyncExternalStore(subscribe, () => courses)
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
  commit([course, ...courses])
}

export function updateCourse(id: string, change: Partial<Pick<Course, 'status' | 'progress' | 'title'>>) {
  commit(
    courses.map((course) => {
      if (course.id !== id) return course
      const next = { ...course, ...change, updatedAt: new Date().toISOString() }
      next.progress = clamp(next.progress)
      // Chegar a 100% conclui o curso; marcar como concluído completa o progresso.
      if (change.progress !== undefined && next.progress === 100) next.status = 'done'
      if (change.progress !== undefined && next.progress < 100 && course.status === 'done') next.status = 'doing'
      if (change.status === 'done') next.progress = 100
      return next
    }),
  )
}

export function removeCourse(id: string) {
  commit(courses.filter((course) => course.id !== id))
}
