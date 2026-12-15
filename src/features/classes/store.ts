import { useSyncExternalStore } from 'react'
import type { ClassItem } from './schedule'

/*
 * A grade fica no servidor deste PC (data/classes.json, via /api/aulas), então o PC e o celular
 * veem a mesma. O localStorage guarda uma cópia para a tela abrir na hora.
 */
const api = '/api/aulas'
const cacheKey = 'planner.classes.cache.v1'

export type ClassesSync = { status: 'loading' | 'ok' | 'error'; message?: string }
type Snapshot = { classes: ClassItem[]; sync: ClassesSync }

const listeners = new Set<() => void>()
let snapshot: Snapshot = { classes: readCache(), sync: { status: 'loading' } }
let saving = false

function readCache(): ClassItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(cacheKey) ?? '[]') as unknown
    return Array.isArray(parsed) ? (parsed as ClassItem[]) : []
  } catch {
    return []
  }
}

function emit(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next }
  if (next.classes) localStorage.setItem(cacheKey, JSON.stringify(next.classes))
  listeners.forEach((listener) => listener())
}

function message(error: unknown): string {
  if (error instanceof TypeError) return 'Sem conexão com o Planner no PC.'
  return error instanceof Error ? error.message : 'Algo deu errado no servidor.'
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(body.error ?? `O servidor respondeu ${response.status}.`)
  return body
}

export async function syncClasses() {
  if (saving) return
  try {
    const { classes } = await parse<{ classes: ClassItem[] }>(await fetch(api))
    if (!saving) emit({ classes, sync: { status: 'ok' } })
  } catch (error) {
    emit({ sync: { status: 'error', message: message(error) } })
  }
}

/** Substitui a grade inteira. Lança erro com mensagem para a tela se o servidor recusar. */
export async function saveClasses(classes: ClassItem[]) {
  saving = true
  try {
    const saved = await parse<{ classes: ClassItem[] }>(
      await fetch(api, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ classes }) }),
    )
    emit({ classes: saved.classes, sync: { status: 'ok' } })
  } catch (error) {
    throw new Error(message(error), { cause: error })
  } finally {
    saving = false
  }
}

export type ReadResult = { classes: Omit<ClassItem, 'id'>[]; warnings: string[] }

/** Fotos grandes são reduzidas antes de enviar: o OCR fica mais rápido e o resultado é o mesmo. */
async function shrinkImage(file: File, maxSide = 2400): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size < 4 * 1024 * 1024) return file
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.92))
}

/** Envia um PDF ou foto da grade para o PC ler. Não salva nada. */
export async function readSchedule(file: File): Promise<ReadResult> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf && !file.type.startsWith('image/')) throw new Error('Envie um PDF ou uma imagem (JPG, PNG ou WebP).')
  const body = isPdf ? file : await shrinkImage(file)
  try {
    return await parse<ReadResult>(
      await fetch(`${api}/ler`, { method: 'POST', headers: { 'Content-Type': isPdf ? 'application/pdf' : body.type || 'image/jpeg' }, body }),
    )
  } catch (error) {
    throw new Error(message(error), { cause: error })
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('focus', () => void syncClasses())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncClasses()
  })
  void syncClasses()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useClasses(): ClassItem[] {
  return useSyncExternalStore(subscribe, () => snapshot.classes)
}

export function useClassesSync(): ClassesSync {
  return useSyncExternalStore(subscribe, () => snapshot.sync)
}
