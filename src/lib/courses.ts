// Cursos da aba Estudos: cada prazo pode pertencer a um curso (faculdade, Java, inglês, por conta própria...).
// Se o prazo não tem curso marcado, o Flick descobre pela origem (ex.: uma conexão personalizada da faculdade) ou por palavras do título.
import { isEventType, type Item } from './types'

export type CourseKind = 'curso' | 'livre' // livre = estudo por conta própria (meta de horas por semana)
export type Course = {
  id: string
  name: string
  /** uma das cores de tipo do tema (var(--t-...)) ou um hex */
  color: string
  link: string | null
  /** palavras que ligam um prazo a este curso (título, sem acento, começo de palavra) */
  keywords: string[]
  /** origem que é sempre deste curso (ex.: o id de uma conexão personalizada) */
  source?: Item['source'] | null
  kind: CourseKind
  /** meta de horas por semana (estudo por conta própria) */
  weeklyGoalH?: number
}

export const COURSE_COLORS = ['var(--t-assessment)', 'var(--t-prova)', 'var(--t-aula)', 'var(--t-atividade)', 'var(--t-evento)', 'var(--t-entrevista)', 'var(--t-aniversario)', 'var(--t-outro)']

export const DEFAULT_COURSES: Course[] = [
  { id: 'faculdade', name: 'Faculdade', color: 'var(--t-assessment)', link: null, keywords: ['faculdade'], kind: 'curso' },
  { id: 'livre', name: 'Por conta própria', color: 'var(--t-atividade)', link: null, keywords: [], kind: 'livre', weeklyGoalH: 5 },
]

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const hasWord = (text: string, word: string) => {
  const w = norm(word).trim()
  if (!w) return false
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9])${esc}`).test(norm(text))
}

export const coursesOf = (s: { courses?: Course[] }) => s.courses ?? DEFAULT_COURSES

/** Curso de um prazo: o marcado; senão pela origem; senão por palavra do título/subtítulo. */
export function courseOf(i: Item, courses: Course[]): Course | null {
  if (i.course === '') return null // "sem curso" escolhido de propósito
  if (i.course) return courses.find((c) => c.id === i.course) ?? null
  const bySource = courses.find((c) => c.source && c.source === i.source)
  if (bySource) return bySource
  const text = `${i.title} ${i.subtitle ?? ''}`
  return courses.find((c) => c.keywords.some((k) => hasWord(text, k))) ?? null
}

export type Stage = 'afazer' | 'fazendo' | 'entregue'
/** Coluna do quadro. "fazendo" = tem horário marcado. */
export function stageOf(i: Item, inProgress?: Record<string, string>): Stage {
  if (i.status === 'feito') return 'entregue'
  return i.planned_at || inProgress?.[i.id] ? 'fazendo' : 'afazer'
}

/** Pendente e na coluna "em andamento" do quadro (com ou sem horário marcado). */
export const isInProgress = (i: Item, inProgress?: Record<string, string>) =>
  i.status === 'pendente' && isTask(i) && stageOf(i, inProgress) === 'fazendo'

/** Só tarefas entram no quadro. Aulas, eventos e provas têm hora marcada: aparecem na visão geral. */
export const isTask = (i: Item) => !isEventType(i.type) && i.type !== 'prova'

export function newCourseId(name: string, courses: Course[]) {
  const base = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'curso'
  let id = base, k = 2
  while (courses.some((c) => c.id === id)) id = `${base}-${k++}`
  return id
}

/** Segunda-feira 00h desta semana. */
export function weekStartMonday(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
type Sess = { item_id: string | null; course: string | null; started_at: string; minutes: number }
/** Minutos focados num flick (cronômetro). */
export const spentOn = (itemId: string, sessions: Sess[]) => sessions.filter((s) => s.item_id === itemId).reduce((n, s) => n + s.minutes, 0)
/** Minutos focados num curso desde uma data. */
export const courseMinutes = (courseId: string, sessions: Sess[], since: Date) =>
  sessions.filter((s) => s.course === courseId && new Date(s.started_at) >= since).reduce((n, s) => n + s.minutes, 0)
