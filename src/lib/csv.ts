// Importar prazos de uma planilha (CSV do Excel, Google Planilhas, LibreOffice...).
// Tudo aqui é puro (testado em csv.test.ts); a tela fica em pages/Accounts.tsx (ImportCsv).
import type { ExternalItem, ItemType } from './types'

/** Excel no Brasil salva CSV em Windows-1252; o resto em UTF-8. Tenta UTF-8 e cai para 1252 se aparecer "�". */
export function decodeCsv(bytes: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  const text = utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : utf8
  return text.replace(/^\uFEFF/, '')
}

/** Separador: ; (Excel em português), , ou tab — o que mais aparece na primeira linha, fora de aspas. */
export function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const count = (d: string) => { let n = 0, q = false; for (const ch of first) { if (ch === '"') q = !q; else if (!q && ch === d) n++ } return n }
  const best = [';', ',', '\t'].map((d) => [d, count(d)] as const).sort((a, b) => b[1] - a[1])[0]
  return best[1] > 0 ? best[0] : ';'
}

/** CSV com aspas ("a; b" e "" dentro de aspas). Linhas vazias saem. */
export function parseCsv(text: string, delim = detectDelimiter(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') q = false
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === delim) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows.map((r) => r.map((c) => c.trim()))
}

export type CsvMapping = { title: number; date: number; time: number | null; type: number | null; subtitle: number | null; notes: number | null; done: number | null }
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export function guessCsvMapping(headers: string[]): CsvMapping {
  const h = headers.map(norm)
  const find = (rx: RegExp, not: number[] = []) => { const i = h.findIndex((x, n) => rx.test(x) && !not.includes(n)); return i < 0 ? null : i }
  const date = find(/(prazo|entrega|data|vencimento|due|date|quando|dia)/) ?? 1
  const time = find(/^(hora|horario|time)/, [date])
  const title = find(/(titulo|tarefa|atividade|nome|assunto|o que|descricao do|title|task)/, [date]) ?? (date === 0 ? 1 : 0)
  return {
    title, date, time,
    type: find(/^(tipo|categoria|type)/, [title, date]),
    subtitle: find(/(materia|disciplina|curso|projeto|subject|class)/, [title, date]),
    notes: find(/(nota|observa|obs|detalhe|descricao|notes)/, [title, date]),
    done: find(/(feito|conclu|status|entregue|done|ok)/, [title, date]),
  }
}

/** Data em português (12/12/2026, 12/12/26, 12/12, 12-12-2026) ou ISO (2026-12-12), com hora opcional (23:59, 23h59, 9h).
 *  Sem hora: 23h59. Devolve null se não entender. */
export function parseBrDate(dateRaw: string, timeRaw = '', now = new Date()): Date | null {
  const s = `${dateRaw} ${timeRaw}`.trim()
  let y: number, m: number, d: number
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  const br = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/)
  if (iso) { y = +iso[1]; m = +iso[2]; d = +iso[3] }
  else if (br) { d = +br[1]; m = +br[2]; y = br[3] ? (br[3].length === 2 ? 2000 + +br[3] : +br[3]) : now.getFullYear() }
  else return null
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const t = s.slice((iso ?? br)![0].length).match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)/i)
  const hh = t ? +t[1] : 23, mm = t ? +(t[2] ?? 0) : 59
  if (hh > 23 || mm > 59) return null
  const out = new Date(y, m - 1, d, hh, mm)
  return out.getMonth() === m - 1 ? out : null // 31/02 não existe
}

const TYPE_WORDS: [RegExp, ItemType][] = [
  [/prova|exame|teste|avaliacao|simulado/, 'prova'],
  [/entrevista/, 'entrevista'],
  [/assessment|desafio|case/, 'assessment'],
  [/aula/, 'aula'],
  [/aniversario/, 'aniversario'],
  [/evento|reuniao|palestra|compromisso|consulta/, 'evento'],
  [/atividade|trabalho|tarefa|lista|exercicio|entrega|projeto|leitura/, 'atividade'],
]
export function guessType(...texts: string[]): ItemType {
  const t = norm(texts.join(' '))
  return TYPE_WORDS.find(([rx]) => rx.test(t))?.[1] ?? 'atividade'
}
const isDone = (v: string) => /^(sim|s|x|ok|feito|feita|concluid[oa]|entregue|true|1|done|yes|✓|✔)$/.test(norm(v))

/** id estável: o mesmo prazo importado duas vezes não duplica. */
function hash(s: string) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }

export type CsvResult = { items: ExternalItem[]; skipped: { line: number; why: string }[] }

/** Linhas → prazos. `onlyFuture`: prazos que já passaram ficam de fora; senão entram como feitos (não aparecem atrasados). */
export function csvToItems(rows: string[][], map: CsvMapping, opts: { onlyFuture: boolean; now?: Date }): CsvResult {
  const now = opts.now ?? new Date()
  const items: ExternalItem[] = [], skipped: CsvResult['skipped'] = []
  const get = (r: string[], i: number | null) => (i == null ? '' : (r[i] ?? '').trim())
  rows.slice(1).forEach((r, n) => {
    const line = n + 2
    const title = get(r, map.title)
    if (!title) { skipped.push({ line, why: 'sem título' }); return }
    const due = parseBrDate(get(r, map.date), get(r, map.time), now)
    if (!due) { skipped.push({ line, why: `data não entendida ("${get(r, map.date)}")` }); return }
    const done = map.done != null && isDone(get(r, map.done))
    const past = due < now
    if (past && !done && opts.onlyFuture) { skipped.push({ line, why: 'já passou' }); return }
    const feito = done || past
    items.push({
      source: 'manual', external_id: 'csv:' + hash(`${norm(title)}|${due.toISOString()}`), account: null,
      title: title.slice(0, 300), type: guessType(get(r, map.type), title), due_at: due.toISOString(),
      duration_min: 60, priority: 2,
      subtitle: get(r, map.subtitle).slice(0, 300) || null, notes: get(r, map.notes).slice(0, 5000) || null,
      needs_confirmation: false,
      status: feito ? 'feito' : 'pendente', completed_at: feito ? due.toISOString() : null,
    })
  })
  return { items, skipped }
}
