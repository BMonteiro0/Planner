/**
 * Lê o texto de uma grade de horários (PDF do Sistema Alunos da PUC Goiás ou foto/print dela)
 * e devolve as aulas. Cada matéria aparece como:
 *
 *   NOME DA MATÉRIA            (uma ou mais linhas)
 *   CMP1057 (A013)             código e turma
 *   TER                        dia
 *   9:00 às 10:30              horário
 *   Local: CAMPUS I A-02 BL-D SL-101
 *   (PRELECAO)                 tipo
 *
 * Funciona com o texto em qualquer ordem de quebra de linha; o que não for reconhecido vira aviso.
 */

export type ParsedClass = {
  subject: string
  code?: string
  group?: string
  weekday: number // 1 = segunda … 6 = sábado
  start: string // "07:15"
  end: string
  location?: string
  kind?: string
}

const weekdays: Record<string, number> = { SEG: 1, TER: 2, QUA: 3, QUI: 4, SEX: 5, SAB: 6 }
const kinds: Record<string, string> = {
  PRELECAO: 'Preleção',
  LABORATORIO: 'Laboratório',
  PRATICA: 'Prática',
  TEORICA: 'Teórica',
  ESTAGIO: 'Estágio',
}
const lowerWords = new Set(['a', 'o', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'para', 'com', 'ao', 'aos'])

/** Remove acentos e passa para maiúsculas, para comparar palavras lidas por OCR. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
}

function pad(hour: string, minute: string): string {
  return `${hour.padStart(2, '0')}:${minute}`
}

/** "GEOMETRIA ANALÍTICA E CÁLCULO VETORIAL" → "Geometria Analítica e Cálculo Vetorial" */
export function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => {
      if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/.test(word)) return word.toUpperCase()
      if (i > 0 && lowerWords.has(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}

/** Junta "CAMPUS I A-" + "02 BL-D SL-101" e corrige espaços deixados pela quebra de linha. */
export function normalizeLocation(text: string): string {
  return text
    .replace(/^local\s*:?\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\b5L\b/g, 'SL') // OCR costuma ler o "S" de SL como 5
    .replace(/\b(A|BL|SL)\s*-\s*/gi, (_, prefix: string) => `${prefix.toUpperCase()}-`)
    .replace(/\bA-?(\d)/g, 'A-$1')
    .trim()
}

export type OcrWord = { text: string; x0: number; y0: number; x1: number; y1: number }

/**
 * O OCR lê a imagem linha a linha de ponta a ponta, misturando as colunas da grade.
 * Aqui as palavras são separadas em colunas (pelos vãos verticais sem texto) e depois
 * remontadas em linhas dentro de cada coluna, da esquerda para a direita.
 */
export function wordsToLines(words: OcrWord[]): string[] {
  const list = words.filter((w) => w.text.trim() && w.x1 > w.x0 && w.y1 > w.y0)
  if (list.length === 0) return []
  const width = Math.ceil(Math.max(...list.map((w) => w.x1))) + 1
  const coverage = new Array<number>(width).fill(0)
  for (const w of list) for (let x = Math.floor(w.x0); x < Math.ceil(w.x1); x++) coverage[x]++

  // Um vão é uma faixa onde quase nenhuma palavra passa (cabeçalho e rodapé podem cruzar).
  const busiest = Math.max(...coverage)
  const limit = Math.max(1, Math.round(busiest * 0.06))
  const minGap = Math.max(8, Math.round(width * 0.012))
  const columns: [number, number][] = []
  let start = -1
  let gap = 0
  for (let x = 0; x <= width; x++) {
    const filled = x < width && coverage[x] > limit
    if (filled) {
      if (start < 0) start = x
      gap = 0
    } else if (start >= 0 && ++gap >= minGap) {
      columns.push([start, x - gap])
      start = -1
      gap = 0
    }
  }
  if (start >= 0) columns.push([start, width])

  const columnOf = (w: OcrWord) => {
    const center = (w.x0 + w.x1) / 2
    let best = 0
    columns.forEach(([a, b], i) => {
      const [ba, bb] = columns[best]
      const dist = center < a ? a - center : center > b ? center - b : 0
      const bestDist = center < ba ? ba - center : center > bb ? center - bb : 0
      if (dist < bestDist) best = i
    })
    return best
  }

  const lines: string[] = []
  columns.forEach((_, i) => {
    const inColumn = list.filter((w) => columnOf(w) === i).sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1))
    let row: OcrWord[] = []
    const flush = () => {
      if (row.length) lines.push(row.sort((a, b) => a.x0 - b.x0).map((w) => w.text).join(' '))
      row = []
    }
    for (const w of inColumn) {
      const last = row[row.length - 1]
      const center = (w.y0 + w.y1) / 2
      if (last && Math.abs(center - (last.y0 + last.y1) / 2) > Math.max(w.y1 - w.y0, last.y1 - last.y0) * 0.6) flush()
      row.push(w)
    }
    flush()
  })
  return lines
}

