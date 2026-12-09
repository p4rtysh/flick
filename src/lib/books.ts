// Laboratório de leituras: estante pessoal, páginas por dia, previsão de término, metas.
// (testando no Flick as ideias do Estante)

export type BookStatus = 'lendo' | 'quero' | 'lido' | 'abandonado'
export type Quote = { id: string; text: string; page?: number | null }
export type Book = {
  id: string
  title: string
  author: string | null
  pages: number | null
  cover_url: string | null
  status: BookStatus
  current_page: number
  started_at: string | null // AAAA-MM-DD
  finished_at: string | null
  rating: number | null
  review: string | null
  quotes: Quote[]
  due_at: string | null
  item_id: string | null
  created_at: string
}
export type ReadingLog = { id: string; book_id: string; day: string; pages: number; minutes: number | null }
export type ReadingGoals = { year: number; month: number; week: number }

export const DEFAULT_GOALS: ReadingGoals = { year: 6000, month: 500, week: 120 }
export const STATUS_LABEL: Record<BookStatus, string> = { lendo: 'lendo', quero: 'quero ler', lido: 'lido', abandonado: 'abandonei' }
/** tempo médio por página (para quem não usou o cronômetro) e por vídeo curto */
export const MIN_PER_PAGE = 2
export const SHORT_VIDEO_SEC = 20

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }

export function blankBook(p: Partial<Book> = {}): Book {
  return { id: crypto.randomUUID(), title: '', author: null, pages: null, cover_url: null, status: 'quero', current_page: 0, started_at: null, finished_at: null, rating: null, review: null, quotes: [], due_at: null, item_id: null, created_at: new Date().toISOString(), ...p }
}

export const progress = (b: Book) => (b.pages ? Math.min(100, Math.round((b.current_page / b.pages) * 100)) : 0)

/**
 * Ritmo (páginas/dia).
 * - Com registros: páginas registradas nos últimos 14 dias ÷ dias desde o primeiro registro (no máximo 14).
 *   O "ponto de partida" (onde você já estava ao começar a usar o Flick) não conta como lido no dia.
 * - Sem registros, mas com "comecei em": média desde que começou (página atual ÷ dias).
 */
export function pace(b: Book, logs: ReadingLog[], now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const mine = logs.filter((l) => l.book_id === b.id)
  if (mine.length) {
    const from = new Date(today); from.setDate(from.getDate() - 13)
    const first = parseDay(mine.map((l) => l.day).sort()[0])
    const since = first > from ? first : from
    const days = Math.max(1, Math.round((today.getTime() - since.getTime()) / 86_400_000) + 1)
    return mine.filter((l) => parseDay(l.day) >= since).reduce((n, l) => n + l.pages, 0) / days
  }
  if (b.started_at && b.current_page > 0) {
    const days = Math.round((today.getTime() - parseDay(b.started_at).getTime()) / 86_400_000) + 1
    return days > 1 ? b.current_page / days : 0 // começou hoje: ainda não dá para saber o ritmo
  }
  return 0
}

/** De onde vem o ritmo, para a frase do card. */
export const paceSource = (b: Book, logs: ReadingLog[]) => (logs.some((l) => l.book_id === b.id) ? 'registros' : b.started_at ? 'inicio' : null)

/** "No ritmo atual, você termina dia X." */
export function forecast(b: Book, logs: ReadingLog[], now = new Date()): Date | null {
  if (!b.pages || b.current_page >= b.pages) return null
  const p = pace(b, logs, now)
  if (p <= 0) return null
  const d = new Date(now); d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + Math.ceil((b.pages - b.current_page) / p))
  return d
}

/** Páginas lidas desde uma data (todas as leituras). */
export const pagesSince = (logs: ReadingLog[], since: Date) => logs.filter((l) => parseDay(l.day) >= since).reduce((n, l) => n + l.pages, 0)
export const pagesByDay = (logs: ReadingLog[]) => logs.reduce<Record<string, number>>((m, l) => { m[l.day] = (m[l.day] ?? 0) + l.pages; return m }, {})

