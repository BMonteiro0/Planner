import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { Connect, Plugin } from 'vite'
import { parseSchedule, wordsToLines, type OcrWord, type ParsedClass } from './classes-parser.ts'
import { HttpError, readJson, readRaw, send } from './http.ts'

/**
 * API das aulas da faculdade. A grade fica em data/classes.json neste PC.
 *
 *   GET  /api/aulas        grade salva
 *   PUT  /api/aulas        substitui a grade inteira ({ classes })
 *   POST /api/aulas/ler    lê um PDF ou uma foto da grade e devolve as aulas encontradas (não salva)
 */

type ClassItem = ParsedClass & { id: string }
type Saved = { classes: ClassItem[]; updatedAt: string | null }

const maxUpload = 15 * 1024 * 1024
const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/

function text(value: unknown, max: number, required = false): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, 'Toda aula precisa do nome da matéria.')
    return undefined
  }
  if (typeof value !== 'string' || value.length > max) throw new HttpError(400, 'Campo de texto inválido.')
  return value.trim() || undefined
}

function validate(input: unknown): ClassItem {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Aula inválida.')
  const raw = input as Record<string, unknown>
  if (typeof raw.id !== 'string' || !/^[\w-]{1,100}$/.test(raw.id)) throw new HttpError(400, 'ID inválido.')
  if (typeof raw.weekday !== 'number' || !Number.isInteger(raw.weekday) || raw.weekday < 1 || raw.weekday > 6)
    throw new HttpError(400, 'Dia da semana inválido.')
  if (typeof raw.start !== 'string' || !timeRe.test(raw.start) || typeof raw.end !== 'string' || !timeRe.test(raw.end))
    throw new HttpError(400, 'Horário inválido.')
  if (raw.end <= raw.start) throw new HttpError(400, 'O fim da aula precisa ser depois do início.')
  return {
    id: raw.id,
    subject: text(raw.subject, 200, true)!,
    code: text(raw.code, 20),
    group: text(raw.group, 20),
    weekday: raw.weekday,
    start: raw.start,
    end: raw.end,
    location: text(raw.location, 200),
    kind: text(raw.kind, 40),
  }
}

function createStore(dataDir: string) {
  const file = join(dataDir, 'classes.json')
  let cache: Saved | null = null
  let queue: Promise<unknown> = Promise.resolve()

  async function load(): Promise<Saved> {
    if (cache) return cache
    try {
      const parsed = JSON.parse(await readFile(file, 'utf8')) as Partial<Saved>
      cache = { classes: Array.isArray(parsed.classes) ? parsed.classes : [], updatedAt: parsed.updatedAt ?? null }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      cache = { classes: [], updatedAt: null }
    }
    return cache
  }

  async function save(classes: ClassItem[]): Promise<Saved> {
    await mkdir(dataDir, { recursive: true })
    const next: Saved = { classes, updatedAt: new Date().toISOString() }
    try {
      await rename(file, join(dataDir, 'classes.backup.json'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    const temp = `${file}.tmp`
    await writeFile(temp, JSON.stringify({ version: 1, ...next }, null, 2), 'utf8')
    await rename(temp, file)
    cache = next
    return next
  }

  return {
    load,
    replace(classes: ClassItem[]): Promise<Saved> {
      const run = queue.then(() => save(classes))
      queue = run.catch(() => undefined)
      return run
    },
  }
}

async function pdfLines(data: Buffer): Promise<string[]> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = getDocument({ data: new Uint8Array(data) })
  const doc = await task.promise
  const lines: string[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent()
    for (const item of content.items) if ('str' in item && item.str.trim()) lines.push(item.str)
  }
  await task.destroy()
  return lines
}

async function imageLines(data: Buffer, langPath: string): Promise<string[]> {
  const { createWorker } = await import('tesseract.js')
  // Tudo local: o idioma vem de node_modules/@tesseract.js-data/por, nada é baixado da internet.
  const worker = await createWorker('por', 1, { langPath, gzip: true, cacheMethod: 'none' })
  try {
    const { data: result } = await worker.recognize(data, {}, { blocks: true })
    const words: OcrWord[] = []
    for (const block of result.blocks ?? [])
      for (const paragraph of block.paragraphs)
        for (const line of paragraph.lines)
          for (const word of line.words) if (word.confidence > 20) words.push({ text: word.text, ...word.bbox })
    return wordsToLines(words)
  } finally {
    await worker.terminate()
  }
}

export function classesApi(): Plugin {
  let store: ReturnType<typeof createStore>
  let langPath: string

  const handler: Connect.NextHandleFunction = (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/aulas')) return next()
    const rest = url.pathname.slice('/api/aulas'.length).replace(/\/$/, '')
    const method = req.method ?? 'GET'

    const handle = async () => {
      if (rest === '') {
        if (method === 'GET') return send(res, 200, await store.load())
        if (method === 'PUT') {
          const body = (await readJson(req)) as { classes?: unknown }
          if (!Array.isArray(body?.classes) || body.classes.length > 200) throw new HttpError(400, 'Lista de aulas inválida.')
          return send(res, 200, await store.replace(body.classes.map(validate)))
        }
        throw new HttpError(405, 'Método não permitido.')
      }
      if (rest === '/ler') {
        if (method !== 'POST') throw new HttpError(405, 'Método não permitido.')
        const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
        const data = await readRaw(req, maxUpload)
        if (data.length === 0) throw new HttpError(400, 'Nenhum arquivo enviado.')

        let lines: string[]
        if (type === 'application/pdf') {
          lines = await pdfLines(data)
          if (lines.join('').length < 20)
            throw new HttpError(422, 'Esse PDF não tem texto (é uma imagem). Envie um print ou uma foto da grade.')
        } else if (type.startsWith('image/')) {
          lines = await imageLines(data, langPath)
        } else {
          throw new HttpError(415, 'Envie um PDF ou uma imagem (JPG, PNG ou WebP).')
        }

        const result = parseSchedule(lines)
        if (result.classes.length === 0)
          throw new HttpError(422, 'Não encontrei aulas nesse arquivo. Confira se é a tela de horários do Sistema Alunos.')
        return send(res, 200, result)
      }
      throw new HttpError(404, 'Endereço não encontrado.')
    }

    handle().catch((error: unknown) => {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message })
      console.error('[planner] erro na API de aulas', error)
      send(res, 500, { error: 'Não foi possível processar o pedido no servidor.' })
    })
  }

  return {
    name: 'planner-classes-api',
    configResolved(config) {
      store = createStore(resolve(config.root, process.env.PLANNER_DATA_DIR ?? 'data'))
      langPath = resolve(config.root, 'node_modules/@tesseract.js-data/por/4.0.0_best_int')
    },
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
