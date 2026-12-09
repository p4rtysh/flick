import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readCloudConfig } from './cloud'
import { DEFAULT_SETTINGS, type ExternalItem, type Item, type NewItem, type Settings, type StudySession } from './types'
import { addDays, startOfDay } from './logic'
import type { Book, ReadingLog } from './books'

export interface Store {
  kind: 'local' | 'supabase'
  /** includeIgnored = traz também os apagados de integrações (para não recriar) */
  list(includeIgnored?: boolean): Promise<Item[]>
  create(item: NewItem): Promise<Item>
  insertMany(items: ExternalItem[]): Promise<void>
  update(id: string, patch: Partial<Item>): Promise<void>
  remove(id: string): Promise<void>
  getSettings(): Promise<Settings>
  saveSettings(s: Settings): Promise<void>
  /** grava só o que mudou, em cima da versão mais recente salva (outro aparelho pode ter mudado o resto) */
  patchSettings(patch: SettingsPatch): Promise<Settings>
  /** sessões do cronômetro a partir de uma data */
  listSessions(since: Date): Promise<StudySession[]>
  addSession(s: Omit<StudySession, 'id'>): Promise<void>
  /** laboratório de leituras */
  listBooks(): Promise<Book[]>
  saveBook(b: Book): Promise<void>
  removeBook(id: string): Promise<void>
  listReadingLogs(since: Date): Promise<ReadingLog[]>
  addReadingLog(l: Omit<ReadingLog, 'id'>): Promise<void>
  removeReadingLog(id: string): Promise<void>
}

/** um pedaço dos ajustes, ou uma função que calcula o pedaço a partir da versão mais recente */
export type SettingsPatch = Partial<Settings> | ((latest: Settings) => Partial<Settings>)

const mergeSettings = (s: Partial<Settings> | null | undefined): Settings => ({
  ...DEFAULT_SETTINGS, ...(s ?? {}),
  leadTimes: { ...DEFAULT_SETTINGS.leadTimes, ...(s?.leadTimes ?? {}) },
  detector: { ...DEFAULT_SETTINGS.detector, ...(s?.detector ?? {}) },
})

const blank = (n: NewItem): Item => ({
  id: crypto.randomUUID(), source: n.source ?? 'manual', external_id: null, subtitle: n.subtitle ?? null,
  title: n.title, type: n.type, due_at: n.due_at, duration_min: n.duration_min, status: 'pendente',
  priority: n.priority, link: n.link ?? null, notes: n.notes ?? null, needs_confirmation: false,
  completed_at: null, created_at: new Date().toISOString(), account: null, missed_reason: null, justification: null,
  ...(n.course !== undefined ? { course: n.course } : {}),
})
const fromExternal = (e: ExternalItem): Item => ({
  ...blank(e), source: e.source, external_id: e.external_id, account: e.account,
  needs_confirmation: e.needs_confirmation ?? false, status: e.status ?? 'pendente', completed_at: e.completed_at ?? null,
})

// ---------------------------------------------------------------- local
const DEMO_TITLES = new Set(['Assessment Orbita', 'Entrevista com recrutadora', 'Leitura: Banco de Dados, cap. 3', 'Lista de exercícios de Estatística',
  'Prova de Estatística', 'Trabalho de Java', 'Seminário de Engenharia de Software', 'Palestra sobre IA', 'Quiz de Algoritmos', 'Teste técnico Acme'])
/** Prazos de exemplo que vêm na primeira abertura (criados à meia-noite, com títulos conhecidos). */
export function isDemoItem(i: Item) {
  const c = new Date(i.created_at)
  return DEMO_TITLES.has(i.title) && c.getHours() === 0 && c.getMinutes() === 0 && c.getSeconds() === 0
}
// flick.settings = ajustes do MODO SEM CONTA (os dados dele). Os ajustes da conta NUNCA ficam guardados no
// aparelho: só o tema (flick.theme), para abrir sem piscar. Bug antigo: a conta copiava os ajustes dela
// para flick.settings e, depois de sair, o modo sem conta mostrava nome, cursos e regras da pessoa.
const K_ITEMS = 'flick.items', K_SETTINGS = 'flick.settings', K_THEME = 'flick.theme'
const rememberTheme = (s: Settings) => { try { localStorage.setItem(K_THEME, s.theme) } catch { /* */ } }

