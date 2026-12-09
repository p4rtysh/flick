// Junta tudo: as contas Google (Gmail + Agenda) e o Notion viram prazos, sem duplicar.
import { autoType, type ExternalItem, type Item, type Settings } from '../types'
import type { Store } from '../store'
import { notify } from '../platform'
import { loadAccounts, patchAccount } from './google'
import { syncGmail } from './gmail'
import { syncCalendar, CAL_WINDOW_DAYS } from './calendar'
import { fetchNotionItems, loadNotionDbs, patchNotionDb } from './notion'
import { applyRules, pastSeriesEnd } from '../series'

export type SyncResult = { created: number; updated: number; removed: number; errors: string[]; newFromGmail: string[] }

const key = (i: { source: string; external_id: string | null }) => `${i.source}|${i.external_id}`
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function runSync(store: Store, s: Settings, opts: { notionNow?: boolean | string } = {}): Promise<SyncResult> {
  const res: SyncResult = { created: 0, updated: 0, removed: 0, errors: [], newFromGmail: [] }
  const gmail: ExternalItem[] = [], cal: ExternalItem[] = []
  const calOk = new Set<string>()

  for (const acc of loadAccounts().filter((a) => a.on)) {
    try {
      if (acc.gmail) gmail.push(...(await syncGmail(acc, s)))
      if (acc.calendar && acc.icalUrls.length) { cal.push(...(await syncCalendar(acc))); calOk.add(acc.email) }
      patchAccount(acc.email, { lastSync: new Date().toISOString(), lastError: null })
    } catch (e) {
      patchAccount(acc.email, { lastError: errMsg(e) }); res.errors.push(`${acc.label}: ${errMsg(e)}`)
    }
  }

  const notion: ExternalItem[] = []
  for (const nc of loadNotionDbs()) {
    if (!(nc.keepSyncing || opts.notionNow === true || opts.notionNow === nc.databaseId)) continue
    try { notion.push(...(await fetchNotionItems(nc)).items); patchNotionDb(nc.databaseId, { lastSync: new Date().toISOString(), lastError: null }) }
    catch (e) { patchNotionDb(nc.databaseId, { lastError: errMsg(e) }); res.errors.push(`Notion (${nc.databaseTitle}): ${errMsg(e)}`) }
  }

  const existing = await store.list(true)
  const byKey = new Map<string, Item>(existing.filter((i) => i.external_id).map((i) => [key(i), i]))
  const toInsert: ExternalItem[] = []
  const seenNow = new Set<string>()
  for (const raw of [...gmail, ...cal, ...notion]) {
    const typed = { ...raw, type: autoType(raw.title, raw.type) } // "Entrevista com ..." vira entrevista
    const e = applyRules(typed, s.seriesRules) // edições que você fez em série (ex.: virou aula)
    const k = key(e)
    if (seenNow.has(k)) continue // mesmo e-mail/evento em duas contas → um prazo só
    seenNow.add(k)
    const cur = byKey.get(k)
    // série que a pessoa encerrou pelo Flick ("termina em"): repetições depois do fim não entram
    if (pastSeriesEnd(e, s.seriesEnds)) {
      if (cur && cur.status === 'pendente') { await store.update(cur.id, { status: 'ignorado' }); res.removed++ }
      continue
    }
    if (!cur) { toInsert.push(e); if (e.source === 'gmail') res.newFromGmail.push(e.title); continue }
    // a Agenda manda: se o evento mudou de horário/nome, atualiza
    const sameTime = new Date(cur.due_at).getTime() === new Date(e.due_at).getTime()
    if (e.source === 'gcal' && cur.status !== 'ignorado' && (cur.title !== e.title || !sameTime || cur.duration_min !== e.duration_min || cur.type !== e.type || cur.priority !== e.priority)) {
      await store.update(cur.id, { title: e.title, due_at: e.due_at, duration_min: e.duration_min, type: e.type, priority: e.priority, subtitle: e.subtitle ?? null, link: e.link ?? null })
      res.updated++
    }
  }
  await store.insertMany(toInsert)
  res.created = toInsert.length

  // eventos que sumiram da agenda (apagados/recusados) saem do app
  const now = Date.now(), until = now + CAL_WINDOW_DAYS * 86_400_000
  for (const i of existing) {
    if (i.source !== 'gcal' || i.status !== 'pendente' || !i.account || !calOk.has(i.account)) continue
    const t = new Date(i.due_at).getTime()
    if (t > now && t < until && !seenNow.has(key(i))) { await store.update(i.id, { status: 'ignorado' }); res.removed++ }
  }

  if (res.newFromGmail.length) {
    const n = res.newFromGmail.length
    void notify(n === 1 ? 'Novo prazo do Gmail' : `${n} novos prazos do Gmail`, res.newFromGmail.slice(0, 3).join(' · ') + ' (confirme o prazo no app)')
  }
  return res
}

/** Nome curto da conta para mostrar nos cards ("GMAIL · vagas"). */
export function accountLabel(email: string | null): string | null {
  if (!email) return null
  return loadAccounts().find((a) => a.email === email)?.label ?? null // conta não conectada aqui: sem o começo do e-mail
}
