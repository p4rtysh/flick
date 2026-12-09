// Repetição (como no Google Agenda): gera todas as ocorrências de uma vez, do início até a data final.
// Cada ocorrência vira um item; todas compartilham o mesmo id de série (external_id "rep:<id>|<data>"),
// então editar ou apagar pergunta "só este / de agora em diante / todos".
import type { ExternalItem, NewItem } from './types'

export type RepeatFreq = 'nao' | 'dia' | 'semana' | 'mes' | 'ano'
export type Repeat = { freq: RepeatFreq; weekdays: number[]; until: string } // until = 'AAAA-MM-DD' (inclusive)

export const REPEAT_LABEL: Record<RepeatFreq, string> = { nao: 'não repete', dia: 'todo dia', semana: 'toda semana', mes: 'todo mês', ano: 'todo ano' }
export const MAX_OCCURRENCES = 800

/** Datas (com a mesma hora do início) de cada ocorrência. */
export function occurrences(start: Date, r: Repeat): Date[] {
  if (r.freq === 'nao') return [start]
  const [y, m, d] = r.until.split('-').map(Number)
  const end = new Date(y, m - 1, d, 23, 59, 59)
  const out: Date[] = []
  const at = (base: Date) => { const x = new Date(base); x.setHours(start.getHours(), start.getMinutes(), 0, 0); return x }
  if (r.freq === 'semana') {
    const days = r.weekdays.length ? r.weekdays : [start.getDay()]
    for (let cur = new Date(start.getFullYear(), start.getMonth(), start.getDate()); cur <= end && out.length < MAX_OCCURRENCES; cur.setDate(cur.getDate() + 1))
      if (days.includes(cur.getDay())) out.push(at(cur))
    return out
  }
  for (let k = 0; out.length < MAX_OCCURRENCES; k++) {
    const x = new Date(start)
    if (r.freq === 'dia') x.setDate(start.getDate() + k)
    else if (r.freq === 'mes') { x.setDate(1); x.setMonth(start.getMonth() + k); const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(start.getDate(), last)) }
    else x.setFullYear(start.getFullYear() + k)
    if (x > end) break
    out.push(x)
  }
  return out
}

/** Itens prontos para salvar, todos da mesma série. */
export function expand(base: NewItem, start: Date, r: Repeat, id = newRepId()): ExternalItem[] {
  return occurrences(start, r).map((d) => ({
    ...base, source: 'manual', account: null, due_at: d.toISOString(), external_id: repExternalId(id, d),
  }))
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Descobre a regra de uma série já criada (para mostrar no formulário ao editar). */
export function inferRepeat(dates: Date[]): Repeat {
  const ds = [...dates].sort((a, b) => a.getTime() - b.getTime())
  if (ds.length < 2) return { freq: 'nao', weekdays: [], until: ds[0] ? dayKey(ds[0]) : '' }
  const until = dayKey(ds[ds.length - 1])
  const gaps = ds.slice(1).map((d, k) => Math.round((d.getTime() - ds[k].getTime()) / 86_400_000))
  if (gaps.every((g) => g === 1)) return { freq: 'dia', weekdays: [], until }
  if (gaps.every((g) => g >= 365 && g <= 366)) return { freq: 'ano', weekdays: [], until }
  if (gaps.every((g) => g >= 28 && g <= 31)) return { freq: 'mes', weekdays: [], until }
  return { freq: 'semana', weekdays: [...new Set(ds.map((d) => d.getDay()))].sort(), until }
}

/** Id da série de repetição ("rep:abc123"), ou null. */
export const repId = (externalId: string | null) => (externalId?.startsWith('rep:') ? externalId.split('|')[0] : null)
export const newRepId = () => `rep:${crypto.randomUUID().slice(0, 8)}`
export const repExternalId = (id: string, d: Date) => `${id}|${d.toISOString()}`