function demoItems(): Item[] {
  const now = new Date(), today = startOfDay(now)
  const at = (days: number, h: number, m = 0) => { const d = addDays(today, days); d.setHours(h, m, 0, 0); return d.toISOString() }
  const created = addDays(today, -8).toISOString()
  const mk = (p: Partial<Item> & Pick<Item, 'title' | 'type' | 'due_at'>): Item => ({
    ...blank({ title: p.title, type: p.type, due_at: p.due_at, duration_min: 60, priority: 2 }), created_at: created, ...p,
  })
  return [
    mk({ title: 'Assessment Orbita', subtitle: 'Processo seletivo · Estágio em Dados', type: 'assessment', due_at: at(0, 23, 59), duration_min: 90, priority: 1, source: 'gmail', needs_confirmation: true,
      notes: '"Você avançou para a etapa de assessment! O teste expira em 72 horas a partir do recebimento..."', link: 'https://mail.google.com' }),
    mk({ title: 'Entrevista com recrutadora', subtitle: 'Google Meet', type: 'evento', due_at: at(0, 14), duration_min: 45, priority: 3, source: 'gcal' }),
    mk({ title: 'Leitura: Banco de Dados, cap. 3', type: 'atividade', due_at: at(1, 23, 59), duration_min: 45, priority: 3, source: 'manual' }),
    mk({ title: 'Lista de exercícios de Estatística', type: 'atividade', due_at: at(1, 18), duration_min: 60, priority: 2 }),
    mk({ title: 'Prova de Estatística', type: 'prova', due_at: at(5, 19), duration_min: 120, priority: 1, source: 'manual' }),
    mk({ title: 'Trabalho de Java', type: 'atividade', due_at: at(6, 23, 59), duration_min: 120, priority: 2, source: 'manual' }),
    mk({ title: 'Seminário de Engenharia de Software', type: 'atividade', due_at: at(5, 10), duration_min: 120, priority: 2 }),
    mk({ title: 'Palestra sobre IA', type: 'evento', due_at: at(9, 19), duration_min: 90, priority: 3 }),
    mk({ title: 'Quiz de Algoritmos', type: 'atividade', due_at: at(-2, 23, 59), duration_min: 30, priority: 2, status: 'feito', completed_at: at(-2, 20) }),
    mk({ title: 'Teste técnico Acme', type: 'assessment', due_at: at(-1, 18), duration_min: 120, priority: 1, status: 'feito', completed_at: at(-1, 15), source: 'gmail' }),
  ]
}

class LocalStore implements Store {
  kind = 'local' as const
  private read(): Item[] {
    try { const raw = localStorage.getItem(K_ITEMS); if (raw) return JSON.parse(raw) } catch { /* vazio */ }
    const seed = demoItems(); this.write(seed); return seed
  }
  private write(items: Item[]) { try { localStorage.setItem(K_ITEMS, JSON.stringify(items)) } catch { /* sem espaço */ } }
  async list(includeIgnored = false) { const all = this.read(); return includeIgnored ? all : all.filter((i) => i.status !== 'ignorado') }
  async create(n: NewItem) { const it = blank(n); this.write([...this.read(), it]); return it }
  private readSessions(): StudySession[] { try { return JSON.parse(localStorage.getItem('flick.sessions') || '[]') } catch { return [] } }
  async listSessions(since: Date) { return this.readSessions().filter((x) => new Date(x.started_at) >= since) }
  private rj<T>(k: string): T[] { try { return JSON.parse(localStorage.getItem(k) || '[]') } catch { return [] } }
  private wj(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* */ } }
  async listBooks() { return this.rj<Book>('flick.books') }
  async saveBook(b: Book) { const all = this.rj<Book>('flick.books'); this.wj('flick.books', all.some((x) => x.id === b.id) ? all.map((x) => (x.id === b.id ? b : x)) : [...all, b]) }
  async removeBook(id: string) { this.wj('flick.books', this.rj<Book>('flick.books').filter((x) => x.id !== id)); this.wj('flick.readlogs', this.rj<ReadingLog>('flick.readlogs').filter((x) => x.book_id !== id)) }
  async listReadingLogs(since: Date) { const k = since.toISOString().slice(0, 10); return this.rj<ReadingLog>('flick.readlogs').filter((x) => x.day >= k) }
  async addReadingLog(l: Omit<ReadingLog, 'id'>) { this.wj('flick.readlogs', [...this.rj<ReadingLog>('flick.readlogs'), { ...l, id: crypto.randomUUID() }]) }
  async removeReadingLog(id: string) { this.wj('flick.readlogs', this.rj<ReadingLog>('flick.readlogs').filter((x) => x.id !== id)) }
  async addSession(s: Omit<StudySession, 'id'>) {
    const all = [...this.readSessions(), { ...s, id: crypto.randomUUID() }].slice(-3000)
    try { localStorage.setItem('flick.sessions', JSON.stringify(all)) } catch { /* sem espaço */ }
  }
  async insertMany(items: ExternalItem[]) {
    const cur = this.read(); const keys = new Set(cur.map((i) => `${i.source}|${i.external_id}`))
    this.write([...cur, ...items.filter((e) => !keys.has(`${e.source}|${e.external_id}`)).map(fromExternal)])
  }
  async update(id: string, patch: Partial<Item>) { this.write(this.read().map((i) => (i.id === id ? { ...i, ...patch } : i))) }
  async remove(id: string) { this.write(this.read().filter((i) => i.id !== id)) }
  async getSettings() { try { return mergeSettings(JSON.parse(localStorage.getItem(K_SETTINGS) || 'null')) } catch { return mergeSettings(null) } }
  async saveSettings(s: Settings) { rememberTheme(s); try { localStorage.setItem(K_SETTINGS, JSON.stringify(s)) } catch { /* */ } }
  async patchSettings(patch: SettingsPatch) { const cur = await this.getSettings(); const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) }; await this.saveSettings(next); return next }
}