export type BookSource = 'Google Books' | 'Open Library' | 'BrasilAPI' | 'Wikidata' | 'Internet Archive'
export type BookHit = Partial<Book> & { source: BookSource; isbn?: string | null }

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const isbnOf = (q: string) => { const d = q.replace(/[^0-9Xx]/g, ''); return d.length === 10 || d.length === 13 ? d : null }
const https = (u?: string | null) => (u ? u.replace(/^http:\/\//, 'https://') : null)

/** avisa a tela quando o Google recusou por cota (sem chave, a cota é dividida com todo mundo) */
export const searchInfo = { googleQuota: false }

async function googleBooks(q: string, key?: string | null): Promise<BookHit[]> {
  const k = key ? `&key=${encodeURIComponent(key)}` : ''
  const get = async (lang: boolean) => (await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=12&printType=books${lang ? '&langRestrict=pt' : ''}${k}`)).json()
  let j = await get(true)
  if (j.error) { searchInfo.googleQuota = /quota|rate|limit/i.test(j.error.message ?? '') || j.error.code === 429; if (!key || !searchInfo.googleQuota) return [] }
  if (!j.items?.length) j = await get(false)
  searchInfo.googleQuota = !!j.error && /quota|rate|limit/i.test(j.error.message ?? '')
  return (j.items ?? []).map((it: { volumeInfo: { title?: string; subtitle?: string; authors?: string[]; pageCount?: number; imageLinks?: { thumbnail?: string; smallThumbnail?: string }; industryIdentifiers?: { type: string; identifier: string }[] } }) => {
    const v = it.volumeInfo
    return {
      source: 'Google Books', title: (v.title ?? '') + (v.subtitle ? `: ${v.subtitle}` : ''), author: v.authors?.join(', ') ?? null, pages: v.pageCount || null,
      cover_url: https(v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail), isbn: v.industryIdentifiers?.find((x) => x.type.startsWith('ISBN'))?.identifier ?? null,
    } as BookHit
  })
}

async function openLibrary(q: string): Promise<BookHit[]> {
  const j = await (await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=title,subtitle,author_name,number_of_pages_median,cover_i,language,isbn`)).json()
  const docs: { title?: string; subtitle?: string; author_name?: string[]; number_of_pages_median?: number; cover_i?: number; language?: string[]; isbn?: string[] }[] = j.docs ?? []
  // edições em português primeiro
  docs.sort((a, b) => Number(!!b.language?.includes('por')) - Number(!!a.language?.includes('por')))
  return docs.map((d) => ({
    source: 'Open Library', title: (d.title ?? '') + (d.subtitle ? `: ${d.subtitle}` : ''), author: d.author_name?.join(', ') ?? null, pages: d.number_of_pages_median || null,
    cover_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null, isbn: d.isbn?.[0] ?? null,
  }))
}

/** Wikidata: obras e autores (bom para títulos originais e nomes de autores; quase nunca tem capa). */
async function wikidata(q: string): Promise<BookHit[]> {
  const W = 'https://www.wikidata.org/w/api.php'
  const s = await (await fetch(`${W}?action=query&list=search&srsearch=${encodeURIComponent(`${q} haswbstatement:P50`)}&srlimit=8&format=json&origin=*`)).json()
  const ids: string[] = (s.query?.search ?? []).map((x: { title: string }) => x.title)
  if (!ids.length) return []
  type Claim = { mainsnak: { datavalue?: { value: unknown } } }
  type Ent = { labels?: Record<string, { value: string }>; claims?: Record<string, Claim[]> }
  const g = await (await fetch(`${W}?action=wbgetentities&ids=${ids.join('|')}&props=labels|claims&languages=pt|pt-br|en&format=json&origin=*`)).json()
  const ents = Object.values(g.entities ?? {}) as Ent[]
  const val = (e: Ent, p: string) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value
  const authorIds = [...new Set(ents.flatMap((e) => (e.claims?.P50 ?? []).map((c) => (c.mainsnak.datavalue?.value as { id?: string })?.id).filter(Boolean) as string[]))].slice(0, 40)
  const names: Record<string, string> = {}
  if (authorIds.length) {
    const a = await (await fetch(`${W}?action=wbgetentities&ids=${authorIds.join('|')}&props=labels&languages=pt|pt-br|en&format=json&origin=*`)).json()
    for (const [id, e] of Object.entries(a.entities ?? {}) as [string, Ent][]) names[id] = e.labels?.['pt-br']?.value ?? e.labels?.pt?.value ?? e.labels?.en?.value ?? ''
  }
  return ents.map((e) => {
    const title = e.labels?.['pt-br']?.value ?? e.labels?.pt?.value ?? e.labels?.en?.value ?? ''
    const authors = (e.claims?.P50 ?? []).map((c) => names[(c.mainsnak.datavalue?.value as { id?: string })?.id ?? ''] ?? '').filter(Boolean)
    const pages = Number((val(e, 'P1104') as { amount?: string })?.amount ?? 0) || null
    const isbn = (val(e, 'P212') as string) ?? (val(e, 'P957') as string) ?? null
    return { source: 'Wikidata', title, author: authors.join(', ') || null, pages, cover_url: null, isbn } as BookHit
  }).filter((h) => h.title)
}

/** Internet Archive: acervo digitalizado (livros antigos e de domínio público, com capa). */
async function internetArchive(q: string): Promise<BookHit[]> {
  const query = `title:(${q.replace(/[():"]/g, ' ')}) AND mediatype:texts -collection:arxiv -collection:pubmed`
  const j = await (await fetch(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=language&rows=10&output=json`)).json()
  return (j.response?.docs ?? []).map((d: { identifier: string; title?: string; creator?: string | string[] }) => ({
    source: 'Internet Archive', title: d.title ?? '', author: Array.isArray(d.creator) ? d.creator.slice(0, 3).join(', ') : d.creator ?? null, pages: null,
    cover_url: `https://archive.org/services/img/${d.identifier}`, isbn: null,
  }))
}

