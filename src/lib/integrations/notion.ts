// Notion: lê um banco de dados com o token de uma integração interna e importa as páginas como prazos.
import type { ExternalItem, ItemType } from '../types'
import { http, json } from './http'
import { norm } from './detector'
import { persistVault } from '../vault'

export type NotionProp = { id: string; name: string; type: string; options?: string[] }
export type NotionMapping = { title: string; date: string; done: string | null; type: string | null }
export type NotionConfig = {
  token: string
  databaseId: string
  databaseTitle: string
  mapping: NotionMapping
  /** true = só prazos de hoje em diante; false = traz o histórico como "feito" */
  onlyFuture: boolean
  keepSyncing: boolean
  lastSync: string | null
  lastError: string | null
}

const K = 'flick.notion'
const VERSION = '2022-06-28'
/** Todos os bancos conectados (antes era um só: o formato antigo vira uma lista de um). */
export function loadNotionDbs(): NotionConfig[] {
  try {
    const raw = JSON.parse(localStorage.getItem(K) || 'null') as NotionConfig | NotionConfig[] | null
    return !raw ? [] : Array.isArray(raw) ? raw.filter((c) => c?.databaseId) : [raw]
  } catch { return [] }
}
function saveAll(list: NotionConfig[]) {
  try { if (list.length) localStorage.setItem(K, JSON.stringify(list)); else localStorage.removeItem(K) } catch { /* */ }
  persistVault()
}
/** Cria ou atualiza um banco (pelo ID). */
export function saveNotionDb(c: NotionConfig) {
  const list = loadNotionDbs(); const i = list.findIndex((x) => x.databaseId === c.databaseId)
  if (i >= 0) list[i] = c; else list.push(c)
  saveAll(list)
}
export function patchNotionDb(databaseId: string, p: Partial<NotionConfig>) {
  saveAll(loadNotionDbs().map((x) => (x.databaseId === databaseId ? { ...x, ...p } : x)))
}
export function removeNotionDb(databaseId: string) { saveAll(loadNotionDbs().filter((x) => x.databaseId !== databaseId)) }

