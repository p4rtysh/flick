import { doneVerb, isBuiltinSource, isEventType, missedVerb } from './types'
import { hideEmails } from './privacy'
import type { Item, NewItem, Settings } from './types'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime()

export const pad = (n: number) => String(n).padStart(2, '0')
export const fmtTime = (d: Date) => `${pad(d.getHours())}h${pad(d.getMinutes())}`
export const fmtDate = (d: Date) => `${WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`
export const fmtLongToday = (d: Date) => `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`
export const monthName = (m: number) => MONTHS[m]

export function dayLabel(d: Date, now = new Date()) {
  if (sameDay(d, now)) return 'hoje'
  if (sameDay(d, addDays(now, 1))) return 'amanhã'
  if (sameDay(d, addDays(now, -1))) return 'ontem'
  return fmtDate(d)
}

export function durLabel(min: number) {
  if (min < 60) return `${min}min`
  const h = Math.floor(min / 60), m = min % 60
  return m ? `${h}h${pad(m)}` : `${h}h`
}

export function greeting(now = new Date()) {
  const h = now.getHours()
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** Quando começar: prazo − duração − folga (folga = a própria duração, no mínimo 1h). */
export function startBy(item: Item): Date {
  const due = new Date(item.due_at).getTime()
  const dur = item.duration_min * MIN
  const t = new Date(due - dur - Math.max(dur, HOUR))
  t.setMinutes(t.getMinutes() < 30 ? 0 : 30, 0, 0) // arredonda para baixo (meia hora)
  return t
}

export const isOverdue = (i: Item, now = new Date()) => i.status === 'pendente' && !isEventType(i.type) && new Date(i.due_at) < now
/** evento que já terminou (eventos não "atrasam": eles simplesmente passam) */
export const isPastEvent = (i: Item, now = new Date()) => isEventType(i.type) && new Date(i.due_at).getTime() + i.duration_min * MIN < now.getTime()

export type Tone = 'late' | 'warn' | 'green' | 'muted'
export type ItemStatus = { text: string; tone: Tone; icon: 'alert' | 'hourglass' | 'check' | 'clock' | 'close' }

export function itemStatus(i: Item, now = new Date()): ItemStatus {
  const due = new Date(i.due_at)
  if (i.status === 'feito') {
    // conexões personalizadas podem contar a situação da entrega no subtítulo
    // ("enviada", "enviada com atraso", "feedback · nota 9.5"): o Flick mostra igual ao portal
    if (!isBuiltinSource(i.source) && i.subtitle) {
      const nota = i.subtitle.match(/nota ([\d.,]+)/)
      if (/feedback/.test(i.subtitle)) return { text: `feedback do professor ✦${nota ? ` · nota ${nota[1]}` : ''}`, tone: 'green', icon: 'check' }
      if (/com atraso/.test(i.subtitle)) return { text: 'enviada com atraso', tone: 'warn', icon: 'check' }
      if (/enviada/.test(i.subtitle)) return { text: 'enviada · aguardando feedback', tone: 'green', icon: 'check' }
    }
    return { text: doneVerb(i.type), tone: 'green', icon: 'check' }
  }
  if (i.status === 'perdido') return { text: missedVerb(i.type), tone: 'muted', icon: 'close' }
  if (i.needs_confirmation) return { text: 'confirmar prazo', tone: 'warn', icon: 'hourglass' }
  if (i.type === 'aniversario') return sameDay(due, now) ? { text: 'é hoje! 🎂', tone: 'warn', icon: 'alert' } : { text: 'agendado', tone: 'green', icon: 'check' }
  if (isEventType(i.type)) {
    if (due < now) return { text: 'já aconteceu', tone: 'muted', icon: 'clock' }
    return { text: 'agendado', tone: 'green', icon: 'check' }
  }
  if (due < now) return { text: `atrasada há ${ago(due, now)}`, tone: 'late', icon: 'alert' }
  const sb = startBy(i)
  if (sb <= now) return { text: 'comece agora!', tone: 'late', icon: 'hourglass' }
  if (sb.getTime() - now.getTime() < 2 * DAY) {
    const when = sameDay(sb, now) ? fmtTime(sb) : `${dayLabel(sb, now)} ${fmtTime(sb)}`
    return { text: `comece até ${when}`, tone: 'warn', icon: 'hourglass' }
  }
  return { text: 'no ritmo', tone: 'green', icon: 'check' }
}

export function ago(d: Date, now: Date) {
  const diff = now.getTime() - d.getTime()
  if (diff < HOUR) return `${Math.max(1, Math.round(diff / MIN))}min`
  if (diff < DAY) return `${Math.round(diff / HOUR)}h`
  const days = Math.round(diff / DAY)
  return days === 1 ? '1 dia' : `${days} dias`
}

export function relative(iso: string, now = new Date()) {
  const diff = new Date(iso).getTime() - now.getTime()
  if (diff < 0) { const d = Math.round((startOfDay(now).getTime() - startOfDay(new Date(iso)).getTime()) / DAY); return d === 0 ? 'hoje' : `-${d}d` }
  if (diff < HOUR) return `em ${Math.max(1, Math.round(diff / MIN))}min`
  const days = Math.round((startOfDay(new Date(iso)).getTime() - startOfDay(now).getTime()) / DAY)
  if (days === 0) return `em ${Math.round(diff / HOUR)}h`
  return `${days}d`
}

export function itemMeta(i: Item, now = new Date()) {
  const due = new Date(i.due_at)
  if (i.type === 'aniversario') return `${sameDay(due, now) ? 'hoje' : dayLabel(due, now)} · dia todo${i.subtitle ? ' · ' + hideEmails(i.subtitle) : ''}`
  if (isEventType(i.type)) {
    const end = new Date(due.getTime() + i.duration_min * MIN)
    const day = sameDay(due, now) ? '' : `${dayLabel(due, now)} · `
    return `${day}${fmtTime(due)} – ${fmtTime(end)}${i.subtitle ? ' · ' + hideEmails(i.subtitle) : ''}`
  }
  const verb = due < now ? 'venceu' : i.type === 'assessment' ? 'expira' : 'entrega'
  return `${verb} ${dayLabel(due, now)} ${fmtTime(due)} · ${durLabel(i.duration_min)}`
}

export type Bucket = 'passado' | 'atrasados' | 'hoje' | 'amanha' | 'semana' | 'depois'
export function bucketOf(i: Item, now = new Date()): Bucket {
  const due = new Date(i.due_at)
  const today = startOfDay(now)
  if (sameDay(due, now)) return 'hoje' // o dia todo fica em "para hoje" até 23h59, mesmo o que já passou
  if (isPastEvent(i, now)) return 'passado'
  if (isOverdue(i, now)) return 'atrasados'
  if (due < addDays(today, 1)) return 'hoje'
  if (due < addDays(today, 2)) return 'amanha'
  if (due < addDays(today, 8)) return 'semana'
  return 'depois'
}

/** Carga dos próximos 7 dias (horas de tarefas pendentes por dia). */
export function weekLoad(items: Item[], now = new Date()) {
  const today = startOfDay(now)
  // tarefas pendentes + compromissos (eventos que ainda não acabaram) contam na semana
  const live = items.filter((i) => i.status === 'pendente' && !isPastEvent(i, now))
  const days = Array.from({ length: 7 }, (_, k) => {
    const d = addDays(today, k)
    // tarefa com horário marcado (quadro de Estudos) conta no dia em que você vai fazer, não no da entrega
    const day = live.filter((i) => sameDay(new Date(!isEventType(i.type) && i.planned_at ? i.planned_at : i.due_at), d))
    const task = day.filter((i) => !isEventType(i.type)).reduce((s, i) => s + i.duration_min, 0) / 60
    const event = day.filter((i) => isEventType(i.type) && i.type !== 'aniversario').reduce((s, i) => s + i.duration_min, 0) / 60
    const eventCount = day.filter((i) => isEventType(i.type)).length
    return { date: d, label: WEEKDAYS[d.getDay()].toUpperCase(), long: WEEKDAYS_LONG[d.getDay()], hours: task + event, taskHours: task, eventHours: event, eventCount, items: day }
  })
  const total = days.reduce((s, d) => s + d.hours, 0)
  const taskTotal = days.reduce((s, d) => s + d.taskHours, 0)
  const eventTotal = days.reduce((s, d) => s + d.eventHours, 0)
  const heaviest = days.reduce((a, b) => (b.hours > a.hours ? b : a), days[0])
  const inWeek = (i: Item) => new Date(i.due_at) >= today && new Date(i.due_at) < addDays(today, 7)
  const count = live.filter((i) => !isEventType(i.type) && inWeek(i)).length
  const events = live.filter((i) => isEventType(i.type) && inWeek(i)).length
  return { days, total, taskTotal, eventTotal, heaviest, count, events, heavyDay: heaviest.hours >= 4 ? heaviest : null }
}

/** Dias seguidos sem perder prazo (sem atraso e sem entregar depois do prazo). */
export function streak(items: Item[], now = new Date()) {
  if (items.some((i) => isOverdue(i, now))) return 0
  let lastMiss = 0
  for (const i of items) {
    if (i.status === 'perdido' && !isEventType(i.type)) {
      // "não consegui" conta como prazo perdido (no dia do prazo, ou no dia em que desistiu, o que vier antes)
      const when = Math.min(new Date(i.due_at).getTime(), i.completed_at ? new Date(i.completed_at).getTime() : Infinity)
      lastMiss = Math.max(lastMiss, when); continue
    }
    if (isEventType(i.type)) continue
    if (i.completed_at && new Date(i.completed_at) > new Date(i.due_at)) lastMiss = Math.max(lastMiss, new Date(i.due_at).getTime())
  }
  const first = items.reduce((m, i) => Math.min(m, new Date(i.created_at).getTime()), now.getTime())
  const from = Math.max(lastMiss, first)
  return Math.max(0, Math.floor((startOfDay(now).getTime() - startOfDay(new Date(from)).getTime()) / DAY))
}

/** Dias (início do dia) em que algum prazo foi perdido. */
function missDays(items: Item[], now: Date): number[] {
  const out: number[] = []
  for (const i of items) {
    const due = new Date(i.due_at).getTime()
    if (i.status === 'perdido' && !isEventType(i.type)) out.push(Math.min(due, i.completed_at ? new Date(i.completed_at).getTime() : Infinity))
    else if (i.status !== 'perdido' && !isEventType(i.type) && i.completed_at && new Date(i.completed_at).getTime() > due) out.push(due)
    else if (isOverdue(i, now)) out.push(due)
  }
  return [...new Set(out.map((t) => startOfDay(new Date(t)).getTime()))].sort((a, b) => a - b)
}

/** Maior sequência de dias sem perder prazo, olhando todo o histórico. */
export function bestStreak(items: Item[], now = new Date()) {
  if (!items.length) return 0
  let prev = startOfDay(new Date(items.reduce((m, i) => Math.min(m, new Date(i.created_at).getTime()), now.getTime()))).getTime()
  let best = 0
  for (const m of missDays(items, now)) {
    if (m < prev) continue
    best = Math.max(best, Math.round((m - prev) / DAY) - 1)
    prev = m
  }
  return Math.max(best, streak(items, now))
}

export const hoursLabel = (h: number) => (Number.isInteger(h) ? `${h}h` : `${h.toFixed(1).replace('.', ',')}h`)
export const isHeavyWeek = (total: number, s: Settings) => total > s.heavyWeekHours

export function leadLabel(min: number) {
  if (min < 0) return `no dia, ${Math.round(-min / 60)}h`
  if (min === 0) return 'ao chegar'
  if (min % 1440 === 0) return `${min / 1440}d`
  if (min % 60 === 0) return `${min / 60}h`
  return `${min}min`
}

export const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toLocalTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** Aniversários sem uma próxima data: cria a do ano que vem (mesmo nome, mesmo dia). */
export function nextBirthdays(items: Item[], now = new Date()): NewItem[] {
  const today = startOfDay(now)
  const byName = new Map<string, Item[]>()
  for (const i of items) if (i.type === 'aniversario' && i.status !== 'ignorado') {
    const k = i.title.trim().toLowerCase(); byName.set(k, [...(byName.get(k) ?? []), i])
  }
  const out: NewItem[] = []
  for (const list of byName.values()) {
    if (list.some((i) => new Date(i.due_at) >= today)) continue
    const last = list.reduce((a, b) => (a.due_at > b.due_at ? a : b))
    const d = new Date(last.due_at)
    while (d < today) d.setFullYear(d.getFullYear() + 1)
    out.push({ title: last.title, type: 'aniversario', due_at: d.toISOString(), duration_min: 1440, priority: last.priority, notes: last.notes, link: last.link })
  }
  return out
}
