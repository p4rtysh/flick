// Conexões personalizadas: scripts da própria pessoa (ex.: o portal da faculdade dela) que viram prazos.
// Cada uma é uma pasta em Documentos/Flick/conectores/<id>/ com um conector.json. O app do PC roda o
// comando (src-tauri/src/connectors.rs) e lê o resultado daqui. Guia para quem programa: CONECTORES.md.
import { isBuiltinSource, type ExternalItem, type ItemType, type Priority } from '../types'
import { isTauri } from '../platform'
import { persistVault } from '../vault'

export type Manifest = {
  nome: string
  comando: string[]
  /** de quanto em quanto tempo rodar sozinho (minutos; 0 = só quando apertar "sincronizar") */
  intervaloMin: number
  tempoMaxMin: number
  descricao?: string
}
export type Found = { id: string; manifest: string }
export type Connector = { id: string; text: string } & ({ ok: true; m: Manifest } | { ok: false; error: string })

/** Estado de cada conexão neste aparelho (vai no pacote de conexões da conta). */
export type CustomState = {
  on: boolean
  /** texto do conector.json que a pessoa aprovou; se o arquivo mudar, precisa aprovar de novo */
  approved: string | null
  lastRun?: string | null
  lastError?: string | null
  lastCount?: number | null
  /** últimas linhas do que o script escreveu (para entender um erro) */
  lastLog?: string | null
}
export const CUSTOM_KEY = 'flick.custom'

const TYPES: ItemType[] = ['prova', 'atividade', 'assessment', 'evento', 'entrevista', 'aula', 'aniversario', 'outro']
const ID_RE = /^[a-z0-9-]{1,40}$/

export function parseManifest(id: string, text: string): Connector {
  const bad = (error: string): Connector => ({ id, text, ok: false, error })
  if (!ID_RE.test(id)) return bad('o nome da pasta só pode ter letras minúsculas, números e hífen')
  if (isBuiltinSource(id)) return bad(`"${id}" é um nome reservado do Flick: renomeie a pasta`)
  let j: Record<string, unknown>
  try { j = JSON.parse(text) } catch (e) { return bad(`conector.json não é um JSON válido (${(e as Error).message})`) }
  if (!j || typeof j !== 'object') return bad('conector.json precisa ser um objeto { ... }')
  const comando = j.comando
  if (!Array.isArray(comando) || !comando.length || !comando.every((x) => typeof x === 'string' && x)) return bad('"comando" precisa ser uma lista, ex.: ["python", "coletar.py"]')
  const nome = typeof j.nome === 'string' && j.nome.trim() ? j.nome.trim().slice(0, 60) : id
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const intervaloMin = Math.round(num(j.intervaloMin, 60))
  return {
    id, text, ok: true,
    m: {
      nome, comando: comando as string[],
      intervaloMin: intervaloMin <= 0 ? 0 : Math.max(5, intervaloMin),
      tempoMaxMin: Math.min(30, Math.max(1, Math.round(num(j.tempoMaxMin, 10)))),
      descricao: typeof j.descricao === 'string' ? j.descricao.slice(0, 300) : undefined,
    },
  }
}

export type Parsed = { items: ExternalItem[]; warnings: string[] }

/** Lê o resultado do script: a ÚLTIMA linha da saída que começa com "{" (o resto pode ser log). */
export function parseOutput(source: string, stdout: string, now = new Date()): Parsed {
  const line = stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('{')).pop()
  if (!line) throw new Error('o script não escreveu o resultado (uma linha com { "prazos": [...] })')
  let j: { prazos?: unknown }
  try { j = JSON.parse(line) } catch (e) { throw new Error(`o resultado não é um JSON válido (${(e as Error).message})`) }
  if (!Array.isArray(j.prazos)) throw new Error('o resultado precisa ter "prazos": [ ... ]')
  const items: ExternalItem[] = [], warnings: string[] = []
  const seen = new Set<string>()
  j.prazos.forEach((p: Record<string, unknown>, n: number) => {
    const where = `prazo ${n + 1}`
    if (!p || typeof p !== 'object') { warnings.push(`${where}: não é um objeto`); return }
    const id = typeof p.id === 'number' ? String(p.id) : typeof p.id === 'string' ? p.id.trim() : ''
    if (!id || id.length > 200) { warnings.push(`${where}: falta "id"`); return }
    if (seen.has(id)) { warnings.push(`${where}: "id" repetido (${id})`); return }
    const titulo = typeof p.titulo === 'string' ? p.titulo.trim() : ''
    if (!titulo) { warnings.push(`${where}: falta "titulo"`); return }
    const d = typeof p.prazo === 'string' ? new Date(p.prazo) : null
    if (!d || Number.isNaN(d.getTime())) { warnings.push(`${where} (${titulo}): "prazo" precisa ser uma data como 2026-12-12T23:59:00-03:00`); return }
    seen.add(id)
    const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
    const tipo = TYPES.includes(p.tipo as ItemType) ? (p.tipo as ItemType) : 'outro'
    const prio = [1, 2, 3].includes(p.prioridade as number) ? (p.prioridade as Priority) : 2
    const dur = typeof p.duracaoMin === 'number' && p.duracaoMin > 0 ? Math.min(24 * 60, Math.round(p.duracaoMin)) : 60
    const link = str(p.link, 2000)
    const feito = p.feito === true
    items.push({
      source, external_id: id, account: null,
      title: titulo.slice(0, 300), subtitle: str(p.subtitulo, 300), notes: str(p.notas, 5000),
      link: link && /^https?:\/\//i.test(link) ? link : null,
      type: tipo, priority: prio, duration_min: dur, due_at: d.toISOString(),
      needs_confirmation: p.confirmar === true,
      // entregue na plataforma: o Flick não sabe a hora; conta como no prazo (senão quebraria a sequência "em dia")
      status: feito ? 'feito' : 'pendente', completed_at: feito ? new Date(Math.min(now.getTime(), d.getTime())).toISOString() : null,
    })
  })
  return { items, warnings }
}