/** Aceita o link do banco ("notion.so/...?v=") ou só o ID. */
export function parseDatabaseId(input: string): string | null {
  const m = input.replace(/-/g, '').match(/([0-9a-f]{32})(?![0-9a-f])/i)
  if (!m) return null
  const h = m[1].toLowerCase()
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const headers = (token: string) => ({ Authorization: `Bearer ${token.trim()}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' })

type DbResp = { title?: { plain_text: string }[]; properties: Record<string, { id: string; type: string; select?: { options: { name: string }[] }; status?: { options: { name: string }[] }; multi_select?: { options: { name: string }[] } }> }

export async function getDatabase(token: string, id: string) {
  const res = await http(`https://api.notion.com/v1/databases/${id}`, { headers: headers(token) })
  if (res.status === 401) throw new Error('Token inválido. Confira o "segredo" da integração.')
  if (res.status === 404) throw new Error('Banco não encontrado. No Notion, abra o banco → ••• → Conexões → adicione a sua integração.')
  const db = await json<DbResp>(res, 'Notion')
  const props: NotionProp[] = Object.entries(db.properties).map(([name, p]) => ({
    id: p.id, name, type: p.type, options: (p.select ?? p.status ?? p.multi_select)?.options.map((o) => o.name),
  }))
  return { title: db.title?.map((t) => t.plain_text).join('') || 'Banco do Notion', props }
}

export function guessMapping(props: NotionProp[]): NotionMapping {
  const by = (type: string) => props.filter((p) => p.type === type)
  const named = (list: NotionProp[], rx: RegExp) => list.find((p) => rx.test(norm(p.name))) ?? list[0]
  const dates = by('date')
  const done = named([...by('checkbox'), ...by('status')], /(feito|conclu|done|status|pronto|entregue)/)
  const type = props.filter((p) => p.type === 'select' || p.type === 'multi_select').find((p) => /(tipo|categoria|type|materia|disciplina|tag)/.test(norm(p.name)))
  return {
    title: by('title')[0]?.name ?? '',
    date: named(dates, /(prazo|entrega|data|due|vencimento|quando)/)?.name ?? '',
    done: done?.name ?? null,
    type: type?.name ?? null,
  }
}

type Page = { id: string; url: string; archived?: boolean; in_trash?: boolean; properties: Record<string, NotionValue> }
type NotionValue = {
  type: string
  title?: { plain_text: string }[]
  date?: { start: string; end: string | null } | null
  checkbox?: boolean
  status?: { name: string } | null
  select?: { name: string } | null
  multi_select?: { name: string }[]
}

const DONE_WORDS = /^(done|feito|feita|conclu|complet|entregue|pronto|finaliz|ok)/

export function inferType(text: string): ItemType {
  const t = norm(text)
  if (/(prova|avaliacao|exame|teste|quiz|simulado|\bap\d?\b)/.test(t)) return 'prova'
  if (/(entrevista|assessment|processo seletivo|desafio tecnico|case)/.test(t)) return 'assessment'
  if (/(reuniao|palestra|evento|aula|live|webinar|encontro|workshop|apresentacao)/.test(t)) return 'evento'
  if (/(trabalho|atividade|lista|exercicio|resumo|leitura|projeto|relatorio|tarefa|forum|portfolio|mapa)/.test(t)) return 'atividade'
  return 'outro'
}

/** Converte uma página do Notion em prazo (ou null se não tiver título/data). */
export function pageToItem(p: Page, map: NotionMapping, onlyFuture: boolean, now = new Date()): ExternalItem | null {
  if (p.archived || p.in_trash) return null
  const title = p.properties[map.title]?.title?.map((t) => t.plain_text).join('').trim()
  const date = p.properties[map.date]?.date
  if (!title || !date?.start) return null
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(date.start)
  const due = dateOnly ? new Date(`${date.start}T23:59:00`) : new Date(date.start)
  let duration = 60
  if (!dateOnly && date.end) duration = Math.max(15, Math.round((new Date(date.end).getTime() - due.getTime()) / 60_000))

  let done = false
  if (map.done) {
    const v = p.properties[map.done]
    done = v?.type === 'checkbox' ? !!v.checkbox : v?.type === 'status' ? DONE_WORDS.test(norm(v.status?.name ?? '')) : false
  }
  const past = due < now
  if (onlyFuture && past) return null

  const typeText = map.type ? (() => { const v = p.properties[map.type!]; return v?.select?.name ?? v?.multi_select?.map((x) => x.name).join(' ') ?? '' })() : ''
  const type = inferType(`${typeText} ${title}`)
  const finished = done || past // histórico antigo entra como concluído (não estraga a sequência "em dia")
  return {
    source: 'notion', external_id: p.id, account: null, title, type, priority: 2, due_at: due.toISOString(), duration_min: duration,
    subtitle: typeText || null, link: p.url, needs_confirmation: false,
    status: finished ? 'feito' : 'pendente', completed_at: finished ? due.toISOString() : null,
  }
}

export async function fetchNotionItems(c: NotionConfig): Promise<{ items: ExternalItem[]; pages: number }> {
  const out: ExternalItem[] = []
  let cursor: string | undefined, pages = 0
  do {
    const r = await json<{ results: Page[]; has_more: boolean; next_cursor: string | null }>(
      await http(`https://api.notion.com/v1/databases/${c.databaseId}/query`, {
        method: 'POST', headers: headers(c.token), body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
      }), 'ler Notion')
    for (const p of r.results) { pages++; const it = pageToItem(p, c.mapping, c.onlyFuture); if (it) out.push(it) }
    cursor = r.has_more ? r.next_cursor ?? undefined : undefined
  } while (cursor && pages < 5000)
  return { items: out, pages }
}
