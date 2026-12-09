import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Icon } from './PixelIcon'
import { useApp } from '../lib/AppContext'
import { bestStreak, itemMeta, itemStatus, relative, streak, weekLoad, hoursLabel, type Tone } from '../lib/logic'
import { doneVerb, isEventType, MISSED_REASONS, PRIORITY_COLOR, sourceLabel, TYPE_ICON, TYPE_LABEL, type Item, type ItemType } from '../lib/types'
import { accountLabel } from '../lib/integrations/sync'
import { isInProgress } from '../lib/courses'

export const sourceText = (i: Item) => { const l = accountLabel(i.account); return l ? `${sourceLabel(i.source)} · ${l}` : sourceLabel(i.source) }

export function useIsDesktop() {
  const q = '(min-width: 900px)'
  const [v, setV] = useState(() => window.matchMedia(q).matches)
  useEffect(() => { const m = window.matchMedia(q); const f = () => setV(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return v
}

/** Fecha modais com animação: devolve [fechando, fechar]. */
export function useAnimatedClose(onClose: () => void, ms = 160): [boolean, () => void] {
  const [closing, setClosing] = useState(false)
  const close = useCallback(() => { setClosing(true); setTimeout(onClose, ms) }, [onClose, ms])
  return [closing, close]
}

export const toneColor = (t: Tone) => `var(--${t === 'green' ? 'green' : t === 'muted' ? 'muted' : t})`

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={'toggle' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}

export function ItemCard({ item, selected }: { item: Item; selected?: boolean }) {
  const { now, select, toggleDone, settings } = useApp()
  const inProg = isInProgress(item, settings.inProgress)
  const [leaving, setLeaving] = useState(false)
  const st = itemStatus(item, now)
  // ao concluir, o card faz a animação de saída antes de ir para "feitos"
  const done = () => { if (item.status === 'pendente') { setLeaving(true); setTimeout(() => void toggleDone(item), 280) } else void toggleDone(item) }
  const isEvent = isEventType(item.type)
  const strip = item.status === 'perdido' ? 'var(--border)' : item.status === 'feito' ? 'var(--green)' : isEvent ? 'var(--surface-2)' : st.tone === 'late' && item.status === 'pendente' && new Date(item.due_at) < now ? 'var(--late)' : PRIORITY_COLOR[item.priority]
  return (
    <div className={'card item' + (selected ? ' selected' : '') + (item.status === 'feito' ? ' done' : '') + (item.status === 'perdido' ? ' missed' : '') + (leaving ? ' leaving' : '')}
      role="button" tabIndex={0} onClick={() => select(item.id)} onKeyDown={(e) => e.key === 'Enter' && select(item.id)}>
      <span className="strip" style={{ background: strip }} />
      {item.status === 'perdido' ? <span style={{ width: 20, flex: 'none' }} /> : (
        <button className={'check' + (item.status === 'feito' || leaving ? ' on' : '')} aria-label={item.type === 'aniversario' ? 'dei parabéns' : isEvent ? 'compareci' : 'marcar como feito'} title={doneVerb(item.type)}
          onClick={(e) => { e.stopPropagation(); done() }}>
          {(item.status === 'feito' || leaving) && <Icon name="check" cell={1.5} />}
        </button>
      )}
      <span className="icon-box"><Icon name={TYPE_ICON[item.type]} /></span>
      <div className="body">
        <span className="title truncate">{item.title}{settings.itemNotes?.[item.id] && <span className="note-mark" title={settings.itemNotes[item.id]}><Icon name="note" cell={1.25} /></span>}</span>
        <span className="meta truncate">{itemMeta(item, now)}</span>
        <span className="status" style={{ color: toneColor(st.tone) }}><Icon name={st.icon} cell={1.5} />{st.text}{item.status === 'perdido' && item.missed_reason ? ` · ${MISSED_REASONS[item.missed_reason].label}` : ''}{inProg && <span className="prog-tag">em andamento</span>}</span>
      </div>
      <div className="right">
        <span className="chip sm soft" style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>{sourceText(item)}</span>
        <span className="num" style={{ fontSize: 13 }}>{relative(item.due_at, now)}</span>
      </div>
    </div>
  )
}

export function Section({ title, items, color, defaultOpen = true, selectedId, always, emptyText }: { title: string; items: Item[]; color?: string; defaultOpen?: boolean; selectedId?: string | null; always?: boolean; emptyText?: string }) {
  const [open, setOpen] = useState(defaultOpen)
  if (!items.length && !always) return null
  return (
    <section className="col">
      <button className="section-head" style={{ color }} aria-expanded={open} onClick={() => setOpen(!open)}>
        <PixelText>{title}</PixelText><span className="badge-count">{items.length}</span>
        <span className={'chev' + (open ? '' : ' closed')}><Icon name="chevDown" /></span>
      </button>
      <div className={'collapse' + (open ? ' open' : '')} aria-hidden={!open}>
        <div className="inner stagger">
          {items.map((i, k) => <div key={i.id} style={{ '--i': Math.min(k, 8) } as React.CSSProperties}><ItemCard item={i} selected={i.id === selectedId} /></div>)}
          {!items.length && emptyText && <span className="muted small" style={{ padding: '4px 2px' }}>{emptyText}</span>}
        </div>
      </div>
    </section>
  )
}

/** Texto na fonte pixel, mas com os números na fonte comum (mais legível). */
export function PixelText({ children }: { children: string }) {
  const parts = children.split(/(\d+)/)
  return <span className="pixel">{parts.map((p, i) => (/^\d+$/.test(p) ? <span key={i} className="num">{p}</span> : p))}</span>
}

export function WeekCard() {
  const { items, now } = useApp()
  const w = weekLoad(items, now)
  const used = new Set(w.days.flatMap((d) => dayBlocks(d.items)))
  const legendTypes = (Object.keys(TYPE_LABEL) as ItemType[]).filter((t) => used.has(t))
  return (
    <div className="card pad col" style={{ gap: 10 }}>
      <div className="row between"><span className="pixel" style={{ fontSize: 14 }}>SUA SEMANA</span><span className="num primary" style={{ fontSize: 16 }}>{hoursLabel(Math.round(w.total * 10) / 10)}</span></div>
      <span className="muted" style={{ fontSize: 13 }}>{weekText(w)}</span>
      <div className="bars">
        {w.days.map((d, k) => {
          const blocks = dayBlocks(d.items)
          return (
            <div key={k} className={'bar-col' + (k === 0 ? ' today' : '')} title={`${d.long}: ${hoursLabel(round1(d.taskHours))} de tarefas, ${hoursLabel(round1(d.eventHours))} de compromissos`}>
              <div className="bar-stack">
                {blocks.length === 0 ? <span className="zero" style={{ '--d': k } as React.CSSProperties} /> : blocks.map((t, j) => <span key={j} style={{ background: `var(--t-${t})`, '--d': k + (blocks.length - 1 - j) } as React.CSSProperties} />)}
              </div>
              <small>{d.label}</small>
            </div>
          )
        })}
      </div>
      {legendTypes.length > 0 && (
        <div className="row wrap bar-legend">{legendTypes.map((t) => <span key={t}><i style={{ background: `var(--t-${t})` }} />{TYPE_LABEL[t]}</span>)}</div>
      )}
    </div>
  )
}

const round1 = (n: number) => Math.round(n * 10) / 10
/** blocos do dia, na cor do tipo: compromisso = 1 bloco; tarefa = 1 bloco por hora (máx. 4 no total) */
function dayBlocks(items: Item[]): ItemType[] {
  const ev = items.filter((i) => isEventType(i.type)).map((i) => i.type)
  const hours = new Map<ItemType, number>()
  for (const i of items) if (!isEventType(i.type)) hours.set(i.type, (hours.get(i.type) ?? 0) + i.duration_min / 60)
  const tasks = [...hours].map(([t, h]) => ({ t, n: Math.max(1, Math.round(h)) }))
  const total = () => ev.length + tasks.reduce((s, x) => s + x.n, 0)
  while (total() > 4) {
    const big = tasks.filter((x) => x.n > 1).sort((a, b) => b.n - a.n)[0]
    if (big) big.n--
    else if (ev.length > 1) ev.pop()
    else if (tasks.length) tasks.pop()
    else break
  }
  return [...ev, ...tasks.flatMap((x) => Array(x.n).fill(x.t) as ItemType[])]
}
function weekText(w: ReturnType<typeof weekLoad>) {
  const comp = w.events ? `${w.events} ${w.events === 1 ? 'compromisso' : 'compromissos'}` : ''
  if (w.heavyDay) {
    const d = w.heavyDay
    const parts = [d.taskHours && `${hoursLabel(round1(d.taskHours))} de tarefas`, d.eventHours && `${hoursLabel(round1(d.eventHours))} de compromissos`].filter(Boolean)
    return `${d.long} tá pesada: ${parts.join(' + ')}`
  }
  if (!w.total) return 'nada marcado para os próximos 7 dias'
  if (!w.taskTotal) return `sem tarefas, só ${comp}. bom ritmo!`
  return comp ? `semana tranquila, bom ritmo! (${comp})` : 'semana tranquila, bom ritmo!'
}

export function useStreak() { const { items, now } = useApp(); return streak(items, now) }
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`

/** sequência atual + recorde (o recorde fica salvo e nunca diminui) */
export function useRecord() {
  const { items, now, settings } = useApp()
  const n = streak(items, now)
  return { n, record: Math.max(settings.recordStreak ?? 0, bestStreak(items, now), n) }
}
function recordText(n: number, record: number) {
  if (record < 1) return null
  return n === record ? `nosso recorde é de ${dias(record)}, e é agora! ✦` : `nosso recorde é de ${dias(record)}`
}

export function StreakBadge() {
  const { n, record } = useRecord()
  const [showRecord, setShowRecord] = useState(false)
  if (n < 1) return null
  return (
    <button className="streak" style={{ cursor: 'pointer' }} title={recordText(n, record) ?? ''} onClick={() => setShowRecord(!showRecord)} aria-label={`${dias(n)} em dia. ${recordText(n, record) ?? ''}`}>
      <Icon name="sprout" />
      {showRecord
        ? <div><b>{dias(record)}</b><small>RECORDE</small></div>
        : <div><b>{dias(n)}</b><small>EM DIA</small></div>}
    </button>
  )
}

export function SeloCard() {
  const { n, record } = useRecord()
  if (n < 1 && record < 1) return null
  const rt = recordText(n, record)
  return (
    <div className="selo">
      <div className="row green"><Icon name="sprout" /><span className="pixel" style={{ fontSize: 13 }}>{n > 0 ? 'TUDO EM DIA!' : 'BORA RECOMEÇAR!'}</span></div>
      <span style={{ fontSize: 12 }}>{n > 0 ? `${dias(n)} sem perder nenhum prazo` : 'hoje é um ótimo dia pra começar de novo'}</span>
      <div className="streak-dots">{Array.from({ length: 7 }, (_, i) => <i key={i} className={i < Math.min(n, 7) ? '' : 'off'} />)}</div>
      {rt && <span className="green" style={{ fontSize: 11, opacity: .9 }}><PixelText>{rt}</PixelText></span>}
    </div>
  )
}

export function ChipEditor({ values, onChange, tone, placeholder = 'adicionar' }: { values: string[]; onChange: (v: string[]) => void; tone?: 'bad'; placeholder?: string }) {
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const commit = () => { const t = text.trim(); if (t && !values.includes(t)) onChange([...values, t]); setText(''); setAdding(false) }
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {values.map((v) => (
        <span key={v} className={'chip sm' + (tone ? ' ' + tone : '')}>{v}
          <button className="x" aria-label={`remover ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}><Icon name="close" cell={1} /></button>
        </span>
      ))}
      {adding ? (
        <span className="chip sm" style={{ padding: 0 }}>
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setText(''); setAdding(false) } }}
            style={{ border: 0, outline: 0, background: 'transparent', padding: '3px 8px', width: 130, fontFamily: 'var(--font-body)', fontSize: 12 }} />
        </span>
      ) : (
        <button className="chip sm dashed" onClick={() => setAdding(true)}><Icon name="plus" cell={1.5} />{placeholder}</button>
      )}
    </div>
  )
}

export function ListCard({ children }: { children: ReactNode }) { return <div className="card rows">{children}</div> }
export function ListRow({ icon, label, sub, right }: { icon: Parameters<typeof Icon>[0]['name']; label: string; sub?: string; right?: ReactNode }) {
  return (
    <div>
      <span className="icon-box sm"><Icon name={icon} cell={1.5} /></span>
      <div className="grow col" style={{ gap: 1 }}><span style={{ fontWeight: 500, fontSize: 14 }}>{label}</span>{sub && <span className="muted small">{sub}</span>}</div>
      {right}
    </div>
  )
}
