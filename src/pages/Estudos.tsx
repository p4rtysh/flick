import { useMemo, useState } from 'react'
import { DateInput } from '../components/DateInput'
import { Icon } from '../components/PixelIcon'
import { useAnimatedClose, useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { addDays, dayLabel, durLabel, fmtTime, itemStatus, sameDay, startBy, startOfDay, toLocalInput, toLocalTime } from '../lib/logic'
import { COURSE_COLORS, courseMinutes, courseOf, coursesOf, isTask, newCourseId, spentOn, stageOf, weekStartMonday, type Course, type Stage } from '../lib/courses'
import { StartChooser, startForItem } from '../components/Pomodoro'
import { usePomo } from '../lib/pomodoro'
import { isBuiltinSource, TYPE_ICON, type Item } from '../lib/types'
import { Trilhas } from './Trilhas'
import { trailProgress } from '../lib/trails'
import { TimeInput } from '../components/TimeInput'

const STAGES: { id: Stage; label: string; hint: string }[] = [
  { id: 'afazer', label: 'a fazer', hint: 'arraste os cards entre as colunas' },
  { id: 'fazendo', label: 'em andamento', hint: 'o que você já começou · horário é opcional' },
  { id: 'entregue', label: 'entregue', hint: 'as 20 mais recentes' },
]

export function Estudos() {
  const { items, settings, now } = useApp()
  const desk = useIsDesktop()
  const courses = coursesOf(settings)
  const [tab, setTab] = useState<'geral' | 'quadro' | 'trilhas'>('geral')
  const [filter, setFilter] = useState<string>('todos')
  const [manage, setManage] = useState(false)
  const [plan, setPlan] = useState<Item | null>(null)
  const [pomoPick, setPomoPick] = useState(false)

  const withCourse = useMemo(() => items
    .filter((i) => i.status !== 'ignorado')
    .map((i) => ({ i, c: courseOf(i, courses) }))
    .filter((x) => x.c), [items, courses])

  const header = (
    <div className="row between wrap" style={{ gap: 10 }}>
      <h1 className="page-title">ESTUDOS</h1>
      <div className="row" style={{ gap: 4 }}>
        <button className={'chip sm' + (tab === 'geral' ? ' on' : '')} onClick={() => setTab('geral')}>visão geral</button>
        <button className={'chip sm' + (tab === 'quadro' ? ' on' : '')} onClick={() => setTab('quadro')}>quadro</button>
        <button className={'chip sm' + (tab === 'trilhas' ? ' on' : '')} onClick={() => setTab('trilhas')}>trilhas</button>
        <button className="btn sm" style={{ marginLeft: 4 }} onClick={() => setPomoPick(true)} title="começar um foco (pomodoro)">🍅 focar</button>
        <button className="icon-btn sm" title="cursos" aria-label="editar cursos" onClick={() => setManage(true)} style={{ marginLeft: 4 }}><Icon name="gear" cell={1.5} /></button>
      </div>
    </div>
  )

  return (
    <div className={desk ? 'desk-scroll' : 'page'} style={{ gap: 14 }}>
      {header}
      {tab === 'trilhas' ? <Trilhas /> : tab === 'geral'
        ? <Overview courses={courses} list={withCourse} now={now} onOpen={(id) => { setFilter(id); setTab('quadro') }} onTrails={() => setTab('trilhas')} />
        : <Board courses={courses} list={withCourse} filter={filter} setFilter={setFilter} now={now} onPlan={setPlan} />}
      {plan && <PlanModal item={plan} onClose={() => setPlan(null)} />}
      {manage && <CourseManager onClose={() => setManage(false)} />}
      {pomoPick && <StartChooser onClose={() => setPomoPick(false)} />}
    </div>
  )
}

type Row = { i: Item; c: Course | null }

// ------------------------------------------------------------------ visão geral
function Overview({ courses, list, now, onOpen, onTrails }: { courses: Course[]; list: Row[]; now: Date; onOpen: (id: string) => void; onTrails: () => void }) {
  const { settings, items, sessions } = useApp()
  const trails = (settings.trails ?? []).filter((t) => !t.archived)
  const monday = weekStartMonday(now)
  const weekStart = startOfDay(now), weekEnd = addDays(weekStart, 7)
  return (
    <div className="course-grid">
      {courses.map((c) => {
        const mine = list.filter((x) => x.c?.id === c.id).map((x) => x.i)
        const tasks = mine.filter(isTask)
        const pending = tasks.filter((i) => i.status === 'pendente').sort((a, b) => a.due_at.localeCompare(b.due_at))
        const recentDone = tasks.filter((i) => i.status === 'feito' && i.completed_at && new Date(i.completed_at) > addDays(now, -30)).length
        const total = pending.length + recentDone
        const next = pending[0]
        const nextClass = mine.filter((i) => !isTask(i) && i.status === 'pendente' && new Date(i.due_at) > now).sort((a, b) => a.due_at.localeCompare(b.due_at))[0]
        const planned = tasks.filter((i) => i.status === 'pendente' && i.planned_at && new Date(i.planned_at) >= weekStart && new Date(i.planned_at) < weekEnd)
        const plannedH = planned.reduce((s, i) => s + i.duration_min, 0) / 60
        const late = pending.filter((i) => new Date(i.due_at) < now).length
        const focusedH = courseMinutes(c.id, sessions, monday) / 60
        return (
          <div key={c.id} className="card course-card" style={{ '--cc': c.color } as React.CSSProperties}>
            <div className="row between" style={{ gap: 8 }}>
              <span className="row" style={{ gap: 8, minWidth: 0 }}><i className="cc-dot" /><span className="pixel truncate" style={{ fontSize: 15 }}>{c.name}</span></span>
              {c.link && <a className="chip sm soft" href={c.link} target="_blank" rel="noreferrer">abrir ↗</a>}
            </div>

            {c.kind === 'livre' ? (
              <div className="col" style={{ gap: 6 }}>
                <span className="small muted">meta: <b className="num">{c.weeklyGoalH ?? 5}h</b> por semana (seg a dom)</span>
                <Progress value={focusedH} max={c.weeklyGoalH ?? 5} label={focusedH >= (c.weeklyGoalH ?? 5) ? `${round1(focusedH)}h focadas · meta batida! ✦` : `${round1(focusedH)}h focadas · faltam ${round1((c.weeklyGoalH ?? 5) - focusedH)}h`} />
                {plannedH > 0 && <span className="small muted">+ {round1(plannedH)}h marcadas no quadro</span>}
              </div>
            ) : (
              <div className="col" style={{ gap: 6 }}>
                <Progress value={recentDone} max={Math.max(total, 1)} label={total ? `${recentDone} de ${total} entregues` : 'nada pendente ✿'} />
                <div className="cc-rows">
                  <span><Icon name="hourglass" cell={1.25} />{next ? <><b className="truncate">{next.title}</b><em className={new Date(next.due_at) < now ? 'late' : ''}>{dayLabel(new Date(next.due_at), now)} {fmtTime(new Date(next.due_at))}</em></> : <span className="muted">sem entregas</span>}</span>
                  {nextClass && <span><Icon name={TYPE_ICON[nextClass.type]} cell={1.25} /><b className="truncate">{nextClass.title}</b><em>{dayLabel(new Date(nextClass.due_at), now)} {fmtTime(new Date(nextClass.due_at))}</em></span>}
                  <span><Icon name="clock" cell={1.25} /><span className="muted">{planned.length ? `${planned.length} marcada(s) esta semana · ${round1(plannedH)}h` : 'nada marcado esta semana'}</span></span>
                  {focusedH > 0 && <span><Icon name="hourglass" cell={1.25} /><span className="muted">🍅 {round1(focusedH)}h focadas esta semana</span></span>}
                </div>
              </div>
            )}

            {trails.filter((t) => t.course === c.id).slice(0, 3).map((t) => {
              const p = trailProgress(t, items)
              return (
                <button key={t.id} className="trail-mini" onClick={onTrails} title="abrir trilhas">
                  <span className="row between"><b className="truncate">{t.name}</b><span className="num small">{p.done}/{p.total}</span></span>
                  <span className="cc-bar"><span style={{ width: `${p.pct}%` }} /></span>
                  {p.next && <span className="small muted truncate">próximo: {p.next.title}</span>}
                </button>
              )
            })}
            <div className="row between" style={{ marginTop: 'auto' }}>
              <span className="small">{pending.length ? <><b className="num">{pending.length}</b> pendente(s){late ? <span className="late"> · {late} atrasada(s)</span> : ''}</> : <span className="muted">em dia</span>}</span>
              <button className="btn ghost sm" onClick={() => onOpen(c.id)}>ver no quadro</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className="col" style={{ gap: 3 }}>
      <div className="cc-bar"><span style={{ width: `${pct}%` }} /></div>
      <span className="small muted">{label}</span>
    </div>
  )
}
const round1 = (n: number) => Math.round(n * 10) / 10

// ------------------------------------------------------------------ quadro
function Board({ courses, list, filter, setFilter, now, onPlan }: { courses: Course[]; list: Row[]; filter: string; setFilter: (f: string) => void; now: Date; onPlan: (i: Item) => void }) {
  const { update, toggleDone, settings, saveSettings } = useApp()
  const desk = useIsDesktop()
  const prog = settings.inProgress ?? {}
  const [over, setOver] = useState<Stage | null>(null)
  const rows = list.filter((x) => isTask(x.i) && (filter === 'todos' || x.c?.id === filter) && x.i.status !== 'perdido')
  const col = (s: Stage) => {
    const list = rows.filter((x) => stageOf(x.i, prog) === s)
      .sort((a, b) => (s === 'fazendo' ? (a.i.planned_at ?? '').localeCompare(b.i.planned_at ?? '') : s === 'entregue' ? (b.i.completed_at ?? '').localeCompare(a.i.completed_at ?? '') : a.i.due_at.localeCompare(b.i.due_at)))
    return s === 'entregue' ? list.slice(0, 20) : list // entregues: as 20 mais recentes
  }

  const setProg = (id: string, on: boolean) => {
    const next = { ...prog }
    if (on) next[id] = next[id] ?? new Date().toISOString(); else delete next[id]
    return saveSettings({ inProgress: next })
  }
  const moveTo = async (i: Item, s: Stage) => {
    const from = stageOf(i, prog)
    if (from === s) return
    if (from === 'entregue') await toggleDone(i) // volta a pendente
    if (s === 'fazendo') await setProg(i.id, true)
    if (s === 'afazer') { if (i.planned_at) await update(i.id, { planned_at: null }); await setProg(i.id, false) }
    if (s === 'entregue') { await toggleDone(i); if (prog[i.id]) await setProg(i.id, false) }
  }
  const drop = (s: Stage) => (e: React.DragEvent) => {
    e.preventDefault(); setOver(null)
    const id = e.dataTransfer.getData('text/flick'); const it = rows.find((x) => x.i.id === id)?.i
    if (it) void moveTo(it, s)
  }

  return (
    <>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className={'chip sm' + (filter === 'todos' ? ' on' : '')} onClick={() => setFilter('todos')}>todos</button>
        {courses.map((c) => (
          <button key={c.id} className={'chip sm typed' + (filter === c.id ? ' on' : '')} style={{ '--tc': c.color } as React.CSSProperties} onClick={() => setFilter(c.id)}>
            <span className="tic"><i className="cc-dot" style={{ background: 'currentColor' }} /></span>{c.name}</button>
        ))}
      </div>
      <div className="board">
        {STAGES.map((st) => {
          const cards = col(st.id)
          return (
            <section key={st.id} className={'board-col' + (over === st.id ? ' over' : '')}
              onDragOver={(e) => { e.preventDefault(); setOver(st.id) }} onDragLeave={() => setOver(null)} onDrop={drop(st.id)}>
              <header><span className="pixel">{st.label}</span><span className="badge-count">{cards.length}</span></header>
              <span className="small muted">{st.id === 'afazer' && !desk ? 'toque em "marcar horário" para escolher quando fazer' : st.hint}</span>
              {cards.map(({ i, c }) => <BoardCard key={i.id} i={i} c={c} now={now} stage={st.id} onMove={(s) => void moveTo(i, s)} onPlan={() => onPlan(i)} />)}
              {!cards.length && <span className="board-empty">{st.id === 'fazendo' ? 'nada em andamento. arraste uma atividade pra cá' : st.id === 'afazer' ? 'tudo planejado ✿' : '—'}</span>}
            </section>
          )
        })}
      </div>
    </>
  )
}

function BoardCard({ i, c, now, stage, onMove, onPlan }: { i: Item; c: Course | null; now: Date; stage: Stage; onMove: (s: Stage) => void; onPlan: () => void }) {
  const { select, sessions, settings } = useApp()
  const pomo = usePomo()
  const spent = spentOn(i.id, sessions)
  const focusing = pomo.itemId === i.id && (pomo.running || pomo.roundStartedAt !== null)
  const due = new Date(i.due_at)
  const sb = startBy(i)
  const late = stage !== 'entregue' && due < now
  const planned = i.planned_at ? new Date(i.planned_at) : null
  const plannedLate = stage === 'fazendo' && planned && planned.getTime() + i.duration_min * 60000 < now.getTime()
  return (
    <div className="card board-card" draggable onDragStart={(e) => { e.dataTransfer.setData('text/flick', i.id); e.dataTransfer.effectAllowed = 'move' }}
      style={{ '--cc': c?.color ?? 'var(--border)' } as React.CSSProperties} onClick={() => select(i.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && select(i.id)}>
      <span className="row" style={{ gap: 6, minWidth: 0 }}>
        <span style={{ color: `var(--t-${i.type})`, display: 'flex' }}><Icon name={TYPE_ICON[i.type]} cell={1.5} /></span>
        <b className={'truncate' + (stage === 'entregue' ? ' muted' : '')} style={stage === 'entregue' ? { textDecoration: 'line-through' } : undefined}>{i.title}</b>
      </span>
      <span className="small muted row wrap" style={{ gap: 6 }}>
        {c && <span style={{ color: c.color }}>{c.name}</span>}
        <span className={late ? 'late' : ''}>{late ? 'venceu' : 'entrega'} {dayLabel(due, now)} {fmtTime(due)}</span>
        <span>· {spent ? <span className={spent > i.duration_min ? 'late' : ''}>🍅 {durLabel(spent)} de {durLabel(i.duration_min)}</span> : durLabel(i.duration_min)}</span>
      </span>
      {stage === 'fazendo' && planned && (
        <button className={'plan-slot' + (plannedLate ? ' late' : sameDay(planned, now) ? ' today' : '')} onClick={(e) => { e.stopPropagation(); onPlan() }} title="remarcar">
          <Icon name="clock" cell={1.25} />{plannedLate ? 'era ' : ''}{dayLabel(planned, now)} · {fmtTime(planned)}–{fmtTime(new Date(planned.getTime() + i.duration_min * 60000))}
        </button>
      )}
      {stage === 'fazendo' && !planned && (
        <button className="plan-slot" onClick={(e) => { e.stopPropagation(); onPlan() }}><Icon name="clock" cell={1.25} />marcar horário (opcional)</button>
      )}
      {stage === 'afazer' && <span className={'small ' + (sb <= now ? 'late' : 'warn')}>comece até {dayLabel(sb, now)} {fmtTime(sb)}</span>}
      {stage === 'entregue' && !isBuiltinSource(i.source) && (() => { const st = itemStatus(i, now); return <span className={'small ' + (st.tone === 'warn' ? 'warn' : 'green')}>{st.text}</span> })()}
      <div className="row board-actions" onClick={(e) => e.stopPropagation()}>
        {stage !== 'afazer' && <button className="btn ghost sm" onClick={() => onMove(stage === 'entregue' ? 'fazendo' : 'afazer')} aria-label="voltar"><Icon name="chevLeft" cell={1.25} /></button>}
        {stage === 'afazer' && <button className="btn ghost sm grow" onClick={onPlan}><Icon name="clock" cell={1.25} />marcar horário</button>}
        {stage !== 'entregue' && <button className={'btn ghost sm' + (focusing ? ' pomo-on' : '')} title="focar nisso (pomodoro)" aria-label="focar nisso" onClick={() => startForItem(i, coursesOf(settings))} disabled={focusing}>🍅</button>}
        {stage === 'fazendo' && <button className="btn green sm grow" onClick={() => onMove('entregue')}><Icon name="check" cell={1.25} />entreguei</button>}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ marcar horário
/** Sugestão: o "comece até"; se já passou, a próxima meia hora a partir de agora. */
function suggest(i: Item, now: Date) {
  if (i.planned_at) return new Date(i.planned_at)
  const sb = startBy(i)
  if (sb > now) return sb
  const d = new Date(now); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); return d
}

function PlanModal({ item, onClose: closed }: { item: Item; onClose: () => void }) {
  const { update, now } = useApp()
  const s = suggest(item, now)
  const [date, setDate] = useState(toLocalInput(s))
  const [time, setTime] = useState(toLocalTime(s))
  const [closing, close] = useAnimatedClose(closed)
  const at = new Date(`${date}T${time}`)
  const end = new Date(at.getTime() + item.duration_min * 60000)
  const due = new Date(item.due_at)
  const afterDue = end > due
  const save = async () => { await update(item.id, { planned_at: at.toISOString() }); close() }
  const quick = [
    { l: 'hoje à noite', d: (() => { const d = new Date(now); d.setHours(19, 0, 0, 0); return d })() },
    { l: 'amanhã cedo', d: (() => { const d = addDays(startOfDay(now), 1); d.setHours(9, 0, 0, 0); return d })() },
    { l: 'amanhã à noite', d: (() => { const d = addDays(startOfDay(now), 1); d.setHours(19, 0, 0, 0); return d })() },
  ].filter((q) => q.d > now)
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal col" style={{ maxWidth: 440, gap: 12 }}>
        <span className="pixel" style={{ fontSize: 16 }}>QUANDO VOCÊ VAI FAZER?</span>
        <span style={{ fontSize: 14 }}><b>{item.title}</b> · leva {durLabel(item.duration_min)} · entrega {dayLabel(due, now)} {fmtTime(due)}</span>
        <div className="row wrap" style={{ gap: 6 }}>{quick.map((q) => <button key={q.l} className="chip sm" onClick={() => { setDate(toLocalInput(q.d)); setTime(toLocalTime(q.d)) }}>{q.l}</button>)}</div>
        <div className="row" style={{ gap: 8 }}>
          <span className="input grow"><DateInput value={date} onChange={setDate} /></span>
          <span className="input" style={{ width: 130 }}><Icon name="clock" /><TimeInput value={time} onChange={setTime} /></span>
        </div>
        {!Number.isNaN(at.getTime()) && <span className={'small ' + (afterDue ? 'late' : 'muted')}>{afterDue ? `⚠ termina depois da entrega (${fmtTime(end)}). Que tal mais cedo?` : `das ${fmtTime(at)} às ${fmtTime(end)} · aparece na sua semana e o Flick avisa na hora`}</span>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={close}>cancelar</button>
          <button className="btn" disabled={Number.isNaN(at.getTime())} onClick={() => void save()}><Icon name="check" />marcar</button>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ editar cursos
function CourseManager({ onClose: closed }: { onClose: () => void }) {
  const { settings, saveSettings } = useApp()
  const [list, setList] = useState<Course[]>(() => coursesOf(settings).map((c) => ({ ...c })))
  const [closing, close] = useAnimatedClose(closed)
  const set = (k: number, p: Partial<Course>) => setList(list.map((c, j) => (j === k ? { ...c, ...p } : c)))
  const add = () => setList([...list, { id: newCourseId('novo curso', list), name: 'Novo curso', color: COURSE_COLORS[list.length % COURSE_COLORS.length], link: null, keywords: [], kind: 'curso' }])
  const save = async () => { await saveSettings({ courses: list.filter((c) => c.name.trim()) }); close() }
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal col" style={{ maxWidth: 620, gap: 12, maxHeight: '88vh', overflow: 'auto' }}>
        <div className="row between"><span className="pixel" style={{ fontSize: 16 }}>CURSOS</span><button className="icon-btn" aria-label="fechar" onClick={close}><Icon name="close" cell={1.5} /></button></div>
        <span className="small muted">Os prazos entram no curso pelas <b>palavras</b> do título (ex.: "java", "inglês"). Dá para escolher o curso na mão no formulário também.</span>
        {list.map((c, k) => (
          <div key={c.id} className="card inset col" style={{ gap: 8, padding: 12, borderLeft: `4px solid ${c.color}` }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="input grow"><input value={c.name} onChange={(e) => set(k, { name: e.target.value })} placeholder="nome" /></span>
              <button className={'chip sm' + (c.kind === 'livre' ? ' on' : '')} onClick={() => set(k, { kind: c.kind === 'livre' ? 'curso' : 'livre' })} title="estudo por conta própria: meta de horas por semana">por conta própria</button>
              <button className="icon-btn sm" aria-label="remover curso" onClick={() => { if (confirm(`Remover "${c.name}"? Os prazos continuam, só saem do curso.`)) setList(list.filter((_, j) => j !== k)) }}><Icon name="trash" cell={1.25} /></button>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>{COURSE_COLORS.map((col) => (
              <button key={col} aria-label="cor" className={'swatch' + (c.color === col ? ' on' : '')} style={{ background: col }} onClick={() => set(k, { color: col })} />))}</div>
            <span className="input"><Icon name="link" /><input value={c.link ?? ''} onChange={(e) => set(k, { link: e.target.value.trim() || null })} placeholder="link da plataforma (opcional)" /></span>
            <span className="input"><input value={c.keywords.join(', ')} onChange={(e) => set(k, { keywords: e.target.value.split(',').map((w) => w.trim()).filter(Boolean) })} placeholder="palavras (separadas por vírgula)" /></span>
            {c.kind === 'livre' && (
              <span className="row" style={{ gap: 8, alignItems: 'center' }}><span className="small">meta por semana</span>
                <span className="input" style={{ width: 90, minHeight: 34 }}><input type="number" min={1} value={c.weeklyGoalH ?? 5} onChange={(e) => set(k, { weeklyGoalH: Math.max(1, Number(e.target.value) || 1) })} /><span className="small">h</span></span></span>
            )}
          </div>
        ))}
        <button className="btn ghost" onClick={add}><Icon name="plus" cell={1.5} />adicionar curso</button>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={close}>cancelar</button>
          <button className="btn" onClick={() => void save()}><Icon name="check" />salvar</button>
        </div>
      </div>
    </div>
  )
}
