import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { autoType, type ExternalItem, type Item, type MissedReason, type NewItem, type Settings, type StudySession } from './types'
import type { FocusLog } from './pomodoro'
import { dayKey, type Book, type ReadingLog } from './books'
import { applyPatch, diffForSeries, pastSeriesEnd, planSeriesEdit, seriesKey, withSeriesEnd, type SeriesPatch, type SeriesScope } from './series'
const stripStart = ({ startMin: _s, ...rest }: SeriesPatch) => rest
import { DEFAULT_SETTINGS } from './types'
import type { SettingsPatch, Store } from './store'
import { checkNotifications } from './notifier'
import { addDays, bestStreak, nextBirthdays } from './logic'
import { takePending } from './spotify'
import { runSync, type SyncResult } from './integrations/sync'
import { loadAccounts, saveAccounts } from './integrations/google'
import { itemsToHide } from './integrations/reapply'
import { loadNotionDbs } from './integrations/notion'
import { loadCustom } from './integrations/custom'
import { loadIcs } from './integrations/ics'
import { isTauri, setAutostart } from './platform'
import { takeDevRules } from './vault'
import { switchConnectionsTo } from './connections'
import { installClickSound, playSound, setClickSoundOn, setSoundsOn, unlockSoundsOnFirstTouch } from './sounds'

export type View = 'inicio' | 'calendario' | 'estudos' | 'leituras' | 'justificativas' | 'regras' | 'ajustes'
export type FormState = { mode: 'new' } | { mode: 'edit'; item: Item } | null
export type MissedState = { item: Item } | null

type Ctx = {
  store: Store
  items: Item[]
  settings: Settings
  loading: boolean
  error: string | null
  notice: string | null
  showNotice: (text: string) => void
  now: Date
  view: View; setView: (v: View) => void
  selectedId: string | null; select: (id: string | null) => void
  form: FormState; openForm: (f: FormState) => void
  create: (n: NewItem) => Promise<void>
  /** cria e devolve o item (para ligar a outra coisa, ex.: tópico de trilha) */
  createItem: (n: NewItem) => Promise<Item | null>
  /** grava prazos importados (planilha); os que já existem (mesmo id) ficam de fora. Devolve quantos entraram. */
  importItems: (items: ExternalItem[]) => Promise<number | null>
  /** sessões do cronômetro (últimos 120 dias) */
  sessions: StudySession[]
  books: Book[]
  readingLogs: ReadingLog[]
  saveBook: (b: Book) => Promise<void>
  removeBook: (id: string) => Promise<void>
  /** registra leitura: até a página X; marca lido quando chega ao fim */
  logReading: (b: Book, toPage: number, minutes?: number | null, opts?: { baseline?: boolean; startedAt?: string | null }) => Promise<Book | null>
  removeReadingLog: (id: string) => Promise<void>
  logFocus: (log: FocusLog) => Promise<void>
  update: (id: string, patch: Partial<Item>) => Promise<void>
  createMany: (list: ExternalItem[]) => Promise<void>
  removeMany: (ids: string[]) => Promise<void>
  /** apaga de vez (não só esconde), mesmo os que vieram de integrações */
  deleteForever: (ids: string[]) => Promise<void>
  /** edita um item de uma série: só este, de agora em diante ou todos */
  editSeries: (it: Item, change: Partial<Item>, scope: SeriesScope) => Promise<void>
  /** "termina em" de uma série da Agenda (end = 'AAAA-MM-DD', ou null para tirar o fim) */
  setSeriesEnd: (it: Item, end: string | null) => Promise<void>
  remove: (id: string) => Promise<void>
  toggleDone: (i: Item) => Promise<void>
  /** "não consegui" com motivo e justificativa */
  markMissed: (i: Item, reason: MissedReason, justification: string) => Promise<void>
  reopen: (i: Item) => Promise<void>
  missed: MissedState; openMissed: (m: MissedState) => void
  /** aceita uma função (versão mais recente → o que muda) para listas como as regras */
  saveSettings: (patch: SettingsPatch) => Promise<void>
  onSignOut?: () => void
  /** de quem são as conexões deste aparelho: id da conta do Flick ou "local" */
  connOwner: string
  /** integrações (Gmail, Agenda, Notion) */
  syncing: boolean
  lastSync: SyncResult | null
  syncNow: (opts?: { notionNow?: boolean | string; customNow?: string }) => Promise<SyncResult | null>
  /** força re-render quando contas mudam */
  integrationsTick: number; bumpIntegrations: () => void
  /** passa os e-mails dos últimos 14 dias de novo pelas regras */
  reanalyzeMail: () => Promise<void>
}

