import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './PixelIcon'
import { useAnimatedClose, useIsDesktop } from './ui'
import { useApp } from '../lib/AppContext'
import { ago, fmtTime, sameDay, startOfDay } from '../lib/logic'
import { norm } from '../lib/integrations/detector'
import { everyLabel, outcomeOf, searchItems, summarize, type Hit, type Outcome } from '../lib/search'
import { doneVerb, missedVerb, TYPE_ICON, TYPE_LABEL, type Item } from '../lib/types'

type Filter = 'todos' | 'feito' | 'perdido' | 'pendente'
const FILTERS: [Filter, string][] = [['todos', 'todos'], ['feito', 'feitos'], ['pendente', 'pendentes'], ['perdido', 'não rolou']]

const fullDate = (d: Date) => d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).replace('.', '')
const monthTitle = (d: Date) => d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

function badge(i: Item, o: Outcome): { text: string; color: string; icon: Parameters<typeof Icon>[0]['name'] } {
  switch (o) {
    case 'feito': return { text: doneVerb(i.type), color: 'var(--green)', icon: 'check' }
    case 'perdido': return { text: missedVerb(i.type), color: 'var(--late)', icon: 'close' }
    case 'atrasado': return { text: 'atrasado', color: 'var(--late)', icon: 'alert' }
    case 'agendado': return { text: 'agendado', color: 'var(--progress)', icon: 'calendar' }
    default: return { text: 'sem marcar', color: 'var(--muted)', icon: 'clock' }
  }
}

/** Pinta as palavras buscadas (o texto continua com os acentos originais). */
function Marked({ text, q }: { text: string; q: string }) {
  const ts = norm(q).split(/\s+/).filter(Boolean)
  if (!ts.length) return <>{text}</>
  const n = Array.from(text).map((c) => norm(c)[0] ?? c).join('')
  const on = new Array(text.length).fill(false)
  for (const t of ts) { let at = n.indexOf(t); while (at >= 0) { for (let k = at; k < at + t.length; k++) on[k] = true; at = n.indexOf(t, at + 1) } }
  const parts: [string, boolean][] = []
  Array.from(text).forEach((c, k) => { const last = parts.at(-1); if (last && last[1] === on[k]) last[0] += c; else parts.push([c, on[k]]) })
  return <>{parts.map(([s, m], k) => (m ? <mark key={k} className="hl">{s}</mark> : <span key={k}>{s}</span>))}</>
}

