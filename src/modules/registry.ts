import type { IconName } from '../components/Icon'
import { config } from '../config'

/**
 * Registro dos módulos do Planner.
 * Para criar um módulo novo: crie a página em src/pages, adicione uma entrada
 * aqui com `kind: 'internal'` e registre a rota em src/App.tsx.
 */
export type PlannerModule =
  | { id: string; label: string; icon: IconName; kind: 'internal'; path: string }
  | { id: string; label: string; icon: IconName; kind: 'external'; url?: string; hint: string }

export const modules: PlannerModule[] = [
  { id: 'home', label: 'Início', icon: 'home', kind: 'internal', path: '/' },
  { id: 'calendar', label: 'Calendário', icon: 'calendar', kind: 'internal', path: '/calendario' },
  { id: 'classes', label: 'Aulas', icon: 'book', kind: 'internal', path: '/aulas' },
  { id: 'courses', label: 'Cursos', icon: 'courses', kind: 'internal', path: '/cursos' },
  {
    id: 'finance',
    label: 'Financeiro',
    icon: 'wallet',
    kind: 'external',
    url: config.financeUrl,
    hint: 'O Leaf ainda não está online. O atalho aparece aqui quando ele estiver no ar.',
  },
]

/** Ideias de módulos futuros, exibidas na página Módulos. */
export const upcomingModules = [
  { title: 'Hábitos', description: 'Acompanhe rotinas diárias com sequência de dias.' },
  { title: 'Metas', description: 'Objetivos do trimestre divididos em etapas.' },
  { title: 'Leituras', description: 'Livros e artigos que você está lendo ou quer ler.' },
]