const AppCtx = createContext<Ctx | null>(null)
export const useApp = () => { const c = useContext(AppCtx); if (!c) throw new Error('fora do AppProvider'); return c }

export function AppProvider({ store, children, onSignOut, owner }: { store: Store; children: ReactNode; onSignOut?: () => void; owner: string }) {
  // antes de qualquer coisa ler as conexões: cada conta do Flick vê só as suas
  useState(() => switchConnectionsTo(owner))
  const [items, setItems] = useState<Item[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [view, setView] = useState<View>('inicio')
  const [selectedId, select] = useState<string | null>(null)
  const [form, openForm] = useState<FormState>(null)
  const [missed, openMissed] = useState<MissedState>(null)
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState<SyncResult | null>(null)
  const [integrationsTick, setTick] = useState(0)
  const [sessions, setSessions] = useState<StudySession[]>([])
  const [books, setBooks] = useState<Book[]>([])
  const [readingLogs, setReadingLogs] = useState<ReadingLog[]>([])
  const loadBooks = useCallback(async () => {
    try { const [b, l] = await Promise.all([store.listBooks(), store.listReadingLogs(addDays(new Date(), -400))]); setBooks(b); setReadingLogs(l) } catch { /* sem tabela ainda */ }
  }, [store])
  useEffect(() => { void loadBooks() }, [loadBooks])
  const loadSessions = useCallback(async () => { try { setSessions(await store.listSessions(addDays(new Date(), -120))) } catch { /* sem tabela ainda */ } }, [store])
  useEffect(() => { void loadSessions() }, [loadSessions])

  const reload = useCallback(async () => {
    try { setItems(await store.list()); setError(null) } catch (e) { setError(msg(e)) }
    try { setSettings(await store.getSettings()) } catch { /* fica com o que tem */ }
  }, [store])
  /** Muda só estes ajustes (nunca regrava os outros com uma cópia velha). */
  const patchSettings = useCallback(async (patch: SettingsPatch) => {
    setSettings((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }))
    const merged = await store.patchSettings(patch)
    setSettings(merged)
    return merged
  }, [store])

  useEffect(() => {
    (async () => {
      try { const [it, st] = await Promise.all([store.list(), store.getSettings()]); setItems(it); setSettings(st); void setAutostart(st.autostart).catch((e) => console.warn('autostart', e))
        // regras do Gmail que só existiam no modo dev voltam (uma vez)
        const lost = await takeDevRules(st.rules)
        if (lost.length) { await patchSettings({ rules: [...st.rules, ...lost] }); setNotice(lost.length === 1 ? 'Recuperei 1 regra do Gmail ✿' : `Recuperei ${lost.length} regras do Gmail ✿`) }
      }
      catch (e) { setError(msg(e)) } finally { setLoading(false) }
    })()
  }, [store])

  // relógio + avisos a cada minuto; recarrega quando a janela volta ao foco
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    const onFocus = () => { setNow(new Date()); void reload() }
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus) }
  }, [reload])
  useEffect(() => { if (!loading) checkNotifications(items, settings, now) }, [items, settings, now, loading])
  // eventos antigos que começam com "Entrevista" passam a ser do tipo entrevista
  useEffect(() => {
    if (loading) return
    const fix = items.filter((i) => i.status !== 'ignorado' && autoType(i.title, i.type) !== i.type)
    if (fix.length) void (async () => { try { for (const i of fix) await store.update(i.id, { type: autoType(i.title, i.type) }); await reload() } catch (e) { setError(msg(e)) } })()
  }, [items, loading, store, reload])
  // conexão do Spotify recém-feita: guarda nos ajustes da conta (vale para o celular também)
  useEffect(() => {
    if (loading) return
    const p = takePending()
    if (!p) return
    if (p.cfg) { void patchSettings({ spotify: p.cfg }).catch((e) => setError(msg(e))); setNotice('Spotify conectado! ♪') }
    else setError(`Spotify: ${p.error}`)
  }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps
  // aniversário é todo ano: quando o deste ano passa, o do ano que vem aparece sozinho
  useEffect(() => {
    if (loading || !(isTauri || store.kind === 'local')) return // só o PC cria (evita duplicar com o celular)
    const next = nextBirthdays(items, now)
    if (next.length) void (async () => { try { for (const n of next) await store.create(n); await reload() } catch (e) { setError(msg(e)) } })()
  }, [items, now, loading, store, reload])

  useEffect(() => { document.documentElement.dataset.theme = settings.theme }, [settings.theme])
  useEffect(() => { setSoundsOn(settings.sounds !== false) }, [settings.sounds])
  useEffect(() => { setClickSoundOn(settings.clickSound !== false) }, [settings.clickSound])
  useEffect(() => { unlockSoundsOnFirstTouch(); return installClickSound() }, [])
  // guarda o recorde (nunca diminui, mesmo se prazos antigos forem apagados)
  useEffect(() => {
    if (loading) return
    const b = bestStreak(items, now)
    if (b > (settings.recordStreak ?? 0)) { void patchSettings({ recordStreak: b }).catch(() => {}) }
  }, [items, now, loading, settings, store])

  // avisos e erros somem sozinhos
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 4500); return () => clearTimeout(t) }, [notice])
  useEffect(() => { if (!error) return; const t = setTimeout(() => setError(null), 8000); return () => clearTimeout(t) }, [error])

  const syncNow = useCallback(async (opts?: { notionNow?: boolean | string; customNow?: string }) => {
    setSyncing(true)
    try { const r = await runSync(store, settings, opts); setLastSync(r); await reload(); setTick((x) => x + 1); return r }
    catch (e) { setError(msg(e)); return null }
    finally { setSyncing(false) }
  }, [store, settings, reload])

  // sincroniza ao abrir (depois de 5s) e a cada X minutos (ajustes; padrão 2) — no app do Windows, que é a "central"
  const syncRef = useRef(syncNow); syncRef.current = syncNow
  const busyRef = useRef(false)
  const minutes = Math.max(1, settings.syncMinutes ?? 2)
  useEffect(() => {
    if (loading || !isTauri) return
    const has = () => loadAccounts().some((a) => a.on) || loadNotionDbs().some((n) => n.keepSyncing) || Object.values(loadCustom()).some((c) => c.on) || loadIcs().some((l) => l.on)
    const tick = async () => { if (busyRef.current || !has()) return; busyRef.current = true; try { await syncRef.current() } finally { busyRef.current = false } }
    const first = setTimeout(() => void tick(), 5_000)
    const every = setInterval(() => void tick(), minutes * 60_000)
    return () => { clearTimeout(first); clearInterval(every) }
  }, [loading, minutes])

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    try { await fn(); await reload() } catch (e) { setError(msg(e)) }
  }, [reload])

  const value = useMemo<Ctx>(() => ({
    store, items, settings, loading, error, notice, now, view, setView: (v) => { setView(v); select(null) },
    selectedId, select, form, openForm,
    create: (n) => run(() => store.create(n)),
    sessions,
    books, readingLogs,
    saveBook: async (b) => { try { setBooks((cur) => (cur.some((x) => x.id === b.id) ? cur.map((x) => (x.id === b.id ? b : x)) : [...cur, b])); await store.saveBook(b) } catch (e) { setError(msg(e)); await loadBooks() } },
    removeBook: async (id) => { try { setBooks((cur) => cur.filter((x) => x.id !== id)); await store.removeBook(id) } catch (e) { setError(msg(e)); await loadBooks() } },
    removeReadingLog: async (id) => { try { setReadingLogs((cur) => cur.filter((l) => l.id !== id)); await store.removeReadingLog(id) } catch (e) { setError(msg(e)); await loadBooks() } },
    logReading: async (b, toPage, minutes, opts = {}) => {
      const target = Math.max(0, b.pages ? Math.min(toPage, b.pages) : toPage)
      const delta = target - b.current_page
      const today = dayKey(new Date())
      const finished = !!b.pages && target >= b.pages
      const next: Book = { ...b, current_page: target, status: finished ? 'lido' : b.status === 'quero' ? 'lendo' : b.status, started_at: opts.startedAt ?? b.started_at ?? today, finished_at: finished ? today : b.finished_at }
      try {
        setBooks((cur) => cur.map((x) => (x.id === b.id ? next : x)))
        await store.saveBook(next)
        // ponto de partida (onde você já estava) não vira "páginas lidas hoje"
        if (delta > 0 && !opts.baseline) await store.addReadingLog({ book_id: b.id, day: today, pages: delta, minutes: minutes ?? null })
        await loadBooks()
        if (finished) setNotice(`Terminou "${b.title}"! 📚✦`)
        return next
      } catch (e) { setError(msg(e)); await loadBooks(); return null }
    },
    showNotice: setNotice,
    logFocus: async (log) => {
      if (log.minutes < 1) return
      try { await store.addSession({ item_id: log.itemId, course: log.courseId, started_at: log.startedAt, minutes: log.minutes }); await loadSessions() } catch (e) { setError(msg(e)) }
    },
    importItems: async (list) => {
      try {
        const have = new Set((await store.list(true)).map((i) => `${i.source}|${i.external_id}`))
        const fresh = list.filter((e) => !have.has(`${e.source}|${e.external_id}`))
        await store.insertMany(fresh); await reload(); return fresh.length
      } catch (e) { setError(msg(e)); return null }
    },
    createItem: async (n) => { try { const it = await store.create(n); await reload(); return it } catch (e) { setError(msg(e)); return null } },
    update: (id, p) => run(() => store.update(id, p)),
    createMany: (list) => run(async () => { for (let k = 0; k < list.length; k += 200) await store.insertMany(list.slice(k, k + 200)) }),
    deleteForever: (ids) => run(async () => { for (const id of ids) await store.remove(id); select(null) }),
    removeMany: (ids) => run(async () => {
      for (const id of ids) {
        const it = items.find((i) => i.id === id)
        if (it && it.source !== 'manual' && it.external_id) await store.update(id, { status: 'ignorado' }); else await store.remove(id)
      }
      select(null)
    }),
    editSeries: async (it, change, scope) => {
      const patch = diffForSeries(it, change)
      const { targets, rules } = planSeriesEdit(items, it, patch, scope, settings)
      await run(async () => {
        await patchSettings({ seriesRules: rules })
        for (const t of targets) {
          // o item editado recebe tudo (inclusive a data); os outros só o que vale para a série
          if (t.id === it.id) await store.update(t.id, { ...change, needs_confirmation: false })
          else await store.update(t.id, { ...stripStart(patch), due_at: applyPatch({ due_at: t.due_at }, patch).due_at })
        }
      })
      if (scope !== 'este' && targets.length > 1) setNotice(`${targets.length} repetições atualizadas`)
    },
    setSeriesEnd: (it, end) => run(async () => {
      const old = settings.seriesEnds?.[seriesKey(it)] ?? null
      const next = await patchSettings((latest) => ({ seriesEnds: withSeriesEnd(latest.seriesEnds, it, end) }))
      const all = (await store.list(true)).filter((i) => seriesKey(i) === seriesKey(it))
      const nowMs = Date.now()
      if (end) {
        // esconde na hora as repetições depois do fim (a próxima sincronização também não traz)
        const hide = all.filter((i) => i.status === 'pendente' && pastSeriesEnd(i, next.seriesEnds))
        for (const i of hide) await store.update(i.id, { status: 'ignorado' })
        if (hide.length) setNotice(hide.length === 1 ? '1 repetição escondida' : `${hide.length} repetições escondidas`)
      } else if (old) {
        // tirou o fim: as repetições futuras que o fim tinha escondido voltam
        const back = all.filter((i) => i.status === 'ignorado' && pastSeriesEnd(i, { [seriesKey(it)]: old }) && new Date(i.due_at).getTime() > nowMs)
        for (const i of back) await store.update(i.id, { status: 'pendente' })
        if (back.length) setNotice(back.length === 1 ? '1 repetição voltou' : `${back.length} repetições voltaram`)
      }
    }),
    // itens de integrações são só escondidos (senão voltariam na próxima sincronização)
    remove: (id) => run(async () => {
      const it = items.find((i) => i.id === id)
      if (it && it.source !== 'manual' && it.external_id) await store.update(id, { status: 'ignorado' }); else await store.remove(id)
      select(null)
    }),
    toggleDone: (i) => {
      if (i.status !== 'feito') playSound('feito')
      return run(() => store.update(i.id, i.status === 'feito'
        ? { status: 'pendente', completed_at: null }
        : { status: 'feito', completed_at: new Date().toISOString() }))
    },
    markMissed: (i, reason, justification) => run(() => store.update(i.id, {
      status: 'perdido', missed_reason: reason, justification: justification.trim() || null, completed_at: new Date().toISOString(), needs_confirmation: false,
    })),
    reopen: (i) => run(() => store.update(i.id, { status: 'pendente', completed_at: null, missed_reason: null, justification: null })),
    missed, openMissed,
    saveSettings: async (patch) => {
      const keys = Object.keys(typeof patch === 'function' ? patch(settings) : patch)
      let next = { ...settings, ...(typeof patch === 'function' ? patch(settings) : patch) }
      try { next = await patchSettings(patch) } catch (e) { setError(msg(e)) }
      // regras mudaram: some na hora com o que agora deve ser ignorado
      if (keys.includes('detector') || keys.includes('rules')) {
        const hide = itemsToHide(items, next)
        if (hide.length) {
          await run(async () => { for (const i of hide) await store.update(i.id, { status: 'ignorado' }) })
          setNotice(hide.length === 1 ? `1 prazo do Gmail foi escondido pelas novas regras` : `${hide.length} prazos do Gmail foram escondidos pelas novas regras`)
        }
      }
    },
    reanalyzeMail: async () => {
      saveAccounts(loadAccounts().map((a) => ({ ...a, lastUid: 0, uidValidity: 0 })))
      const r = await syncNow()
      if (r) setNotice(r.created ? `${r.created} prazo(s) novo(s) encontrado(s) nos e-mails antigos` : 'nenhum prazo novo nos últimos 14 dias')
    },
    onSignOut, connOwner: owner,
    syncing, lastSync, syncNow, integrationsTick, bumpIntegrations: () => setTick((x) => x + 1),
  }), [store, patchSettings, items, settings, sessions, loadSessions, books, readingLogs, loadBooks, loading, error, notice, now, view, selectedId, form, missed, run, onSignOut, owner, syncing, lastSync, syncNow, integrationsTick])

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}

const msg = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e))
