// Séries: eventos que se repetem (ex.: aula toda terça). Editar um pode valer só para ele,
// para todos ou de agora em diante. A edição vira uma regra guardada nos ajustes, para a
// sincronização da Agenda não desfazer, e para as próximas repetições já virem certas.
import type { ExternalItem, Item, ItemType, Priority, Settings } from './types'

export type SeriesScope = 'este' | 'futuros' | 'todos'
export type SeriesPatch = Partial<{ title: string; type: ItemType; priority: Priority; notes: string | null; link: string | null; duration_min: number; startMin: number }>
export type SeriesRule = { key: string; from: string | null; patch: SeriesPatch; at: string }

type Like = Pick<Item, 'source' | 'external_id' | 'title' | 'due_at'>

/** Mesma série: na Agenda, o mesmo UID; nos outros, mesma origem + mesmo título. */
export function seriesKey(i: Like): string {
  if (i.source === 'gcal' && i.external_id?.includes('|')) return `gcal:${i.external_id.split('|')[0]}`
  if (i.external_id?.startsWith('rep:')) return i.external_id.split('|')[0] // repetição criada no Flick
  return `t:${i.source}:${i.title.trim().toLowerCase()}`
}
/** Chave de um item só (para "só este"). */
export const itemKey = (i: Like) => `i:${i.source}|${i.external_id ?? i.title}|${i.due_at}`

export function seriesOf(items: Item[], it: Item): Item[] {
  const k = seriesKey(it)
  return items.filter((i) => i.status !== 'ignorado' && seriesKey(i) === k)
}

const startMinOf = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes() }
function withStart(iso: string, startMin: number) {
  const d = new Date(iso); d.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0); return d.toISOString()
}

/** O que mudou entre o item e a edição, nos campos que valem para a série (a data não entra). */
export function diffForSeries(before: Item, after: Partial<Item>): SeriesPatch {
  const p: SeriesPatch = {}
  if (after.title !== undefined && after.title !== before.title) p.title = after.title
  if (after.type !== undefined && after.type !== before.type) p.type = after.type
  if (after.priority !== undefined && after.priority !== before.priority) p.priority = after.priority
  if (after.notes !== undefined && (after.notes ?? null) !== (before.notes ?? null)) p.notes = after.notes ?? null
  if (after.link !== undefined && (after.link ?? null) !== (before.link ?? null)) p.link = after.link ?? null
  if (after.duration_min !== undefined && after.duration_min !== before.duration_min) p.duration_min = after.duration_min
  if (after.due_at && startMinOf(after.due_at) !== startMinOf(before.due_at)) p.startMin = startMinOf(after.due_at)
  return p
}

/** Aplica um patch de série num item (mantém a data de cada repetição). */
export function applyPatch<T extends { due_at: string }>(i: T, p: SeriesPatch): T {
  const { startMin, ...rest } = p
  const out = { ...i, ...rest } as T
  if (startMin !== undefined) out.due_at = withStart(i.due_at, startMin)
  return out
}

function ruleMatches(r: SeriesRule, i: Like) {
  if (r.key.startsWith('i:')) return r.key === itemKey(i)
  if (r.key !== seriesKey(i)) return false
  return !r.from || new Date(i.due_at).getTime() >= new Date(r.from).getTime()
}

/** Na sincronização: o evento que veio da Agenda recebe as edições guardadas. */
export function applyRules<T extends ExternalItem | Item>(e: T, rules: SeriesRule[] | undefined): T {
  if (!rules?.length) return e
  let out = e
  // a chave de "só este" usa o horário original, então testa contra o item como veio
  for (const r of rules) if (ruleMatches(r, e)) out = applyPatch(out, r.patch)
  return out
}

/** Itens a atualizar e a regra a guardar para uma edição em série. */
export function planSeriesEdit(items: Item[], it: Item, patch: SeriesPatch, scope: SeriesScope, s: Settings) {
  const now = new Date().toISOString()
  const rules = [...(s.seriesRules ?? [])]
  let targets: Item[]
  if (scope === 'este') {
    targets = [it]
    if (it.external_id) rules.push({ key: itemKey(it), from: null, patch, at: now })
  } else {
    const all = seriesOf(items, it)
    targets = scope === 'todos' ? all : all.filter((i) => new Date(i.due_at).getTime() >= new Date(it.due_at).getTime())
    rules.push({ key: seriesKey(it), from: scope === 'todos' ? null : it.due_at, patch, at: now })
  }
  return { targets, rules: rules.slice(-200) }
}

// ---------------------------------------------------------------- "termina em"
// Séries da Agenda sem data de fim (ex.: aulas semanais) que a pessoa encerrou pelo Flick.
// Guardado nos ajustes: chave da série → último dia "AAAA-MM-DD" (inclusive). A Agenda do Google não muda.

const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Só séries da Agenda (as repetições criadas no Flick já têm "até" no próprio formulário). */
export const canEndSeries = (i: Like) => seriesKey(i).startsWith('gcal:')

/** Último dia definido para a série deste item, se houver. */
export const seriesEnd = (i: Like, ends: Record<string, string> | undefined) => (canEndSeries(i) ? ends?.[seriesKey(i)] ?? null : null)

/** A repetição cai depois do "termina em" da série? */
export function pastSeriesEnd(i: Like, ends: Record<string, string> | undefined): boolean {
  const end = seriesEnd(i, ends)
  return !!end && localDay(i.due_at) > end
}

/** Ajustes novos com o fim da série definido (end = null tira o fim). */
export function withSeriesEnd(ends: Record<string, string> | undefined, i: Like, end: string | null): Record<string, string> {
  const out = { ...(ends ?? {}) }
  if (end) out[seriesKey(i)] = end; else delete out[seriesKey(i)]
  return out
}