// Código da matéria e turma: "CMP1057 (A013)". A turma pode faltar quando o OCR perde os parênteses.
const codeRe = /^([A-Z]{2,4}\s?\d{3,5})(?:\s*\(\s*([A-Z0-9]{1,8})\s*\)?)?$/
// "9:00 às 10:30", tolerando sujeira curta do OCR entre o início e o "às".
const timeRe = /(\d{1,2})\s*[:h.]\s*(\d{2})\D{0,8}?(?:(?<![A-Za-zÀ-ú])(?:[aàá]s?|até)(?![A-Za-zÀ-ú])|[-–])\s*(\d{1,2})\s*[:h.]\s*(\d{2})/i
const kindRe = /^\(?\s*([A-Za-zÀ-ú]+)\s*\)?$/

export function parseSchedule(rawLines: string[]): { classes: ParsedClass[]; warnings: string[] } {
  const lines = rawLines
    .map((l) =>
      l
        .replace(/\s+/g, ' ')
        .replace(/(^|\s)\|(?=\s|$)/g, '$1I') // OCR lê o "I" isolado (Campus I, Computadores I) como "|"
        .trim(),
    )
    .filter(Boolean)
  const classes: ParsedClass[] = []
  const warnings: string[] = []

  let nameBuffer: string[] = []
  let subject: { name: string; code?: string; group?: string } | null = null
  let day: number | null = null
  let current: ParsedClass | null = null
  let readingLocation = false

  const close = () => {
    if (current) {
      if (current.location) current.location = normalizeLocation(current.location)
      classes.push(current)
    }
    current = null
    readingLocation = false
  }

  for (const line of lines) {
    const p = plain(line)

    const code = codeRe.exec(p)
    if (code) {
      close()
      subject = { name: titleCase(nameBuffer.join(' ')), code: code[1].replace(/\s/g, ''), group: code[2] }
      if (!subject.name) warnings.push(`Não achei o nome da matéria ${subject.code}.`)
      nameBuffer = []
      day = null
      continue
    }

    const dayWord = p.replace(/[^A-Z]/g, '')
    if (dayWord in weekdays && p.length <= 6) {
      close()
      day = weekdays[dayWord]
      nameBuffer = []
      continue
    }

    const time = timeRe.exec(line)
    if (time) {
      close()
      if (subject && day) {
        current = {
          subject: subject.name,
          code: subject.code,
          group: subject.group,
          weekday: day,
          start: pad(time[1], time[2]),
          end: pad(time[3], time[4]),
        }
      } else {
        warnings.push(`Horário "${line}" sem matéria ou dia antes dele.`)
      }
      nameBuffer = []
      continue
    }

    if (current && /^LOCAL\b/.test(p)) {
      current.location = line
      readingLocation = true
      continue
    }

    const kind = kindRe.exec(p)
    if (current && kind && kinds[kind[1]]) {
      current.kind = kinds[kind[1]]
      readingLocation = false
      continue
    }

    if (current && readingLocation && /\b(BL|SL|A-?\d)/.test(p)) {
      current.location = `${current.location} ${line}`
      continue
    }

    // Texto em maiúsculas que não é nada acima: provavelmente o nome da próxima matéria.
    if (/^[A-ZÀ-Ú0-9 ,.\-/&]+$/.test(line) && /[A-ZÀ-Ú]{3}/.test(line)) {
      readingLocation = false
      nameBuffer.push(line)
    } else {
      // Linha comum (cabeçalho, nome do aluno com matrícula, rodapé): não faz parte do nome.
      nameBuffer = []
    }
  }
  close()

  // A mesma aula lida duas vezes (por exemplo, repetida no rodapé) entra uma vez só.
  const seen = new Set<string>()
  const unique = classes.filter((c) => {
    const key = `${c.weekday}|${c.start}|${c.subject}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return { classes: unique, warnings }
}
