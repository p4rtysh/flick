import { norm } from './integrations/detector'
import { isEventType, type Item } from './types'

export type Hit = { item: Item; /** trecho da anotação/nota onde achou (se não foi no título) */ snippet: string | null }
export type Outcome = 'feito' | 'perdido' | 'atrasado' | 'agendado' | 'passou'

/** O que aconteceu com o flick, do jeito mais simples de filtrar. */
export function outcomeOf(i: Item, now: Date): Outcome {
  if (i.status === 'feito') return 'feito'
  if (i.status === 'perdido') return 'perdido'
  if (new Date(i.due_at) >= now) return 'agendado'
  return isEventType(i.type) ? 'passou' : 'atrasado'
}

const terms = (q: string) => norm(q).split(/\s+/).filter(Boolean)

function snippetAround(text: string, t: string): string {
  const n = norm(text), at = n.indexOf(t)
  if (at < 0) return ''
  const from = Math.max(0, at - 30), to = Math.min(text.length, at + t.length + 50)
  return (from > 0 ? '…' : '') + text.slice(from, to).replace(/\s+/g, ' ').trim() + (to < text.length ? '…' : '')
}

/** Busca no título, subtítulo, anotações e "minha nota". Todas as palavras precisam aparecer (sem acento, sem maiúscula). */
export function searchItems(items: Item[], q: string, myNotes: Record<string, string> = {}): Hit[] {
  const ts = terms(q)
  if (!ts.length) return []
  const out: Hit[] = []
  for (const i of items) {
    if (i.status === 'ignorado') continue
    const title = norm(`${i.title} ${i.subtitle ?? ''}`)
    const extra = [i.notes ?? '', myNotes[i.id] ?? ''].join('\n')
    const all = `${title}\n${norm(extra)}`
    if (!ts.every((t) => all.includes(t))) continue
    const missingInTitle = ts.find((t) => !title.includes(t))
    out.push({ item: i, snippet: missingInTitle ? snippetAround(extra, missingInTitle) : null })
  }
  return out
}

export type Summary = {
  total: number
  done: number
  missed: number
  late: number
  upcoming: number
  last: Item | null
  next: Item | null
  /** a cada quantos dias, em média (só com 3+ ocorrências passadas) */
  everyDays: number | null
}

export function summarize(hits: Hit[], now: Date): Summary {
  const its = hits.map((h) => h.item)
  const past = its.filter((i) => new Date(i.due_at) < now).sort((a, b) => a.due_at.localeCompare(b.due_at))
  const future = its.filter((i) => new Date(i.due_at) >= now).sort((a, b) => a.due_at.localeCompare(b.due_at))
  let everyDays: number | null = null
  if (past.length >= 3) {
    const span = (new Date(past[past.length - 1].due_at).getTime() - new Date(past[0].due_at).getTime()) / 86_400_000
    everyDays = span > 0 ? Math.round(span / (past.length - 1)) : null
  }
  return {
    total: its.length,
    done: its.filter((i) => i.status === 'feito').length,
    missed: its.filter((i) => i.status === 'perdido').length,
    late: its.filter((i) => outcomeOf(i, now) === 'atrasado').length,
    upcoming: future.filter((i) => i.status === 'pendente').length,
    last: past.at(-1) ?? null,
    next: future.find((i) => i.status === 'pendente') ?? null,
    everyDays,
  }
}

/** "toda semana", "a cada ~10 dias"... */
export function everyLabel(d: number): string {
  if (d <= 1) return 'quase todo dia'
  if (d >= 6 && d <= 8) return 'mais ou menos toda semana'
  if (d >= 13 && d <= 16) return 'mais ou menos a cada 2 semanas'
  if (d >= 27 && d <= 33) return 'mais ou menos todo mês'
  if (d >= 350 && d <= 380) return 'uma vez por ano'
  return `em média a cada ${d} dias`
}