const brIsbn = (i?: string | null) => !!i && /^(97865|97885|65|85)/.test(i.replace(/[^0-9X]/gi, ''))

/** ISBN em edições brasileiras (BrasilAPI junta várias bases, inclusive editoras nacionais). */
async function brasilApiIsbn(isbn: string): Promise<BookHit[]> {
  const r = await fetch(`https://brasilapi.com.br/api/isbn/v1/${isbn}`)
  if (!r.ok) return []
  const v = await r.json()
  return [{ source: 'BrasilAPI', title: (v.title ?? '') + (v.subtitle ? `: ${v.subtitle}` : ''), author: v.authors?.join(', ') ?? null, pages: v.page_count || null, cover_url: https(v.cover_url), isbn }]
}

/**
 * Busca em várias fontes ao mesmo tempo e junta os resultados:
 * Google Books + Open Library (por nome/autor) e, se você digitar um ISBN, também a BrasilAPI.
 * Livros repetidos viram um só, completando o que faltar (capa, páginas) com a outra fonte.
 */
export async function searchBooks(q: string, opts: { googleKey?: string | null } = {}): Promise<BookHit[]> {
  if (q.trim().length < 2) return []
  searchInfo.googleQuota = false
  const isbn = isbnOf(q)
  const jobs = [googleBooks(isbn ? `isbn:${isbn}` : q, opts.googleKey), openLibrary(q), ...(isbn ? [brasilApiIsbn(isbn)] : [wikidata(q), internetArchive(q)])]
  const settled = await Promise.allSettled(jobs)
  const all = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  // edição brasileira achada por outra fonte: completa com a BrasilAPI (título certo, páginas, editora)
  if (!isbn) {
    const br = [...new Set(all.filter((h) => brIsbn(h.isbn)).map((h) => h.isbn!.replace(/[^0-9X]/gi, '')))].slice(0, 3)
    const extra = await Promise.allSettled(br.map(brasilApiIsbn))
    for (const r of extra) if (r.status === 'fulfilled') all.unshift(...r.value)
  }
  if (!all.length && settled.every((r) => r.status === 'rejected')) throw new Error('sem conexão com as fontes')
  const order: BookSource[] = isbn ? ['BrasilAPI', 'Google Books', 'Open Library'] : ['BrasilAPI', 'Google Books', 'Open Library', 'Wikidata', 'Internet Archive']
  // junta repetidos: mesmo ISBN, ou mesmo título + sobrenome do autor; uma fonte completa a outra
  const merged: BookHit[] = []
  const byKey = new Map<string, BookHit>()
  const isbnKey = (h: BookHit) => (h.isbn ? `isbn:${h.isbn.replace(/[^0-9X]/gi, '')}` : null)
  const titleKey = (h: BookHit) => `${norm(h.title!).slice(0, 40)}|${norm(h.author ?? '').split(' ').pop() ?? ''}`
  for (const src of order) for (const h of all.filter((x) => x.source === src && x.title)) {
    const ik = isbnKey(h), tk = titleKey(h)
    const cur = (ik && byKey.get(ik)) || byKey.get(tk)
    if (cur) {
      cur.cover_url ??= h.cover_url; cur.pages ??= h.pages; cur.author ??= h.author; cur.isbn ??= h.isbn
    } else { const n = { ...h }; merged.push(n); byKey.set(tk, n); if (ik) byKey.set(ik, n) }
    if (ik && !byKey.has(ik)) byKey.set(ik, (byKey.get(tk))!)
  }
  return merged.slice(0, 20)
}

/** Foto da capa → imagem pequena (até 360px de altura, JPEG) guardada junto do livro. */
export async function coverFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('não consegui abrir essa imagem')); i.src = url })
    const h = Math.min(360, img.naturalHeight), w = Math.round(img.naturalWidth * (h / img.naturalHeight))
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)
    return c.toDataURL('image/jpeg', 0.82)
  } finally { URL.revokeObjectURL(url) }
}
