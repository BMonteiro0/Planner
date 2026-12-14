import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join, resolve } from 'node:path'
import type { Connect, Plugin } from 'vite'

/**
 * API dos cursos, servida pelo próprio Vite (npm run dev e npm start).
 * Os dados ficam em data/courses.json neste PC, então PC e celular (via Tailscale) veem a mesma lista.
 *
 *   GET    /api/courses           lista
 *   PUT    /api/courses/:id       cria ou atualiza um curso
 *   DELETE /api/courses/:id       remove
 *   POST   /api/courses/import    importa uma lista (só quando o servidor está vazio)
 */

type CourseStatus = 'doing' | 'wishlist' | 'done'
type Course = {
  id: string
  title: string
  platform?: string
  url?: string
  status: CourseStatus
  progress: number
  createdAt: string
  updatedAt: string
}

const statuses: CourseStatus[] = ['doing', 'wishlist', 'done']
const maxBody = 1024 * 1024

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function optionalText(value: unknown, max: number): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || value.length > max) throw new HttpError(400, 'Campo de texto inválido.')
  return value
}

function validate(input: unknown, id?: string): Course {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Curso inválido.')
  const raw = input as Record<string, unknown>
  const courseId = id ?? raw.id
  if (typeof courseId !== 'string' || !/^[\w-]{1,100}$/.test(courseId)) throw new HttpError(400, 'ID inválido.')
  if (typeof raw.title !== 'string' || !raw.title.trim() || raw.title.length > 200) throw new HttpError(400, 'Nome inválido.')
  if (!statuses.includes(raw.status as CourseStatus)) throw new HttpError(400, 'Situação inválida.')
  if (typeof raw.progress !== 'number' || !Number.isFinite(raw.progress)) throw new HttpError(400, 'Progresso inválido.')
  const url = optionalText(raw.url, 2000)
  if (url && !/^https?:\/\//i.test(url)) throw new HttpError(400, 'Link inválido.')
  const now = new Date().toISOString()
  return {
    id: courseId,
    title: raw.title.trim(),
    platform: optionalText(raw.platform, 200),
    url,
    status: raw.status as CourseStatus,
    progress: Math.min(100, Math.max(0, Math.round(raw.progress))),
    createdAt: optionalText(raw.createdAt, 40) ?? now,
    updatedAt: optionalText(raw.updatedAt, 40) ?? now,
  }
}

function createStore(dataDir: string) {
  const file = join(dataDir, 'courses.json')
  let cache: Course[] | null = null
  let queue: Promise<unknown> = Promise.resolve()

  async function load(): Promise<Course[]> {
    if (cache) return cache
    try {
      const parsed = JSON.parse(await readFile(file, 'utf8')) as { courses?: unknown }
      cache = Array.isArray(parsed.courses) ? (parsed.courses as Course[]) : []
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      cache = []
    }
    return cache
  }

  async function save(courses: Course[]) {
    await mkdir(dataDir, { recursive: true })
    const body = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), courses }, null, 2)
    // Guarda a versão anterior e grava de forma atômica (arquivo temporário + rename).
    try {
      await rename(file, join(dataDir, 'courses.backup.json'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    const temp = `${file}.tmp`
    await writeFile(temp, body, 'utf8')
    await rename(temp, file)
    cache = courses
  }

  /** Escritas em fila: duas requisições ao mesmo tempo nunca sobrescrevem uma à outra. */
  function mutate<T>(change: (courses: Course[]) => { next: Course[]; result: T }): Promise<T> {
    const run = queue.then(async () => {
      const { next, result } = change(await load())
      await save(next)
      return result
    })
    queue = run.catch(() => undefined)
    return run
  }

  return {
    list: load,
    upsert: (course: Course) =>
      mutate((courses) => {
        const exists = courses.some((c) => c.id === course.id)
        return { next: exists ? courses.map((c) => (c.id === course.id ? course : c)) : [course, ...courses], result: course }
      }),
    remove: (id: string) => mutate((courses) => ({ next: courses.filter((c) => c.id !== id), result: null })),
    importAll: (incoming: Course[]) =>
      mutate((courses) => {
        if (courses.length > 0) return { next: courses, result: courses }
        return { next: incoming, result: incoming }
      }),
  }
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolveBody, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > maxBody) {
        reject(new HttpError(413, 'Requisição grande demais.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolveBody(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null)
      } catch {
        reject(new HttpError(400, 'JSON inválido.'))
      }
    })
    req.on('error', reject)
  })
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

export function coursesApi(): Plugin {
  let store: ReturnType<typeof createStore>

  const handler: Connect.NextHandleFunction = (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/courses')) return next()
    const rest = url.pathname.slice('/api/courses'.length)
    const method = req.method ?? 'GET'

    const handle = async () => {
      if (rest === '' || rest === '/') {
        if (method === 'GET') return send(res, 200, { courses: await store.list() })
        throw new HttpError(405, 'Método não permitido.')
      }
      if (rest === '/import') {
        if (method !== 'POST') throw new HttpError(405, 'Método não permitido.')
        const body = (await readBody(req)) as { courses?: unknown }
        if (!Array.isArray(body?.courses) || body.courses.length > 1000) throw new HttpError(400, 'Lista inválida.')
        return send(res, 200, { courses: await store.importAll(body.courses.map((c) => validate(c))) })
      }
      const id = decodeURIComponent(rest.slice(1))
      if (method === 'PUT') return send(res, 200, { course: await store.upsert(validate(await readBody(req), id)) })
      if (method === 'DELETE') {
        await store.remove(id)
        return send(res, 200, { ok: true })
      }
      throw new HttpError(405, 'Método não permitido.')
    }

    handle().catch((error: unknown) => {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message })
      console.error('[planner] erro na API de cursos', error)
      send(res, 500, { error: 'Erro ao salvar no servidor.' })
    })
  }

  return {
    name: 'planner-courses-api',
    configResolved(config) {
      store = createStore(resolve(config.root, process.env.PLANNER_DATA_DIR ?? 'data'))
    },
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
