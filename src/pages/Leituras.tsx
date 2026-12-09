import { useEffect, useMemo, useState } from 'react'
import { DateInput } from '../components/DateInput'
import { Icon } from '../components/PixelIcon'
import { useAnimatedClose, useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { addDays, dayLabel, fmtDate } from '../lib/logic'
import { start as startPomo } from '../lib/pomodoro'
import {
  blankBook, coverFromFile, dayKey, searchInfo, DEFAULT_GOALS, MIN_PER_PAGE, pagesByDay, pagesSince, progress, searchBooks, SHORT_VIDEO_SEC, STATUS_LABEL,
  type Book, type BookHit, type BookStatus, type ReadingLog,
} from '../lib/books'
import type { StudySession } from '../lib/types'

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function Leituras() {
  const { books } = useApp()
  const desk = useIsDesktop()
  const [tab, setTab] = useState<'estante' | 'stats'>('estante')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [logFor, setLogFor] = useState<string | null>(null)
  const book = books.find((b) => b.id === open)
  const logBook = books.find((b) => b.id === logFor)

  return (
    <div className={desk ? 'desk-scroll' : 'page'} style={{ gap: 16 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="col" style={{ gap: 2 }}>
          <h1 className="page-title">LEITURAS</h1>
          <span className="small muted">laboratório do Estante ✦</span>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button className={'chip sm' + (tab === 'estante' ? ' on' : '')} onClick={() => setTab('estante')}>estante</button>
          <button className={'chip sm' + (tab === 'stats' ? ' on' : '')} onClick={() => setTab('stats')}>estatísticas</button>
          <button className="btn sm" style={{ marginLeft: 4 }} onClick={() => setAdding(true)}><Icon name="plus" cell={1.5} />livro</button>
        </div>
      </div>
      {tab === 'estante' ? <Shelf onOpen={setOpen} onLog={setLogFor} onAdd={() => setAdding(true)} /> : <Stats />}
      {adding && <AddBook onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); setOpen(id) }} />}
      {book && <BookModal key={book.id} book={book} onClose={() => setOpen(null)} onLog={() => setLogFor(book.id)} />}
      {logBook && <LogModal key={logBook.id} book={logBook} onClose={() => setLogFor(null)} />}
    </div>
  )
}

// ------------------------------------------------------------------ capa
export function Cover({ b, size = 64 }: { b: Pick<Book, 'title' | 'cover_url'>; size?: number }) {
  const [broken, setBroken] = useState(false)
  if (b.cover_url && !broken) return <img className="book-cover" src={b.cover_url} alt="" style={{ width: size, height: size * 1.5 }} onError={() => setBroken(true)} loading="lazy" />
  const hue = [...b.title].reduce((n, c) => n + c.charCodeAt(0), 0) % 360
  return <span className="book-cover book-cover-blank" style={{ width: size, height: size * 1.5, background: `hsl(${hue} 45% 42%)` }}><b>{(b.title || '?').slice(0, 1).toUpperCase()}</b></span>
}

function Stars({ value, onChange, size = 1.5 }: { value: number | null; onChange?: (v: number | null) => void; size?: number }) {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : undefined} aria-label={value ? `nota ${value} de 5` : 'sem nota'}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} className={(value ?? 0) >= n ? 'on' : ''} aria-label={`${n}`} onClick={() => onChange?.(value === n ? null : n)}><Icon name="heart" cell={size} /></button>
      ))}
    </span>
  )
}