// ---------------------------------------------------------------- supabase
class SupabaseStore implements Store {
  kind = 'supabase' as const
  private sb: SupabaseClient
  constructor(sb: SupabaseClient) { this.sb = sb }
  async list(includeIgnored = false) {
    let q = this.sb.from('items').select('*').order('due_at')
    if (!includeIgnored) q = q.neq('status', 'ignorado')
    const { data, error } = await q
    if (error) throw error
    return data as Item[]
  }
  async insertMany(items: ExternalItem[]) {
    if (!items.length) return
    const { data: u } = await this.sb.auth.getUser()
    if (!u.user) return
    const rows = items.map((e) => ({ ...e, user_id: u.user!.id }))
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await this.sb.from('items').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,source,external_id', ignoreDuplicates: true })
      if (error) throw error
    }
  }
  async create(n: NewItem) {
    const { data, error } = await this.sb.from('items').insert({ source: 'manual', ...n }).select().single()
    if (error) throw error
    return data as Item
  }
  private missing(e: { message: string }, t: string) { return new RegExp(t).test(e.message) }
  async listBooks() {
    const { data, error } = await this.sb.from('books').select('*').order('created_at')
    if (error) { if (this.missing(error, 'books')) return []; throw error }
    return (data ?? []) as Book[]
  }
  async saveBook(b: Book) {
    const { error } = await this.sb.from('books').upsert(b, { onConflict: 'id' })
    if (error) throw new Error(this.missing(error, 'books') ? 'Rode a migração 009 no Supabase para salvar os livros.' : error.message)
  }
  async removeBook(id: string) { const { error } = await this.sb.from('books').delete().eq('id', id); if (error) throw error }
  async removeReadingLog(id: string) { const { error } = await this.sb.from('reading_logs').delete().eq('id', id); if (error) throw error }
  async listReadingLogs(since: Date) {
    const { data, error } = await this.sb.from('reading_logs').select('id,book_id,day,pages,minutes').gte('day', since.toISOString().slice(0, 10)).order('day')
    if (error) { if (this.missing(error, 'reading_logs')) return []; throw error }
    return (data ?? []) as ReadingLog[]
  }
  async addReadingLog(l: Omit<ReadingLog, 'id'>) {
    const { error } = await this.sb.from('reading_logs').insert(l)
    if (error) throw new Error(this.missing(error, 'reading_logs') ? 'Rode a migração 009 no Supabase para salvar as leituras.' : error.message)
  }
  async listSessions(since: Date) {
    const { data, error } = await this.sb.from('study_sessions').select('id,item_id,course,started_at,minutes').gte('started_at', since.toISOString()).order('started_at')
    if (error) { if (/study_sessions/.test(error.message)) return [] ; throw error } // migração 007 ainda não rodou
    return (data ?? []) as StudySession[]
  }
  async addSession(s: Omit<StudySession, 'id'>) {
    const { error } = await this.sb.from('study_sessions').insert(s)
    if (error) throw new Error(/study_sessions/.test(error.message) ? 'Rode a migração 007 no Supabase para salvar o tempo de estudo.' : error.message)
  }
  async update(id: string, patch: Partial<Item>) {
    const { error } = await this.sb.from('items').update(patch).eq('id', id)
    if (error) throw error
  }
  async remove(id: string) {
    const { error } = await this.sb.from('items').delete().eq('id', id)
    if (error) throw error
  }
  /** leva prazos e ajustes do modo local para a conta (não duplica: usa o mesmo id) */
  async importAll(items: Item[], settings: Settings | null) {
    const { data: u } = await this.sb.auth.getUser()
    if (!u.user) throw new Error('não está logado')
    const rows = items.map((i) => ({ ...i, user_id: u.user!.id }))
    for (let k = 0; k < rows.length; k += 200) {
      const { error } = await this.sb.from('items').upsert(rows.slice(k, k + 200), { onConflict: 'id', ignoreDuplicates: true })
      if (error) throw error
    }
    if (settings) {
      const { data } = await this.sb.from('settings').select('user_id').maybeSingle()
      if (!data) await this.saveSettings(settings)
    }
  }
  async getSettings() {
    const { data } = await this.sb.from('settings').select('data').maybeSingle()
    const s = mergeSettings(data?.data as Partial<Settings> | undefined)
    rememberTheme(s)
    return s
  }
  async saveSettings(s: Settings) {
    rememberTheme(s)
    const { data: u } = await this.sb.auth.getUser()
    if (!u.user) return
    const { error } = await this.sb.from('settings').upsert({ user_id: u.user.id, data: s, updated_at: new Date().toISOString() })
    if (error) throw error
  }
  async patchSettings(patch: SettingsPatch) {
    const cur = await this.getSettings()
    const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) }
    await this.saveSettings(next)
    return next
  }
}

