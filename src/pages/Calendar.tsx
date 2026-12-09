import { useEffect, useMemo, useState } from 'react'
import { hideEmails, hideEmailsOrNull } from '../lib/privacy'
import { CalendarSearch } from '../components/CalendarSearch'
import { Icon } from '../components/PixelIcon'
import { useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { addDays, dayLabel, durLabel, fmtDate, fmtTime, hoursLabel, monthName, sameDay, startOfDay, weekLoad } from '../lib/logic'
import { isEventType, TYPE_LABEL, type Item, type ItemType } from '../lib/types'

const WD_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const WD = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

// cor do tipo (a mesma do formulário e da semana); feito / não consegui ficam apagados
const dotColor = (i: Item) => (i.status === 'perdido' || i.status === 'feito' ? 'var(--border)' : `var(--t-${i.type})`)
const late = (i: Item, now: Date) => i.status === 'pendente' && !isEventType(i.type) && new Date(i.due_at) < now

export function Calendar() {
  const { items, now, select, selectedId } = useApp()
  const desk = useIsDesktop()
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [mode, setMode] = useState<'mes' | 'semana'>('mes')
  const [sel, setSel] = useState(() => startOfDay(now))
  const [panel, setPanelState] = useState(() => { try { return localStorage.getItem('flick.calPanel') !== '0' } catch { return true } })
  const setPanel = (v: boolean) => { setPanelState(v); try { localStorage.setItem('flick.calPanel', v ? '1' : '0') } catch { /* */ } }
  const weekBig = desk && mode === 'semana'
  const [searching, setSearching] = useState(false)
  // Ctrl+F ou "/" abre a busca
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '')
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') || (e.key === '/' && !typing)) { e.preventDefault(); setSearching(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const goTo = (i: Item) => {
    const d = new Date(i.due_at)
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(startOfDay(d)); select(i.id)
  }

  const days = useMemo(() => {
    if (mode === 'semana') { const s = addDays(startOfDay(sel), -sel.getDay()); return Array.from({ length: 7 }, (_, k) => addDays(s, k)) }
    const first = new Date(month), lead = first.getDay()
    const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const cells: (Date | null)[] = Array.from({ length: lead }, () => null)
    for (let d = 1; d <= total; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d))
    while (cells.length % 7) cells.push(null)
    return cells
  }, [month, mode, sel])

  const byDay = (d: Date) => items.filter((i) => i.status !== 'ignorado' && sameDay(new Date(i.due_at), d)).sort((a, b) => a.due_at.localeCompare(b.due_at))
  const dayItems = byDay(sel)
  const move = (n: number) => mode === 'mes' ? setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)) : setSel(addDays(sel, 7 * n))
  const w = weekLoad(items, now)

  const nav = (
    <div className="row" style={{ gap: 10 }}>
      <button className="icon-btn" aria-label="anterior" onClick={() => move(-1)}><Icon name="chevLeft" /></button>
      <span className="pixel" style={{ fontSize: 16 }}>{monthName(mode === 'mes' ? month.getMonth() : sel.getMonth())}</span>
      <span className="num muted" style={{ fontSize: 15 }}>{mode === 'mes' ? month.getFullYear() : sel.getFullYear()}</span>
      <button className="icon-btn" aria-label="próximo" onClick={() => move(1)}><Icon name="chevRight" /></button>
    </div>
  )
  const seg = (
    <div className="row" style={{ gap: 4 }}>
      <button className="icon-btn" aria-label="buscar no calendário" title="buscar (Ctrl+F)" onClick={() => setSearching(true)} style={{ marginRight: 6 }}><Icon name="search" /></button>
      <button className={'chip sm' + (mode === 'mes' ? ' on' : '')} onClick={() => setMode('mes')}>mês</button>
      <button className={'chip sm' + (mode === 'semana' ? ' on' : '')} onClick={() => setMode('semana')}>semana</button>
    </div>
  )
  const legend = (
    <div className="row wrap" style={{ gap: 14, justifyContent: desk ? 'flex-start' : 'center' }}>
      {[...(Object.keys(TYPE_LABEL) as ItemType[]).map((t) => [TYPE_LABEL[t], `var(--t-${t})`]), ['feito', 'var(--border)']].map(([l, c]) => (
        <span key={l} className="row" style={{ gap: 5 }}><i style={{ width: 6, height: 6, background: c }} /><span className="label" style={{ textTransform: 'none', fontSize: 11 }}>{l}</span></span>))}
    </div>
  )
  const grid = (
    <div className={'cal-grid' + (weekBig ? ' week' : '')}>
      {(desk ? WD : WD_SHORT).map((l, k) => <span key={k} className="wd">{l}</span>)}
      {days.map((d, k) => {
        if (!d) return <span key={k} />
        const list = byDay(d)
        const cls = 'cal-day' + (sameDay(d, now) ? ' today' : '') + (sameDay(d, sel) ? ' sel' : '') + (d < startOfDay(now) ? ' past' : '')
        if (weekBig) return (
          // semana no PC: tudo do dia, com hora e nome inteiro; clicar abre o prazo
          <div key={k} className={cls} role="button" tabIndex={0} onClick={() => setSel(d)} onKeyDown={(e) => e.key === 'Enter' && setSel(d)}>
            <span className="n">{d.getDate()}</span>
            {list.map((i) => (
              <button key={i.id} className={'cal-ev big' + (i.status === 'feito' ? ' done' : '')} style={{ '--tc': dotColor(i) } as React.CSSProperties}
                onClick={(e) => { e.stopPropagation(); setSel(d); select(i.id) }}>
                <span className="num t">{i.type === 'aniversario' ? 'dia todo 🎂' : <>{fmtTime(new Date(i.due_at))}{isEventType(i.type) || i.type === 'prova' ? `–${fmtTime(new Date(new Date(i.due_at).getTime() + i.duration_min * 60000))}` : ''}</>}</span>
                <span className="ttl" style={i.status === 'perdido' ? { color: 'var(--muted)' } : undefined}>{i.status === 'feito' ? '✓ ' : i.status === 'perdido' ? '✕ ' : late(i, now) ? '! ' : ''}{i.title}</span>
                {i.subtitle && <span className="sub">{hideEmails(i.subtitle)}</span>}
              </button>
            ))}
          </div>
        )
        return (
          <button key={k} className={cls} onClick={() => setSel(d)}>
            <span className="n">{d.getDate()}</span>
            {desk ? list.slice(0, 3).map((i) => (
              <span key={i.id} className={'cal-ev' + (i.status === 'feito' ? ' done' : '')}><i style={{ background: dotColor(i) }} /><span className="truncate" style={i.status === 'perdido' ? { color: 'var(--muted)' } : undefined}>{i.status === 'feito' ? '✓ ' : i.status === 'perdido' ? '✕ ' : late(i, now) ? '! ' : ''}{i.title}</span></span>
            )) : (
              <span className="cal-dots">{list.slice(0, 3).map((i) => <i key={i.id} style={{ background: sameDay(d, now) ? 'var(--on-primary)' : dotColor(i) }} />)}</span>
            )}
            {desk && list.length > 3 && <span className="muted" style={{ fontSize: 10 }}>+{list.length - 3}</span>}
          </button>
        )
      })}
    </div>
  )
  const dayList = (
    <>
      <div className="row"><span className="pixel" style={{ fontSize: desk ? 18 : 15 }}>{sameDay(sel, now) ? 'hoje' : dayLabel(sel, now) === 'amanhã' ? 'amanhã' : 'dia'}</span><span className="muted num" style={{ fontWeight: 500 }}>{fmtDate(sel)}</span></div>
      {dayItems.length === 0 && <p className="muted" style={{ margin: 0 }}>nada marcado para este dia.</p>}
      {dayItems.map((i) => (
        <button key={i.id} className={'card item' + (desk ? ' inset' : '') + (i.status === 'feito' ? ' done' : '')} onClick={() => select(i.id)}>
          <span className="strip" style={{ background: dotColor(i) }} />
          <span className="num" style={{ fontSize: 13, padding: '10px 0' }}>{i.type === 'aniversario' ? '🎂' : fmtTime(new Date(i.due_at))}</span>
          <span className="body" style={{ padding: '10px 0' }}><span className="title truncate" style={{ fontSize: 14 }}>{i.title}</span><span className="meta">{hideEmailsOrNull(i.subtitle) ?? durLabel(i.duration_min)}</span></span>
        </button>
      ))}
    </>
  )

  if (!desk) return (
    <div className="page" style={{ gap: 14 }}>
      <div className="row between"><h1 className="page-title">CALENDÁRIO</h1>{seg}</div>
      <div className="card col" style={{ padding: 12, gap: 10 }}><div className="row between" style={{ justifyContent: 'center' }}>{nav}</div>{grid}{legend}</div>
      {dayList}
      {searching && <CalendarSearch onClose={() => setSearching(false)} onPick={goTo} />}
    </div>
  )
  return (
    <>
      <div className="desk-scroll" style={{ gap: 14 }}>
        <div className="row between"><div className="row" style={{ gap: 16 }}><h1 className="page-title">CALENDÁRIO</h1>{nav}</div>{seg}</div>
        <div className="card" style={{ padding: 10 }}>{grid}</div>
        {legend}
      </div>
      {!panel && !selectedId && (
        <button className="panel-reopen" onClick={() => setPanel(true)} aria-label="mostrar o painel do dia"><Icon name="chevLeft" /><span className="pixel">{sameDay(sel, now) ? 'hoje' : fmtDate(sel)}</span></button>
      )}
      {/* com um flick aberto, o painel do flick ocupa a direita */}
      {panel && !selectedId && <aside className="desk-panel panel-anim" style={{ width: 344, gap: 12 }}>
        <button className="icon-btn panel-close" onClick={() => setPanel(false)} aria-label="fechar o painel e expandir o calendário" title="fechar e expandir o calendário"><Icon name="chevRight" /></button>
        {dayList}
        <span className="pixel" style={{ fontSize: 15, marginTop: 8 }}>esta semana</span>
        <div className="card inset rows">
          <div><span className="muted">tarefas</span><span className="num">{w.count}</span></div>
          <div><span className="muted">horas na semana</span><span className="num">{hoursLabel(Math.round(w.total * 10) / 10)}</span></div>
          <div><span className="muted">dia mais pesado</span><span className="num warn">{w.heaviest.hours ? `${w.heaviest.label.toLowerCase()} · ${hoursLabel(Math.round(w.heaviest.hours * 10) / 10)}` : '—'}</span></div>
        </div>
      </aside>}
      {searching && <CalendarSearch onClose={() => setSearching(false)} onPick={goTo} />}
    </>
  )
}
