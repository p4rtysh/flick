// Detector de e-mails de processos seletivos + leitura de prazos escritos no texto.
// Funções puras (sem rede), por isso dá para testar tudo em detector.test.ts.
import type { CustomRule, ItemType, Priority, Settings } from '../types'

export type MailInput = {
  id: string
  messageId: string
  account: string
  from: string // e-mail do remetente
  fromName: string
  subject: string
  body: string // texto puro
  date: Date // quando chegou
}

export type Detection = {
  match: boolean
  reason: string
  score: number
  type: ItemType
  priority: Priority
  title: string
  subtitle: string
  due: Date
  dueFound: boolean
}

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** O termo precisa começar uma palavra: "vaga" pega "vagas", mas "dj" não pega "adjetivo". */
export function hasTerm(text: string, term: string) {
  const t = norm(term).trim()
  if (!t) return false
  return new RegExp(`(^|[^a-z0-9])${escapeRx(t)}`).test(text)
}

const GENERIC_DOMAINS = ['gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.br',
  'icloud.com', 'me.com', 'bol.com.br', 'uol.com.br', 'terra.com.br', 'ig.com.br', 'proton.me', 'protonmail.com']

const ASSESSMENT_RX = /\b(assessment|teste tecnico|teste online|teste de|desafio|case|hackerrank|codility|testgorilla|coderbyte|avaliacao online|prova online|etapa de testes?)\b/
const INTERVIEW_RX = /\b(entrevista|interview|bate[- ]papo|conversa com)\b/
const REJECT_RX = /\b(infelizmente|nao seguiremos|nao avancou|outro candidato|unfortunately|not moving forward)\b/

export function cleanSubject(s: string) {
  return s.replace(/^\s*((re|fw|fwd|enc|res)\s*:\s*)+/i, '').trim() || '(sem assunto)'
}

function ruleMatches(r: CustomRule, m: MailInput) {
  if (!r.on || !r.contains.trim()) return false
  if (r.account && r.account !== m.account) return false
  const hay = r.field === 'from' ? norm(`${m.fromName} <${m.from}>`) : norm(m.subject)
  return hay.includes(norm(r.contains.trim()))
}

export function detect(m: MailInput, s: Settings): Detection {
  const subject = norm(m.subject)
  const head = norm(m.body.slice(0, 3000))
  const all = `${subject}\n${head}`
  const base = { title: cleanSubject(m.subject), subtitle: m.fromName || m.from }
  const dl = extractDeadline(`${m.subject}\n${m.body}`, m.date)
  const due = dl ?? defaultDue(m.date)
  const no = (reason: string, score = 0): Detection => ({ ...base, match: false, reason, score, type: 'outro', priority: 2, due, dueFound: !!dl })

  // 1) regras próprias têm prioridade e valem mesmo com o detector desligado
  const rule = s.rules.find((r) => ruleMatches(r, m))
  if (rule) return { ...base, match: true, reason: `regra: ${rule.name}`, score: 99, type: rule.type, priority: rule.priority, due, dueFound: !!dl }

  const d = s.detector
  if (!d.on) return no('detector desligado')
  if (d.ignore.some((w) => hasTerm(all, w))) return no('ignorado')
  if (REJECT_RX.test(all)) return no('retorno negativo')

  let score = 0
  const reasons: string[] = []
  const fromAll = norm(`${m.fromName} ${m.from}`)
  const platform = d.platforms.find((p) => hasTerm(fromAll, p) || hasTerm(all, p))
  if (platform) { score += 3; reasons.push(platform) }
  const kwSubject = d.keywords.filter((k) => hasTerm(subject, k))
  const kwBody = d.keywords.filter((k) => !hasTerm(subject, k) && hasTerm(head, k))
  score += Math.min(4, kwSubject.length * 2) + Math.min(2, kwBody.length)
  reasons.push(...kwSubject, ...kwBody.slice(0, 2))
  const domain = m.from.split('@')[1]?.toLowerCase() ?? ''
  if (domain && !GENERIC_DOMAINS.includes(domain)) { score += 1 }
  if (score < 3) return no('pontuação baixa', score)

  let type: ItemType = 'outro', priority: Priority = 2
  if (ASSESSMENT_RX.test(all)) { type = 'assessment'; priority = 1 }
  else if (INTERVIEW_RX.test(all) && dl) { type = 'evento'; priority = 1 }
  return { ...base, match: true, reason: reasons.join(', '), score, type, priority, due, dueFound: !!dl }
}