// ---------------------------------------------------------------- escolha
// o Supabase que a pessoa conectou neste aparelho (Ajustes → Conexões → Sincronização); trocar recarrega o app.
// initCloud() roda no main.tsx depois de restoreVault (no PC o endereço pode estar só no arquivo do app).
export let supabase: SupabaseClient | null = null
export let remoteStore: SupabaseStore | null = null
export function initCloud() {
  cleanLeakedSettingsOnce()
  const cloud = readCloudConfig()
  supabase = cloud ? createClient(cloud.url, cloud.key) : null
  remoteStore = supabase ? new SupabaseStore(supabase) : null
}
export const localStore = new LocalStore()

/** Tema salvo, lido antes de carregar o resto (evita "piscar" no tema errado). */
export function cachedTheme(): Settings['theme'] {
  try { return (localStorage.getItem(K_THEME) as Settings['theme'] | null) ?? mergeSettings(JSON.parse(localStorage.getItem(K_SETTINGS) || 'null')).theme } catch { return 'claro' }
}

/** Uma vez por aparelho: se uma conta já foi usada aqui, flick.settings pode ser a cópia dos ajustes DELA
 *  (bug antigo). Apaga: o modo sem conta volta aos ajustes padrão; a conta não perde nada (está no Supabase). */
export function cleanLeakedSettingsOnce(ls: Storage = localStorage) {
  try {
    if (ls.getItem('flick.settingsLeakFixed')) return
    const usedAccount = !!ls.getItem('flick.supabase') || ls.getItem('flick.mode') === 'cloud' || Object.keys(ls).some((k) => k.startsWith('sb-') || k.startsWith('flick.migrated.'))
    if (usedAccount) { const s = ls.getItem(K_SETTINGS); if (s) { try { ls.setItem(K_THEME, (JSON.parse(s) as Settings).theme) } catch { /* */ } } ls.removeItem(K_SETTINGS) }
    ls.setItem('flick.settingsLeakFixed', '1')
  } catch { /* */ }
}

/** Ao sair da conta: apaga do aparelho o que era da conta (o resto já é separado por conta ou é do modo sem conta). */
export function forgetAccountOnDevice(ls: Storage = localStorage) {
  for (const k of ['flick.spotify.access', 'flick.pomo']) { try { ls.removeItem(k) } catch { /* */ } }
}