// ------------------------------------------------------------------ estante
function Shelf({ onOpen, onLog, onAdd }: { onOpen: (id: string) => void; onLog: (id: string) => void; onAdd: () => void }) {
  const { books, readingLogs, now, removeReadingLog } = useApp()
  const by = (s: BookStatus) => books.filter((b) => b.status === s)
  const reading = by('lendo')
  const want = by('quero')
  const done = by('lido').sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))
  const dropped = by('abandonado')
  if (!books.length) return (
    <div className="empty col" style={{ alignItems: 'center', gap: 10 }}>
      <span className="pixel">sua estante está vazia</span>
      <span className="small muted">busque um livro pelo nome e ele vem com capa e número de páginas</span>
      <button className="btn" onClick={onAdd}><Icon name="plus" />adicionar livro</button>
    </div>
  )
  return (
    <>
      {reading.length > 0 && (
        <section className="col" style={{ gap: 10 }}>
          <span className="label">lendo · {reading.length}</span>
          <div className="reading-grid">
            {reading.map((b) => {
              const mine = readingLogs.filter((l) => l.book_id === b.id)
              // único registro, de hoje, com todas as páginas: provavelmente era o ponto de partida
              const suspicious = mine.length === 1 && mine[0].day === dayKey(now) && mine[0].pages === b.current_page && b.current_page > 20
              const due = b.due_at ? new Date(b.due_at) : null
              return (
                <div key={b.id} className="card reading-card" role="button" tabIndex={0} onClick={() => onOpen(b.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(b.id)}>
                  <Cover b={b} size={58} />
                  <div className="col grow" style={{ gap: 5, minWidth: 0 }}>
                    <span className="row" style={{ gap: 8, minWidth: 0, justifyContent: 'space-between' }}>
                      <b className="truncate">{b.title}</b>
                      {b.rating ? <span style={{ flexShrink: 0 }}><Stars value={b.rating} size={1} /></span> : null}
                    </span>
                    {b.author && <span className="small muted truncate">{b.author}</span>}
                    <div className="cc-bar" style={{ '--cc': 'var(--t-aula)' } as React.CSSProperties}><span style={{ width: `${progress(b)}%` }} /></div>
                    <span className="small muted">{b.pages ? `página ${b.current_page} de ${b.pages} · ${progress(b)}%` : `página ${b.current_page}`}</span>
                    {due && <span className={'small ' + (due < now ? 'late' : 'muted')}>prazo para terminar: {dayLabel(due, now)}</span>}
                    {suspicious && (
                      <button className="link-btn small" onClick={(e) => { e.stopPropagation(); void removeReadingLog(mine[0].id); onOpen(b.id) }}>
                        não li tudo isso hoje → corrigir
                      </button>
                    )}
                    <div className="row" style={{ gap: 6, marginTop: 2 }} onClick={(e) => e.stopPropagation()}>
                      <button className="btn sm grow" onClick={() => onLog(b.id)}><Icon name="plus" cell={1.25} />registrar páginas</button>
                      <button className="btn ghost sm" title="ler com o tomatinho" aria-label="ler com o tomatinho" onClick={() => startPomo({ courseId: `livro:${b.id}`, label: `📚 ${b.title}` })}>🍅</button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
      <ShelfRow title="quero ler" list={want} onOpen={onOpen} />
      <ShelfRow title="lidos" list={done} onOpen={onOpen} showRating />
      {dropped.length > 0 && <ShelfRow title="abandonei" list={dropped} onOpen={onOpen} />}
    </>
  )
}

function ShelfRow({ title, list, onOpen }: { title: string; list: Book[]; onOpen: (id: string) => void; showRating?: boolean }) {
  if (!list.length) return null
  return (
    <section className="col" style={{ gap: 10 }}>
      <span className="label">{title} · {list.length}</span>
      <div className="shelf">
        {list.map((b) => (
          <button key={b.id} className="shelf-book" onClick={() => onOpen(b.id)} title={`${b.title}${b.author ? ' · ' + b.author : ''}`}>
            <Cover b={b} size={72} />
            <span className="shelf-title">
              <span className="truncate small" style={{ fontWeight: 600 }}>{b.title}</span>
              {b.rating ? <Stars value={b.rating} size={0.75} /> : null}
            </span>
            {b.author && <span className="truncate small muted" style={{ width: 124, textAlign: 'center' }}>{b.author}</span>}
          </button>
        ))}
      </div>
    </section>
  )
}

// ------------------------------------------------------------------ adicionar
function AddBook({ onClose: closed, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { saveBook, settings, saveSettings } = useApp()
  const [quota, setQuota] = useState(false)
  const [keyOpen, setKeyOpen] = useState(false)
  const [key, setKey] = useState(settings.googleBooksKey ?? '')
  const [tick, setTick] = useState(0)
  const [closing, close] = useAnimatedClose(closed)
  const [q, setQ] = useState('')
  const [res, setRes] = useState<BookHit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (q.trim().length < 3) { setRes(null); return }
    const id = setTimeout(async () => {
      setBusy(true); setErr(null)
      try { setRes(await searchBooks(q, { googleKey: settings.googleBooksKey })); setQuota(searchInfo.googleQuota) } catch { setErr('não consegui buscar agora. Dá para adicionar à mão.') } finally { setBusy(false) }
    }, 450)
    return () => clearTimeout(id)
  }, [q, tick, settings.googleBooksKey])
  const add = async (hit: Partial<BookHit>, status: BookStatus = 'quero') => {
    const { source: _s, isbn: _i, ...p } = hit
    const b = blankBook({ ...p, title: (p.title ?? q).trim() || 'Livro sem nome', status, started_at: status === 'lendo' ? dayKey(new Date()) : null })
    await saveBook(b); onCreated(b.id)
  }
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal col" style={{ maxWidth: 560, gap: 12, maxHeight: '88vh', overflow: 'auto' }}>
        <div className="row between"><span className="pixel" style={{ fontSize: 16 }}>ADICIONAR LIVRO</span><button className="icon-btn" aria-label="fechar" onClick={close}><Icon name="close" cell={1.5} /></button></div>
        <span className="input"><Icon name="search" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="nome do livro, autor ou ISBN" /></span>
        {busy && <span className="small muted">buscando...</span>}
        {err && <span className="small late">{err}</span>}
        {res && !res.length && !busy && <span className="small muted">nada encontrado. Tente pelo <b>ISBN</b> (no verso do livro) ou adicione à mão aqui embaixo.</span>}
        {quota && (
          <div className="notice col" style={{ gap: 6, alignItems: 'stretch' }}>
            <span className="small">{settings.googleBooksKey ? 'O Google Books recusou a sua chave (confira se a Books API está ativada).' : <>O <b>Google Books</b> está sem cota. Chave grátis não encontrada.</>}</span>
            {!keyOpen ? <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setKeyOpen(true)}>{settings.googleBooksKey ? 'trocar a chave' : 'colocar minha chave grátis'}</button> : (
              <div className="col" style={{ gap: 6 }}>
                <span className="small muted">1. Entre em <b>console.cloud.google.com</b> → crie um projeto "Flick" (não precisa ativar o teste grátis nem cartão).<br />2. Menu → <b>APIs e serviços → Biblioteca</b> → procure <b>Books API</b> → <b>Ativar</b>.<br />3. <b>APIs e serviços → Credenciais → Criar credenciais → Chave de API</b>. Copie e cole aqui:</span>
                <div className="row" style={{ gap: 6 }}>
                  <span className="input grow"><input value={key} onChange={(e) => setKey(e.target.value.trim())} placeholder="AIza..." /></span>
                  <button className="btn sm" disabled={key.length < 20} onClick={async () => { await saveSettings({ googleBooksKey: key }); setKeyOpen(false); setTick((t) => t + 1) }}>salvar</button>
                </div>
              </div>
            )}
          </div>
        )}
        <div className="col" style={{ gap: 6 }}>
          {res?.map((r, k) => (
            <div key={k} className="search-row">
              <Cover b={{ title: r.title ?? '?', cover_url: r.cover_url ?? null }} size={36} />
              <div className="col grow" style={{ minWidth: 0, gap: 1 }}>
                <b className="truncate">{r.title}</b>
                <span className="small muted truncate">{[r.author, r.pages ? `${r.pages} páginas` : null, r.source].filter(Boolean).join(' · ')}</span>
              </div>
              <button className="btn ghost sm" onClick={() => void add(r, 'quero')}>quero ler</button>
              <button className="btn sm" onClick={() => void add(r, 'lendo')}>lendo</button>
            </div>
          ))}
        </div>
        {q.trim().length >= 2 && <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => void add({ title: q })}>adicionar "{q.trim()}" à mão</button>}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ registrar páginas
function LogModal({ book, onClose: closed }: { book: Book; onClose: () => void }) {
  const { logReading, update, items, readingLogs } = useApp()
  const [closing, close] = useAnimatedClose(closed)
  const first = !readingLogs.some((l) => l.book_id === book.id)
  // primeira vez: perguntar se é o que leu hoje ou onde já estava
  const [baseline, setBaseline] = useState(first)
  const [started, setStarted] = useState(book.started_at ?? '')
  const [mode, setMode] = useState<'ate' | 'mais'>('ate')
  const [val, setVal] = useState(String(mode === 'ate' ? book.current_page : 10))
  const [minutes, setMinutes] = useState('')
  const n = Number(val) || 0
  const toPage = mode === 'ate' ? n : book.current_page + n
  const delta = toPage - book.current_page
  const save = async () => {
    const r = await logReading(book, toPage, minutes ? Number(minutes) : null, { baseline, startedAt: baseline && started ? started : null })
    if (r?.status === 'lido' && r.item_id) { const it = items.find((i) => i.id === r.item_id); if (it && it.status === 'pendente') await update(it.id, { status: 'feito', completed_at: new Date().toISOString() }) }
    close()
  }
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal col" style={{ maxWidth: 420, gap: 12 }}>
        <span className="pixel" style={{ fontSize: 16 }}>QUANTO VOCÊ LEU?</span>
        <span style={{ fontSize: 14 }}><b>{book.title}</b> · você estava na página {book.current_page}{book.pages ? ` de ${book.pages}` : ''}</span>
        {first && (
          <div className="col" style={{ gap: 6 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <button className={'chip sm' + (baseline ? ' on' : '')} onClick={() => setBaseline(true)}>já estava nessa página (comecei antes)</button>
              <button className={'chip sm' + (!baseline ? ' on' : '')} onClick={() => setBaseline(false)}>li tudo isso hoje</button>
            </div>
            {baseline && (
              <span className="row" style={{ gap: 8, alignItems: 'center' }}>
                <span className="small muted">comecei a ler em (opcional)</span>
                <span className="input" style={{ width: 190, minHeight: 34 }}><DateInput value={started} max={dayKey(new Date())} onChange={setStarted} aria-label="comecei em" /></span>
              </span>
            )}
          </div>
        )}
        <div className="row" style={{ gap: 6 }}>
          <button className={'chip sm' + (mode === 'ate' ? ' on' : '')} onClick={() => { setMode('ate'); setVal(String(book.current_page)) }}>parei na página</button>
          <button className={'chip sm' + (mode === 'mais' ? ' on' : '')} onClick={() => { setMode('mais'); setVal('10') }}>li mais</button>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="input grow"><input type="number" min={0} autoFocus value={val} onChange={(e) => setVal(e.target.value)} onFocus={(e) => e.target.select()} /><span className="small">{mode === 'ate' ? 'página' : 'páginas'}</span></span>
          <span className="input" style={{ width: 140 }}><Icon name="clock" /><input type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="min" /></span>
        </div>
        <span className={'small ' + (delta < 0 ? 'late' : 'muted')}>
          {delta < 0 ? 'isso é antes da página em que você estava' : delta === 0 ? 'nada novo' : baseline ? `ponto de partida: página ${toPage} (não conta como lido hoje)` : `+${delta} página(s) hoje${book.pages && toPage >= book.pages ? ' · terminou o livro! ✦' : ''}`}
          {!baseline && <> · o tempo é opcional (se não colocar, conta ~{MIN_PER_PAGE} min por página)</>}
        </span>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={close}>cancelar</button>
          <button className="btn" disabled={delta <= 0} onClick={() => void save()}><Icon name="check" />{baseline ? 'salvar' : 'registrar'}</button>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ livro (detalhe e resenha)
function BookModal({ book, onClose: closed, onLog }: { book: Book; onClose: () => void; onLog: () => void }) {
  const { saveBook, removeBook, createItem, update, removeMany, items, readingLogs, now, removeReadingLog } = useApp()
  const [closing, close] = useAnimatedClose(closed)
  const [b, setB] = useState<Book>(book)
  const [quote, setQuote] = useState('')
  const [quotePage, setQuotePage] = useState('')
  const dirty = JSON.stringify(b) !== JSON.stringify(book)
  const set = (p: Partial<Book>) => setB((cur) => ({ ...cur, ...p }))
  const setStatus = (s: BookStatus) => set({ status: s, started_at: s === 'lendo' && !b.started_at ? dayKey(now) : b.started_at, finished_at: s === 'lido' ? b.finished_at ?? dayKey(now) : s === 'lendo' || s === 'quero' ? null : b.finished_at, current_page: s === 'lido' && b.pages ? b.pages : b.current_page })
  const mine = readingLogs.filter((l) => l.book_id === b.id)
  const item = b.item_id ? items.find((i) => i.id === b.item_id && i.status !== 'ignorado') : null

  const save = async () => {
    let next = b
    // prazo de leitura vira um flick (aparece na semana, com aviso)
    const due = b.due_at
    if (due && !item) {
      const left = b.pages ? Math.max(1, b.pages - b.current_page) : 60
      const it = await createItem({ title: `Ler: ${b.title}`, type: 'atividade', due_at: due, duration_min: Math.min(600, Math.max(30, left * MIN_PER_PAGE)), priority: 2, notes: b.author ? `${b.title} · ${b.author}` : b.title })
      if (it) next = { ...b, item_id: it.id }
    } else if (due && item && item.due_at !== due) await update(item.id, { due_at: due })
    else if (!due && item) { await removeMany([item.id]); next = { ...b, item_id: null } }
    if (next.status === 'lido' && item && item.status === 'pendente') await update(item.id, { status: 'feito', completed_at: new Date().toISOString() })
    await saveBook(next); if (!closing) close()
  }
  const del = async () => { if (!confirm(`Tirar "${b.title}" da estante? As páginas registradas dele somem também.`)) return; if (item) await removeMany([item.id]); await removeBook(b.id); closed() }
  // fechar sempre fecha na hora (se você mudou algo, salva logo depois, sem segurar a janela)
  const exit = () => { closed(); if (dirty) void save() }
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') exit() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && exit()}>
      <div className="card modal col book-modal">
        <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
          <div className="col" style={{ gap: 6, alignItems: 'center' }}>
            <label className="cover-edit" title="trocar a capa (foto ou imagem)">
              <Cover b={b} size={86} />
              <span className="cover-edit-hint"><Icon name="plus" cell={1.25} />{b.cover_url ? 'trocar' : 'foto'}</span>
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = ''
                if (!f) return
                try { set({ cover_url: await coverFromFile(f) }) } catch (err) { alert(err instanceof Error ? err.message : String(err)) }
              }} />
            </label>
            {b.cover_url && <button className="btn ghost sm" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => set({ cover_url: null })}>tirar capa</button>}
          </div>
          <div className="col grow" style={{ gap: 6, minWidth: 0 }}>
            <span className="input"><input style={{ fontWeight: 700, fontSize: 16 }} value={b.title} onChange={(e) => set({ title: e.target.value })} /></span>
            <span className="input"><input value={b.author ?? ''} onChange={(e) => set({ author: e.target.value || null })} placeholder="autor(a)" /></span>
            <div className="row" style={{ gap: 6 }}>
              <span className="input" style={{ width: 130 }}><input type="number" min={1} value={b.pages ?? ''} onChange={(e) => set({ pages: Number(e.target.value) || null })} placeholder="páginas" /><span className="small">pág.</span></span>
              <span className="input grow"><input value={b.cover_url?.startsWith('data:') ? '' : b.cover_url ?? ''} onChange={(e) => set({ cover_url: e.target.value.trim() || null })} placeholder={b.cover_url?.startsWith('data:') ? 'foto da capa ✓ (ou cole um link)' : 'link da capa, ou clique na capa para pôr uma foto'} /></span>
            </div>
          </div>
          <button className="icon-btn" aria-label="fechar" onClick={exit}><Icon name="close" cell={1.5} /></button>
        </div>

        <div className="row wrap" style={{ gap: 6 }}>{(Object.keys(STATUS_LABEL) as BookStatus[]).map((s) => (
          <button key={s} className={'chip sm' + (b.status === s ? ' on' : '')} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>))}</div>

        {(b.status === 'lendo' || mine.length > 0) && (
          <div className="card inset col" style={{ gap: 6, padding: 12 }}>
            <div className="row between">
              <span className="small">{b.pages ? `página ${b.current_page} de ${b.pages} · ${progress(b)}%` : `página ${b.current_page}`}</span>
              {b.status === 'lendo' && <button className="btn sm" onClick={() => { if (dirty) void saveBook(b); closed(); onLog() }}><Icon name="plus" cell={1.25} />registrar páginas</button>}
            </div>
            <div className="cc-bar" style={{ '--cc': 'var(--t-aula)' } as React.CSSProperties}><span style={{ width: `${progress(b)}%` }} /></div>
            <span className="small muted">{[b.finished_at && `terminou ${fmtDate(new Date(`${b.finished_at}T12:00`))}`, mine.length && `${mine.length} registro(s)`].filter(Boolean).join(' · ')}</span>
            <span className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
              <span className="small muted">comecei a ler em</span>
              <span className="input" style={{ width: 180, minHeight: 32 }}><DateInput optional value={b.started_at ?? ''} max={dayKey(now)} onChange={(v) => set({ started_at: v || null })} aria-label="comecei em" /></span>
            </span>
            {mine.length > 0 && (
              <details className="logs-box">
                <summary className="small">registros de leitura (para corrigir algum)</summary>
                {[...mine].sort((x, y) => y.day.localeCompare(x.day)).slice(0, 30).map((l) => (
                  <div key={l.id} className="row between small" style={{ padding: '3px 0' }}>
                    <span>{fmtDate(new Date(`${l.day}T12:00`))} · <b>+{l.pages}</b> pág.{l.minutes ? ` · ${l.minutes} min` : ''}</span>
                    <button className="icon-btn sm" aria-label="apagar registro" title="apagar este registro (a página atual não muda)" onClick={() => void removeReadingLog(l.id)}><Icon name="trash" cell={1.25} /></button>
                  </div>
                ))}
              </details>
            )}
          </div>
        )}

        <label className="field"><span className="label">prazo para terminar (opcional) · vira um flick na sua semana</span>
          <span className="input" style={{ maxWidth: 240 }}><DateInput optional value={b.due_at ? dayKey(new Date(b.due_at)) : ''} onChange={(v) => set({ due_at: v ? new Date(`${v}T23:59`).toISOString() : null })} aria-label="terminar até" /></span></label>

        <div className="col" style={{ gap: 6 }}>
          <div className="row between"><span className="label">resenha</span><Stars value={b.rating} onChange={(v) => set({ rating: v })} /></div>
          <span className="input"><textarea rows={4} value={b.review ?? ''} onChange={(e) => set({ review: e.target.value || null })} placeholder="o que você achou? (só você vê)" /></span>
        </div>

        <div className="col" style={{ gap: 6 }}>
          <span className="label">citações favoritas</span>
          {b.quotes.map((q) => (
            <div key={q.id} className="quote-row">
              <span className="grow">“{q.text}”{q.page ? <span className="muted small"> · p. {q.page}</span> : null}</span>
              <button className="icon-btn sm" aria-label="remover citação" onClick={() => set({ quotes: b.quotes.filter((x) => x.id !== q.id) })}><Icon name="trash" cell={1.25} /></button>
            </div>
          ))}
          <div className="row" style={{ gap: 6 }}>
            <span className="input grow"><input value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="nova citação" /></span>
            <span className="input" style={{ width: 90 }}><input type="number" value={quotePage} onChange={(e) => setQuotePage(e.target.value)} placeholder="pág." /></span>
            <button className="btn ghost sm" disabled={!quote.trim()} onClick={() => { set({ quotes: [...b.quotes, { id: crypto.randomUUID().slice(0, 8), text: quote.trim(), page: Number(quotePage) || null }] }); setQuote(''); setQuotePage('') }}>adicionar</button>
          </div>
        </div>

        <div className="row between">
          <button className="btn ghost sm" style={{ color: 'var(--late)' }} onClick={() => void del()}><Icon name="trash" cell={1.25} />tirar da estante</button>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost" onClick={() => closed()}>{dirty ? 'descartar' : 'fechar'}</button>
            <button className="btn" disabled={!dirty} onClick={() => void save()}><Icon name="check" />salvar</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ estatísticas
/** Tempo de leitura: por livro e dia, o maior entre o tomatinho e o registro (ou ~2 min/página). */
function readingMinutes(logs: ReadingLog[], sessions: StudySession[], since: Date) {
  const key = (book: string, day: string) => `${book}|${day}`
  const fromLogs = new Map<string, number>()
  for (const l of logs) if (new Date(`${l.day}T12:00`) >= since) fromLogs.set(key(l.book_id, l.day), (fromLogs.get(key(l.book_id, l.day)) ?? 0) + (l.minutes ?? l.pages * MIN_PER_PAGE))
  const fromPomo = new Map<string, number>()
  for (const s of sessions) if (s.course?.startsWith('livro:') && new Date(s.started_at) >= since) {
    const k = key(s.course.slice(6), dayKey(new Date(s.started_at))); fromPomo.set(k, (fromPomo.get(k) ?? 0) + s.minutes)
  }
  let total = 0
  for (const k of new Set([...fromLogs.keys(), ...fromPomo.keys()])) total += Math.max(fromLogs.get(k) ?? 0, fromPomo.get(k) ?? 0)
  return total
}

function Stats() {
  const { books, readingLogs, sessions, settings, saveSettings, now } = useApp()
  const goals = settings.readingGoals ?? DEFAULT_GOALS
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const yearStart = new Date(now.getFullYear(), 0, 1)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const weekStart = (() => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d })()
  const pY = pagesSince(readingLogs, yearStart), pM = pagesSince(readingLogs, monthStart), pW = pagesSince(readingLogs, weekStart)
  const minY = readingMinutes(readingLogs, sessions, yearStart)
  const minM = readingMinutes(readingLogs, sessions, monthStart)
  const finishedYear = books.filter((b) => b.status === 'lido' && b.finished_at && b.finished_at >= dayKey(yearStart)).length
  const byDay = useMemo(() => pagesByDay(readingLogs), [readingLogs])
  const last14 = pagesSince(readingLogs, addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -13))
  const [editGoals, setEditGoals] = useState(false)

  const days = (() => {
    const lead = (month.getDay() + 6) % 7, total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const cells: (Date | null)[] = Array.from({ length: lead }, () => null)
    for (let d = 1; d <= total; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d))
    while (cells.length % 7) cells.push(null)
    return cells
  })()
  const max = Math.max(1, ...Object.values(byDay))
  const level = (n: number) => (n <= 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)))
  const fmtH = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}min`)
  const videos = Math.round((minM * 60) / SHORT_VIDEO_SEC)

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="stats-grid">
        <Goal label="semana" value={pW} goal={goals.week} />
        <Goal label={MONTHS[now.getMonth()]} value={pM} goal={goals.month} />
        <Goal label={String(now.getFullYear())} value={pY} goal={goals.year} />
        <div className="card stat-card">
          <span className="label">tempo lendo · {MONTHS[now.getMonth()]}</span>
          <span className="pixel stat-big">{fmtH(minM)}</span>
          <span className="small muted">≈ <b>{videos.toLocaleString('pt-BR')}</b> vídeos curtos de {SHORT_VIDEO_SEC}s que você trocou por leitura ✦</span>
          <span className="small muted">no ano: {fmtH(minY)} · {finishedYear} livro(s) terminado(s)</span>
        </div>
      </div>
      <div className="row between wrap" style={{ gap: 8 }}>
        <span className="small muted">ritmo: <b>{Math.round(last14 / 14)}</b> páginas por dia (últimos 14 dias)</span>
        <button className="btn ghost sm" onClick={() => setEditGoals(!editGoals)}>{editGoals ? 'pronto' : 'ajustar metas'}</button>
      </div>
      {editGoals && (
        <div className="row wrap" style={{ gap: 10 }}>
          {(['week', 'month', 'year'] as const).map((k) => (
            <label key={k} className="row" style={{ gap: 6, alignItems: 'center' }}><span className="small">{k === 'week' ? 'semana' : k === 'month' ? 'mês' : 'ano'}</span>
              <span className="input" style={{ width: 120, minHeight: 34 }}><input type="number" min={1} value={goals[k]} onChange={(e) => void saveSettings({ readingGoals: { ...goals, [k]: Math.max(1, Number(e.target.value) || 1) } })} /><span className="small">pág.</span></span></label>
          ))}
        </div>
      )}

      <div className="card col" style={{ padding: 14, gap: 10 }}>
        <div className="row between">
          <button className="icon-btn sm" aria-label="mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="chevLeft" cell={1.25} /></button>
          <span className="pixel">{MONTHS[month.getMonth()]} {month.getFullYear()}</span>
          <button className="icon-btn sm" aria-label="próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="chevRight" cell={1.25} /></button>
        </div>
        <div className="read-cal">
          {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((l, k) => <span key={k} className="wd">{l}</span>)}
          {days.map((d, k) => {
            if (!d) return <span key={k} />
            const n = byDay[dayKey(d)] ?? 0
            return <span key={k} className={'read-day lv' + level(n) + (dayKey(d) === dayKey(now) ? ' today' : '')} title={`${fmtDate(d)}: ${n} página(s)`}><b>{d.getDate()}</b>{n > 0 && <em>{n}</em>}</span>
          })}
        </div>
        <span className="small muted">páginas lidas por dia · quanto mais forte, mais você leu</span>
      </div>
    </div>
  )
}

function Goal({ label, value, goal }: { label: string; value: number; goal: number }) {
  const pct = Math.min(100, Math.round((value / goal) * 100))
  return (
    <div className="card stat-card">
      <span className="label">meta · {label}</span>
      <span className="pixel stat-big">{value}<span className="muted" style={{ fontSize: 13 }}> / {goal} pág.</span></span>
      <div className="cc-bar" style={{ '--cc': pct >= 100 ? 'var(--green)' : 'var(--t-aula)' } as React.CSSProperties}><span style={{ width: `${pct}%` }} /></div>
      <span className="small muted">{pct >= 100 ? 'meta batida! ✦' : `faltam ${goal - value} páginas`}</span>
    </div>
  )
}
