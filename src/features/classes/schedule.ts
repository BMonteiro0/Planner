/** Aula da grade da faculdade, como salva em data/classes.json. */
export type ClassItem = {
  id: string
  subject: string
  code?: string
  group?: string
  /** 1 = segunda … 6 = sábado */
  weekday: number
  /** "07:15" */
  start: string
  end: string
  /** Como vem do Sistema Alunos: "CAMPUS I A-02 BL-D SL-101" */
  location?: string
  /** "Preleção", "Laboratório"… */
  kind?: string
}

/** Os três horários de aula do dia. */
export const slots = [
  { n: 1, start: '07:15', end: '08:45' },
  { n: 2, start: '09:00', end: '10:30' },
  { n: 3, start: '10:45', end: '12:15' },
] as const

export const weekdayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const weekdayShort = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

export function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** Horário (1, 2 ou 3) mais próximo do início da aula. */
export function slotOf(start: string): number {
  const t = minutes(start)
  return slots.reduce((best, s) => (Math.abs(minutes(s.start) - t) < Math.abs(minutes(best.start) - t) ? s : best)).n
}

export function byTime(a: ClassItem, b: ClassItem): number {
  return a.weekday - b.weekday || minutes(a.start) - minutes(b.start)
}

export function classesOn(classes: ClassItem[], weekday: number): ClassItem[] {
  return classes.filter((c) => c.weekday === weekday).sort(byTime)
}

/** "7:15" para leitura; os dados guardam "07:15". */
export function shortTime(time: string): string {
  return time.replace(/^0/, '')
}

/**
 * "CAMPUS I A-02 BL-D SL-101" → { room: "Bloco D · Sala 101", campus: "Campus I · Área 02" }.
 * O que vier fora desse formato aparece como está.
 */
export function formatLocation(location?: string): { room: string; campus?: string } | null {
  if (!location) return null
  const up = location.toUpperCase()
  const campus = /CAMPUS\s+([IVX]+|\d+)/.exec(up)?.[1]
  const area = /\bA-?\s?(\d{1,2})\b/.exec(up)?.[1]
  const block = /\bBL-?\s?([A-Z0-9]+)/.exec(up)?.[1]
  const room = /\bSL-?\s?([A-Z0-9]+)/.exec(up)?.[1]
  if (!block && !room) return { room: location }
  return {
    room: [block && `Bloco ${block}`, room && `Sala ${room}`].filter(Boolean).join(' · '),
    campus: [campus && `Campus ${campus}`, area && `Área ${area.padStart(2, '0')}`].filter(Boolean).join(' · ') || undefined,
  }
}

export type ClassState = 'past' | 'now' | 'next' | 'later'

/** Situação de cada aula de hoje em relação ao horário atual. */
export function classStates(today: ClassItem[], now: Date): Map<string, ClassState> {
  const t = now.getHours() * 60 + now.getMinutes()
  const states = new Map<string, ClassState>()
  let nextMarked = false
  for (const c of today) {
    if (minutes(c.end) <= t) states.set(c.id, 'past')
    else if (minutes(c.start) <= t) states.set(c.id, 'now')
    else if (!nextMarked) {
      states.set(c.id, 'next')
      nextMarked = true
    } else states.set(c.id, 'later')
  }
  return states
}

/** Próximo dia (a partir de amanhã) que tem aula, para quando hoje não tem. */
export function nextClassDay(classes: ClassItem[], from: Date): { date: Date; classes: ClassItem[] } | null {
  for (let i = 1; i <= 7; i++) {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)
    const list = classesOn(classes, date.getDay())
    if (list.length) return { date, classes: list }
  }
  return null
}