/** Sem prazo escrito: 3 dias depois de chegar, às 23h59 (e o app pede para confirmar). */
export function defaultDue(received: Date) {
  const d = new Date(received); d.setDate(d.getDate() + 3); d.setHours(23, 59, 0, 0); return d
}

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const WEEKDAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
const DEADLINE_WORDS = /(prazo|ate|expira|expiram|limite|deadline|valido|disponivel|encerra|termina|due|until|by)\W*$/

type Cand = { date: Date; idx: number }

/** Procura o prazo no texto (português e um pouco de inglês). Devolve o mais cedo no futuro. */
export function extractDeadline(raw: string, received: Date): Date | null {
  const t = norm(raw).replace(/\s+/g, ' ')
  const cands: Cand[] = []
  const at = (d: Date, h?: string, mi?: string) => {
    if (h !== undefined) d.setHours(Math.min(23, Number(h)), mi ? Math.min(59, Number(mi)) : 0, 0, 0)
    else d.setHours(23, 59, 0, 0)
    return d
  }
  const TIME = String.raw`(?:\s*(?:,|-)?\s*(?:as|ate as|a partir das)\s*(\d{1,2})(?:\s*[:h]\s*(\d{2}))?\s*h?)?`

  // relativo: "expira em 72 horas", "você tem 5 dias", "nas próximas 48h", "within 3 days"
  for (const m of t.matchAll(/(?:em|nas proximas|nos proximos|dentro de|prazo de|voce tem|tera|terao|within|in the next|next)\s+(\d{1,3})\s*(horas?|hrs?|h\b|dias?(?: uteis)?|days?|hours?)/g)) {
    const n = Number(m[1]), unit = m[2]
    if (!n) continue
    const isDay = /^d/.test(unit)
    cands.push({ date: new Date(received.getTime() + n * (isDay ? 86_400_000 : 3_600_000)), idx: m.index ?? 0 })
  }
  // 12/12, 12/12/2026, 12/12 às 23h59
  for (const m of t.matchAll(new RegExp(String.raw`\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b` + TIME, 'g'))) {
    const day = Number(m[1]), mon = Number(m[2]) - 1
    if (day < 1 || day > 31 || mon < 0 || mon > 11) continue
    let year = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : received.getFullYear()
    let d = at(new Date(year, mon, day), m[4], m[5])
    if (!m[3] && d.getTime() < received.getTime() - 86_400_000) { year += 1; d = at(new Date(year, mon, day), m[4], m[5]) }
    cands.push({ date: d, idx: m.index ?? 0 })
  }
  // 12 de dezembro (de 2026) às 18h
  for (const m of t.matchAll(new RegExp(String.raw`\b(\d{1,2})\s+de\s+(${MONTHS.join('|')})(?:\s+de\s+(\d{4}))?` + TIME, 'g'))) {
    const mon = MONTHS.indexOf(m[2])
    let year = m[3] ? Number(m[3]) : received.getFullYear()
    let d = at(new Date(year, mon, Number(m[1])), m[4], m[5])
    if (!m[3] && d.getTime() < received.getTime() - 86_400_000) { year += 1; d = at(new Date(year, mon, Number(m[1])), m[4], m[5]) }
    cands.push({ date: d, idx: m.index ?? 0 })
  }
  // até hoje / até amanhã
  for (const m of t.matchAll(new RegExp(String.raw`\bate (hoje|amanha)` + TIME, 'g'))) {
    const d = new Date(received); if (m[1] === 'amanha') d.setDate(d.getDate() + 1)
    cands.push({ date: at(d, m[2], m[3]), idx: m.index ?? 0 })
  }
  // até sexta(-feira)
  for (const m of t.matchAll(new RegExp(String.raw`\bate (?:a |o |esta |este |essa |esse )?(${WEEKDAYS.join('|')})(?:-feira)?` + TIME, 'g'))) {
    const target = WEEKDAYS.indexOf(m[1]); const d = new Date(received)
    let diff = (target - d.getDay() + 7) % 7; if (diff === 0) diff = 7
    d.setDate(d.getDate() + diff)
    cands.push({ date: at(d, m[2], m[3]), idx: m.index ?? 0 })
  }

  const min = received.getTime() - 60 * 60_000, max = received.getTime() + 120 * 86_400_000
  const valid = cands.filter((c) => c.date.getTime() > min && c.date.getTime() < max)
  if (!valid.length) return null
  // preferir datas que vêm logo depois de "prazo", "até", "expira"...
  const near = valid.filter((c) => DEADLINE_WORDS.test(t.slice(Math.max(0, c.idx - 25), c.idx + 4)) || /^(em|nas|nos|dentro|prazo|voce|tera|ate|within|in the|next)/.test(t.slice(c.idx)))
  const pool = near.length ? near : valid
  return pool.reduce((a, b) => (b.date < a.date ? b : a)).date
}