export function CalendarSearch({ onClose: onClosed, onPick }: { onClose: () => void; onPick: (i: Item) => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const { items, now, settings } = useApp()
  const desk = useIsDesktop()
  const [q, setQ] = useState(() => { try { return sessionStorage.getItem('flick.calSearch') ?? '' } catch { return '' } })
  const [filter, setFilter] = useState<Filter>('todos')
  const [cursor, setCursor] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.select() }, [])
  useEffect(() => { try { sessionStorage.setItem('flick.calSearch', q) } catch { /* */ } }, [q])

  const hits = useMemo(() => searchItems(items, q, settings.itemNotes), [items, q, settings.itemNotes])
  const sum = useMemo(() => summarize(hits, now), [hits, now])
  const shown = hits.filter(({ item: i }) => filter === 'todos' || (filter === 'pendente' ? i.status === 'pendente' : i.status === filter))
  const future = shown.filter((h) => new Date(h.item.due_at) >= startOfDay(now)).sort((a, b) => a.item.due_at.localeCompare(b.item.due_at))
  const past = shown.filter((h) => new Date(h.item.due_at) < startOfDay(now)).sort((a, b) => b.item.due_at.localeCompare(a.item.due_at))
  const flat = [...future, ...past]
  useEffect(() => { setCursor(0) }, [q, filter])

  const pick = (i: Item) => { onPick(i); onClose() }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(flat.length - 1, c + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)) }
    else if (e.key === 'Enter' && flat[cursor]) pick(flat[cursor].item)
  }
  useEffect(() => { document.querySelector('.cs-row.cur')?.scrollIntoView({ block: 'nearest' }) }, [cursor])

  const row = (h: Hit, idx: number) => {
    const i = h.item, d = new Date(i.due_at), o = outcomeOf(i, now), b = badge(i, o)
    return (
      <button key={i.id} className={'cs-row' + (idx === cursor ? ' cur' : '') + (o === 'feito' || o === 'perdido' ? ' settled' : '')}
        style={{ '--tc': `var(--t-${i.type})` } as React.CSSProperties} onMouseEnter={() => setCursor(idx)} onClick={() => pick(i)}>
        <span className="cs-type" title={TYPE_LABEL[i.type]}><Icon name={TYPE_ICON[i.type]} cell={1.5} /></span>
        <span className="col grow" style={{ gap: 2, minWidth: 0 }}>
          <span className="cs-title truncate"><Marked text={i.title} q={q} />{settings.itemNotes?.[i.id] && <span className="muted" style={{ marginLeft: 6, display: 'inline-flex', verticalAlign: -2 }} title={settings.itemNotes[i.id]}><Icon name="note" cell={1.25} /></span>}</span>
          <span className="small muted">{fullDate(d)}{i.duration_min < 1440 && ` · ${fmtTime(d)}`}{sameDay(d, now) && ' · hoje'}</span>
          {h.snippet && <span className="small muted truncate cs-snip"><Marked text={h.snippet} q={q} /></span>}
        </span>
        <span className="cs-badge" style={{ color: b.color, borderColor: b.color }}><Icon name={b.icon} cell={1.25} />{b.text}</span>
      </button>
    )
  }
  let idx = 0
  const group = (list: Hit[], label: string) => {
    if (!list.length) return null
    let lastMonth = ''
    return (
      <div className="col" style={{ gap: 4 }}>
        <span className="label">{label} · {list.length}</span>
        {list.map((h) => {
          const m = monthTitle(new Date(h.item.due_at))
          const head = label === 'passados' && m !== lastMonth ? (lastMonth = m) : null
          return <div key={h.item.id} className="col" style={{ gap: 4 }}>{head && <span className="cs-month">{head}</span>}{row(h, idx++)}</div>
        })}
      </div>
    )
  }

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ alignItems: desk ? 'start' : 'stretch', paddingTop: desk ? 70 : 20 }}>
      <div className="card modal cs" style={{ width: desk ? 640 : '100%' }} onKeyDown={onKey}>
        <div className="row" style={{ gap: 10 }}>
          <span className="input grow" style={{ minHeight: 44 }}><Icon name="search" />
            <input ref={input} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="buscar no calendário... (ex.: mercado)" aria-label="buscar no calendário" /></span>
          <button className="icon-btn" aria-label="fechar a busca" onClick={onClose}><Icon name="close" cell={1.5} /></button>
        </div>

        {!q.trim() ? (
          <div className="cs-empty">
            <span className="pixel">o que você procura?</span>
            <span className="small muted">Busca no nome, nas anotações e na sua nota de todos os flicks, passados e futuros. Dá para juntar palavras: <b>aula java</b>.</span>
          </div>
        ) : !hits.length ? (
          <div className="cs-empty"><span className="pixel">nada com "{q.trim()}"</span><span className="small muted">Tente outra palavra ou só um pedaço dela.</span></div>
        ) : (
          <>
            <div className="cs-sum">
              <div className="cs-big"><span className="num">{sum.total}</span><span className="small muted">{sum.total === 1 ? 'vez' : 'vezes'}</span></div>
              <div className="col grow" style={{ gap: 4, minWidth: 0 }}>
                <div className="cs-bar" title={`${sum.done} feitos · ${sum.missed} não rolaram · ${sum.late} atrasados · ${sum.upcoming} pela frente`}>
                  {sum.done > 0 && <i style={{ flex: sum.done, background: 'var(--green)' }} />}
                  {sum.late > 0 && <i style={{ flex: sum.late, background: 'var(--late)' }} />}
                  {sum.missed > 0 && <i style={{ flex: sum.missed, background: 'var(--muted)' }} />}
                  {sum.upcoming > 0 && <i style={{ flex: sum.upcoming, background: 'var(--progress)' }} />}
                  {sum.total - sum.done - sum.late - sum.missed - sum.upcoming > 0 && <i style={{ flex: sum.total - sum.done - sum.late - sum.missed - sum.upcoming, background: 'var(--border)' }} />}
                </div>
                <span className="small"><b className="green">{sum.done} feito{sum.done === 1 ? '' : 's'}</b>{sum.late > 0 && <> · <b className="late">{sum.late} atrasado{sum.late === 1 ? '' : 's'}</b></>}{sum.missed > 0 && <> · <span className="muted">{sum.missed} não rolou</span></>}{sum.upcoming > 0 && <> · <span style={{ color: 'var(--progress)' }}>{sum.upcoming} pela frente</span></>}</span>
                <span className="small muted">
                  {sum.last && <>última: {fullDate(new Date(sum.last.due_at))} (há {ago(new Date(sum.last.due_at), now)})</>}
                  {sum.last && sum.next && ' · '}
                  {sum.next && <>próxima: {fullDate(new Date(sum.next.due_at))}</>}
                  {sum.everyDays && <><br />costuma acontecer {everyLabel(sum.everyDays)}</>}
                </span>
              </div>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {FILTERS.map(([f, l]) => <button key={f} className={'chip sm' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{l}</button>)}
            </div>
            <div className="col cs-list" style={{ gap: 14 }}>
              {group(future, 'próximos')}
              {group(past, 'passados')}
              {!flat.length && <span className="small muted">nenhum com esse filtro.</span>}
            </div>
            {desk && <span className="small muted" style={{ textAlign: 'center' }}>↑ ↓ para escolher · Enter abre no calendário · Esc fecha</span>}
          </>
        )}
      </div>
    </div>
  )
}