// ---------------------------------------------------------------- estado (por aparelho e por conta)
export function loadCustom(): Record<string, CustomState> {
  try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}') } catch { return {} }
}
export function patchCustom(id: string, patch: Partial<CustomState>) {
  const all = loadCustom()
  all[id] = Object.assign({ on: false, approved: null }, all[id], patch)
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(all)) } catch { /* */ }
  persistVault()
}
export function forgetCustom(id: string) {
  const all = loadCustom(); delete all[id]
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(all)) } catch { /* */ }
  persistVault()
}
export const isApproved = (c: Connector, st?: CustomState) => !!st && st.approved === c.text
export const isActive = (c: Connector, st?: CustomState) => c.ok && !!st?.on && isApproved(c, st)

/** Na hora de rodar sozinha? (intervalo 0 = só pelo botão) */
export function isDue(c: Connector, st: CustomState | undefined, now = Date.now()): boolean {
  if (!c.ok || !isActive(c, st) || c.m.intervaloMin <= 0) return false
  const last = st?.lastRun ? new Date(st.lastRun).getTime() : 0
  return now - last >= c.m.intervaloMin * 60_000
}

// ---------------------------------------------------------------- PC (Tauri)
async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}
export async function listConnectors(): Promise<Connector[]> {
  if (!isTauri) return []
  return (await invoke<Found[]>('connectors_list')).map((f) => parseManifest(f.id, f.manifest))
}
export const connectorsDir = () => invoke<string>('connectors_dir')
export const openConnectorsFolder = (id?: string) => invoke<void>('connectors_open_folder', { id: id ?? null })

type RunOut = { code: number | null; stdout: string; stderr: string; timed_out: boolean; ms: number }
const lastLine = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop()?.slice(0, 200) ?? ''
const tail = (s: string, n = 25) => s.split(/\r?\n/).filter((l) => l.trim()).slice(-n).join('\n')

/** Roda uma conexão e devolve os prazos. Anota o resultado (hora, erro, quantos) no estado. */
/** conexões rodando agora: a mesma não roda duas vezes ao mesmo tempo (ex.: "ativar" + a sincronização automática) */
const running = new Set<string>()
export const isRunning = (id: string) => running.has(id)

export async function runConnector(c: Connector, manual = false): Promise<Parsed> {
  if (running.has(c.id)) return { items: [], warnings: [] }
  running.add(c.id)
  const at = new Date().toISOString()
  try {
    if (!c.ok) throw new Error(c.error)
    const r = await invoke<RunOut>('connector_run', { id: c.id, manual })
    const log = tail([r.stderr, r.stdout].filter(Boolean).join('\n'))
    if (r.timed_out) throw Object.assign(new Error(`passou de ${c.m.tempoMaxMin} min e foi interrompido`), { log })
    // erro: a última linha que o script escreveu costuma ser a explicação (ex.: "a sessão expirou...")
    if (r.code !== 0) throw Object.assign(new Error(lastLine(r.stderr) || `o script terminou com erro (código ${r.code ?? '?'})`), { log })
    const parsed = parseOutput(c.id, r.stdout)
    patchCustom(c.id, { lastRun: at, lastError: parsed.warnings.length ? `${parsed.warnings.length} prazo(s) ignorado(s): ${parsed.warnings.slice(0, 3).join('; ')}` : null, lastCount: parsed.items.length, lastLog: log || null })
    return parsed
  } catch (e) {
    const err = e as Error & { log?: string }
    patchCustom(c.id, { lastRun: at, lastError: err.message, lastLog: err.log ?? null })
    throw e
  } finally { running.delete(c.id) }
}
