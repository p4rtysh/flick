import { useEffect, useState } from 'react'
import { Icon } from './PixelIcon'
import { Tomato } from './Tomato'
import { useAnimatedClose } from './ui'
import { useApp } from '../lib/AppContext'
import { notify } from '../lib/platform'
import { playSound } from '../lib/sounds'
import { courseOf, coursesOf, isTask } from '../lib/courses'
import { dayLabel, fmtTime, sameDay } from '../lib/logic'
import { fmtClock, getPomo, isActive, remaining, start, stop, tick, toggle, usePomo } from '../lib/pomodoro'
import type { Item } from '../lib/types'

/** Roda uma vez no app: troca de fase, salva o foco concluído e avisa. */
export function PomodoroEngine() {
  const { logFocus, showNotice } = useApp()
  useEffect(() => {
    const run = () => {
      const r = tick()
      if (r.log) void logFocus(r.log)
      if (r.notice) { playSound(r.notice.phase); void notify(r.notice.title, r.notice.body); showNotice(`${r.notice.title} ${r.notice.body}`) }
    }
    run()
    const id = setInterval(run, 1000)
    return () => clearInterval(id)
  }, [logFocus, showNotice])
  return null
}

/** Começa um foco num flick (o curso vem junto). */
export function startForItem(i: Item, courses = coursesOf({})) {
  const c = courseOf(i, courses)
  start({ itemId: i.id, courseId: c?.id ?? null, label: i.title })
}

function useSecond(on: boolean) {
  const [, setT] = useState(0)
  useEffect(() => { if (!on) return; const id = setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(id) }, [on])
}

/** O tomatinho. "side" = menu lateral do PC (sempre visível); "float" = celular (só quando está rodando). */
export function PomodoroWidget({ variant }: { variant: 'side' | 'float' }) {
  const s = usePomo()
  const { logFocus } = useApp()
  const [choose, setChoose] = useState(false)
  const active = isActive(s)
  useSecond(s.running)
  if (variant === 'float' && !active) return choose ? <StartChooser onClose={() => setChoose(false)} /> : null

  const ms = remaining(s)
  const clock = fmtClock(ms)
  const onTomato = () => { if (active) toggle(); else setChoose(true) }
  const finish = () => { const log = stop(); if (log) void logFocus(log) }
  const status = !active ? 'clique para focar' : s.phase === 'pausa' ? (s.running ? 'pausa ☕' : 'pausa acabou') : s.running ? 'focando' : 'pausado'

  return (
    <>
      <div className={'pomo pomo-' + variant + (s.phase === 'pausa' ? ' is-break' : '')}>
        <button className="pomo-tomato" onClick={onTomato} title={active ? (s.running ? 'pausar' : 'continuar') : 'começar um foco de 25 min'}>
          <Tomato time={clock} size={variant === 'side' ? 84 : 64} blink={s.running} paused={active && !s.running} />
        </button>
        <div className="pomo-info">
          <span className={'pomo-status' + (s.phase === 'pausa' ? ' green' : '')}>{status}{active && s.rounds > 0 ? ` · 🍅×${s.rounds}` : ''}</span>
          {s.label && active && <span className="pomo-label truncate" title={s.label}>{s.label}</span>}
          {active && (
            <span className="row" style={{ gap: 2 }}>
              <button className="icon-btn sm" aria-label={s.running ? 'pausar' : 'continuar'} onClick={() => toggle()}><Icon name={s.running ? 'pause' : 'play'} cell={1.25} /></button>
              <button className="icon-btn sm" aria-label="terminar e salvar o tempo" title="terminar (salva o tempo focado)" onClick={finish}><Icon name="check" cell={1.25} /></button>
            </span>
          )}
        </div>
      </div>
      {choose && <StartChooser onClose={() => setChoose(false)} />}
    </>
  )
}

/** "O que vai estudar?" — flicks marcados pra hoje, a fazer, ou estudo livre num curso. */
export function StartChooser({ onClose: closed }: { onClose: () => void }) {
  const { items, settings, now } = useApp()
  const courses = coursesOf(settings)
  const [closing, close] = useAnimatedClose(closed)
  const [mins, setMins] = useState(getPomo().focusMin || 25)
  const tasks = items.filter((i) => i.status === 'pendente' && isTask(i))
  const today = tasks.filter((i) => i.planned_at && sameDay(new Date(i.planned_at), now)).sort((a, b) => (a.planned_at ?? '').localeCompare(b.planned_at ?? ''))
  const todo = tasks.filter((i) => !today.includes(i) && courseOf(i, courses)).sort((a, b) => a.due_at.localeCompare(b.due_at)).slice(0, 6)
  const go = (o: Parameters<typeof start>[0]) => { start({ ...o, focusMin: mins }); close() }
  const Row = ({ i }: { i: Item }) => {
    const c = courseOf(i, courses)
    return (
      <button className="chooser-row" onClick={() => go({ itemId: i.id, courseId: c?.id ?? null, label: i.title })} style={{ '--cc': c?.color ?? 'var(--border)' } as React.CSSProperties}>
        <b className="truncate">{i.title}</b>
        <span className="small muted">{i.planned_at && today.includes(i) ? `marcado ${fmtTime(new Date(i.planned_at))}` : `entrega ${dayLabel(new Date(i.due_at), now)}`}{c ? ` · ${c.name}` : ''}</span>
      </button>
    )
  }
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal col" style={{ maxWidth: 440, gap: 12, maxHeight: '86vh', overflow: 'auto' }}>
        <div className="row between"><span className="pixel" style={{ fontSize: 16 }}>🍅 O QUE VAI ESTUDAR?</span><button className="icon-btn" aria-label="fechar" onClick={close}><Icon name="close" cell={1.5} /></button></div>
        <div className="row" style={{ gap: 6, alignItems: 'center' }}><span className="small muted">foco de</span>
          {[15, 25, 50].map((m) => <button key={m} className={'chip sm' + (mins === m ? ' on' : '')} onClick={() => setMins(m)}><span className="num">{m} min</span></button>)}</div>
        {today.length > 0 && <><span className="label">marcados pra hoje</span>{today.map((i) => <Row key={i.id} i={i} />)}</>}
        {todo.length > 0 && <><span className="label">a fazer</span>{todo.map((i) => <Row key={i.id} i={i} />)}</>}
        <span className="label">estudo livre</span>
        <div className="row wrap" style={{ gap: 6 }}>{courses.map((c) => (
          <button key={c.id} className="chip sm typed" style={{ '--tc': c.color } as React.CSSProperties} onClick={() => go({ courseId: c.id, label: c.name })}>
            <span className="tic"><i className="cc-dot" style={{ background: 'currentColor' }} /></span>{c.name}</button>))}
          <button className="chip sm" onClick={() => go({ label: 'foco' })}>só focar</button>
        </div>
      </div>
    </div>
  )
}
