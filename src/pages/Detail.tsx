import { courseOf, coursesOf, isTask, spentOn } from '../lib/courses'
import { hideEmails } from '../lib/privacy'
import { startForItem } from '../components/Pomodoro'
import { canEndSeries, seriesEnd, seriesOf } from '../lib/series'
import { DateInput, fmtDate as fmtDay } from '../components/DateInput'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/PixelIcon'
import { useApp } from '../lib/AppContext'
// '' = painel fechado de propósito (no Início, null mostra o primeiro pendente; '' mostra "selecione um prazo")
const CLOSED = ''
import { isTauri } from '../lib/platform'
import { addDays, dayLabel, durLabel, fmtDate, fmtTime, leadLabel, startBy } from '../lib/logic'
import { isEventType, MISSED_REASONS, PRIORITY_LABEL, PRIORITY_COLOR, TYPE_ICON, TYPE_LABEL, missedVerb, doneVerb, type Item } from '../lib/types'
import { sourceText } from '../components/ui'

export function Detail({ item, panel }: { item: Item; panel?: boolean }) {
  const { now, update, remove, removeMany, toggleDone, openForm, select, settings, openMissed, reopen, items, sessions } = useApp()
  const spent = spentOn(item.id, sessions)
  const studyable = isTask(item)
  const [menu, setMenu] = useState(false)
  const [delAsk, setDelAsk] = useState(false)
  const series = seriesOf(items, item)
  const course = courseOf(item, coursesOf(settings))
  const due = new Date(item.due_at)
  const isEvent = isEventType(item.type)
  const sb = startBy(item)
  const leads = (settings.leadTimes[item.type] ?? []).map(leadLabel)

  const postpone = () => update(item.id, { due_at: addDays(due, 1).toISOString(), needs_confirmation: false })
  const del = () => { if (series.length > 1) setDelAsk(true); else if (confirm(`Apagar "${item.title}"?`)) void remove(item.id) }
  const future = series.filter((i) => new Date(i.due_at) >= due)
  const delBox = delAsk && (
    <div className="modal-back" style={{ zIndex: 60 }} onMouseDown={(e) => e.target === e.currentTarget && setDelAsk(false)}>
      <div className="card modal col" style={{ maxWidth: 400, gap: 12 }}>
        <span className="pixel" style={{ fontSize: 16 }}>APAGAR</span>
        <span style={{ fontSize: 14 }}>"{item.title}" se repete <b className="num">{series.length}</b> vezes. O que apagar?</span>
        <button className="btn ghost" style={{ color: 'var(--late)' }} onClick={() => { setDelAsk(false); void remove(item.id) }}>só este</button>
        <button className="btn ghost" style={{ color: 'var(--late)' }} onClick={() => { setDelAsk(false); void removeMany(future.map((i) => i.id)) }}>este e os próximos <span className="num">({future.length})</span></button>
        <button className="btn" style={{ background: 'var(--late)', borderColor: 'var(--late)' }} onClick={() => { setDelAsk(false); void removeMany(series.map((i) => i.id)) }}>todos <span className="num">({series.length})</span></button>
        <button className="btn ghost sm" onClick={() => setDelAsk(false)}>cancelar</button>
      </div>
    </div>
  )

  // Esc fecha o painel (se não tiver uma janela por cima, como o formulário)
  useEffect(() => {
    if (!panel) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-back')) select(CLOSED) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel, select])

  const head = (
    <div className="row between" style={{ position: 'relative' }}>
      {panel ? (
        <div className="row" style={{ gap: 6 }}>
          <span className="chip sm soft-primary"><Icon name={TYPE_ICON[item.type]} cell={1.5} />{TYPE_LABEL[item.type]}</span>
          <span className="chip sm soft">{sourceText(item)}</span>
          {course && <span className="chip sm soft" style={{ color: course.color }}>{course.name}</span>}
        </div>
      ) : (
        <div className="topbar grow">
          <button className="icon-btn" aria-label="voltar" onClick={() => select(null)}><Icon name="chevLeft" /></button>
          <h1>DETALHE</h1>
        </div>
      )}
      <div className="row" style={{ gap: 6 }}>
        <button className="icon-btn" aria-label="mais opções" onClick={() => setMenu(!menu)}><Icon name="dots" /></button>
        {panel && <button className="icon-btn" aria-label="fechar painel" title="fechar (Esc)" onClick={() => select(CLOSED)}><Icon name="close" cell={1.5} /></button>}
      </div>
      {menu && (
        <div className="card col menu-pop" style={{ position: 'absolute', right: 0, top: 42, zIndex: 30, padding: 6, gap: 2, minWidth: 150 }} onMouseLeave={() => setMenu(false)}>
          <button className="btn ghost sm" style={{ justifyContent: 'flex-start', border: 0 }} onClick={() => { setMenu(false); openForm({ mode: 'edit', item }) }}><Icon name="pencil" cell={1.5} />editar</button>
          <button className="btn ghost sm" style={{ justifyContent: 'flex-start', border: 0, color: 'var(--late)' }} onClick={() => { setMenu(false); del() }}><Icon name="trash" cell={1.5} />apagar</button>
        </div>
      )}
      {delBox}
    </div>
  )

  const content = (
    <>
      <div className={panel ? 'col' : 'card pad col'} style={{ gap: 6 }}>
        {!panel && (
          <div className="row" style={{ gap: 6 }}>
            <span className="chip sm soft-primary"><Icon name={TYPE_ICON[item.type]} cell={1.5} />{TYPE_LABEL[item.type]}</span>
            <span className="chip sm soft">{sourceText(item)}</span>
          </div>
        )}
        <h2 style={{ margin: 0, fontSize: panel ? 22 : 20, fontWeight: 600 }}>{item.title}</h2>
        {item.subtitle && <span className="muted" style={{ fontSize: 13 }}>{hideEmails(item.subtitle)}</span>}
      </div>

      {item.needs_confirmation && (
        <div className="card flat col" style={{ borderColor: 'var(--warn)', padding: '12px 14px', gap: 8 }}>
          <div className="row warn"><Icon name="hourglass" /><span className="pixel" style={{ fontSize: 13 }}>CONFIRMAR PRAZO</span></div>
          <span style={{ fontSize: 13 }}>O prazo foi calculado a partir do e-mail. Confere se está certo:</span>
          <span style={{ fontSize: 17, fontWeight: 600 }}>{fmtDate(due)} · {fmtTime(due)}</span>
          <div className="row">
            <button className="btn green sm grow" onClick={() => update(item.id, { needs_confirmation: false })}><Icon name="check" />está certo</button>
            <button className="btn ghost sm grow" onClick={() => openForm({ mode: 'edit', item })}><Icon name="pencil" />editar</button>
          </div>
        </div>
      )}

      <div className={'card rows' + (panel ? ' inset' : '')}>
        <Row icon="calendar" label={isEvent ? 'QUANDO' : 'ENTREGA'} value={item.type === 'aniversario' ? `${dayLabel(due, now)} · dia todo` : `${dayLabel(due, now)} · ${fmtTime(due)}`} />
        <Row icon="clock" label="DURAÇÃO" value={durLabel(item.duration_min)} />
        {!isEvent && item.status === 'pendente' && <Row icon="hourglass" label="COMECE ATÉ" value={`${dayLabel(sb, now)} · ${fmtTime(sb)}`} color="var(--warn)" />}
        {studyable && spent > 0 && (item.status === 'feito'
          ? <Row icon="clock" label="TEMPO REAL" value={`estimou ${durLabel(item.duration_min)} · levou ${durLabel(spent)}`} color={spent > item.duration_min * 1.2 ? 'var(--warn)' : 'var(--green)'} />
          : <Row icon="clock" label="FOCADO" value={`🍅 ${durLabel(spent)} de ${durLabel(item.duration_min)}`} color={spent > item.duration_min ? 'var(--warn)' : undefined} />)}
        <Row icon="flag" label="PRIORIDADE" value={PRIORITY_LABEL[item.priority]} color={PRIORITY_COLOR[item.priority]} />
        <Row icon="bell" label="AVISOS" value={leads.length ? leads.join(' · ') + ' antes' : 'nenhum'} />
      </div>

      {item.status === 'perdido' && (
        <div className={'card col' + (panel ? ' inset' : '')} style={{ padding: '12px 14px', gap: 8 }}>
          <div className="row between">
            <span className="row muted"><Icon name="note" cell={1.5} /><span className="label">{missedVerb(item.type)}</span></span>
            {item.missed_reason && <span className="chip sm soft">{MISSED_REASONS[item.missed_reason].label}</span>}
          </div>
          <span style={{ fontSize: 14, whiteSpace: 'pre-wrap', color: item.justification ? 'var(--text)' : 'var(--muted)' }}>{item.justification || 'sem justificativa escrita'}</span>
          <button className="primary pixel" style={{ background: 'none', border: 0, padding: 0, alignSelf: 'flex-start', fontSize: 12 }} onClick={() => openMissed({ item })}>editar justificativa</button>
        </div>
      )}

      {canEndSeries(item) && series.length > 1 && <SeriesEndBox key={'fim-' + item.id} item={item} inset={!!panel} />}

      <MyNote key={item.id} item={item} inset={!!panel} />

      {(item.notes || item.link) && (
        <div className={'card col' + (panel ? ' inset' : '')} style={{ padding: '12px 14px', gap: 6 }}>
          <div className="row"><Icon name={item.source === 'gmail' ? 'mail' : 'pencil'} cell={1.5} className="muted" /><span className="label">{item.source === 'gmail' ? 'do e-mail' : 'anotações'}</span></div>
          {item.notes && <span className="muted" style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{item.notes}</span>}
          {item.link && <a href={item.link} target="_blank" rel="noreferrer" className="primary" style={{ fontWeight: 600, fontSize: 13, textDecoration: 'none' }} onClick={(e) => { if (isTauri) { e.preventDefault(); void import('@tauri-apps/plugin-opener').then((o) => o.openUrl(item.link!)) } }}>{item.source === 'gmail' ? 'abrir no Gmail ›' : item.source === 'notion' ? 'abrir no Notion ›' : 'abrir link ›'}</a>}
        </div>
      )}
    </>
  )

  const canMiss = item.status === 'pendente' && (!isEvent || due < now)
  const actions = item.status === 'perdido' ? (
    <button className="btn ghost" onClick={() => reopen(item)}>desfazer "{missedVerb(item.type)}"</button>
  ) : (
    <>
      {item.status === 'pendente' && studyable && <button className="btn ghost" style={{ padding: '10px 12px', fontSize: 16 }} title="focar nisso (pomodoro)" aria-label="focar nisso" onClick={() => startForItem(item, coursesOf(settings))}>🍅</button>}
      {item.status === 'pendente' && !isEvent && <button className="btn ghost" style={{ padding: '12px 13px' }} title="adiar 1 dia" aria-label="adiar 1 dia" onClick={postpone}><Icon name="clock" /></button>}
      {canMiss && <button className="btn ghost" style={{ color: 'var(--muted)' }} onClick={() => openMissed({ item })}><Icon name="close" cell={1.5} />{missedVerb(item.type)}</button>}
      {item.status === 'feito'
        ? <button className="btn ghost" onClick={() => toggleDone(item)}>desfazer "{doneVerb(item.type)}"</button>
        : <button className="btn green" data-no-click onClick={() => toggleDone(item)}><Icon name="check" />{doneVerb(item.type).toUpperCase()}</button>}
    </>
  )

  if (panel) return (<>{head}{content}<div style={{ flex: 1 }} /><div className="row actions-row" style={{ gap: 10 }}>{actions}</div></>)
  return (
    <div className="page" style={{ paddingBottom: 110, gap: 12 }}>
      {head}{content}
      <div className="sticky-actions">{actions}</div>
    </div>
  )
}

function Row({ icon, label, value, color }: { icon: Parameters<typeof Icon>[0]['name']; label: string; value: string; color?: string }) {
  return (
    <div>
      <span className="row muted"><Icon name={icon} cell={1.5} /><span className="label">{label}</span></span>
      <span style={{ fontWeight: 500, color }}>{value}</span>
    </div>
  )
}

/** "minha nota": o porquê de ter atrasado ou qualquer coisa importante. Salva sozinha. */
function MyNote({ item, inset }: { item: Item; inset: boolean }) {
  const { settings, saveSettings } = useApp()
  const saved = settings.itemNotes?.[item.id] ?? ''
  const [text, setText] = useState(saved)
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<string | null>(null)
  useEffect(() => { if (pending.current === null) setText(saved) }, [saved])

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const v = pending.current; if (v === null) return
    pending.current = null; setState('saving')
    await saveSettings((s) => {
      const notes = { ...(s.itemNotes ?? {}) }
      if (v.trim()) notes[item.id] = v.trimEnd(); else delete notes[item.id]
      return { itemNotes: notes }
    })
    setState('saved')
  }, [saveSettings, item.id])
  useEffect(() => () => { void flush() }, [flush]) // fechou o painel no meio: salva mesmo assim

  const change = (v: string) => {
    setText(v); pending.current = v; setState('idle')
    clearTimeout(timer.current); timer.current = setTimeout(() => void flush(), 800)
  }
  return (
    <div className={'card col' + (inset ? ' inset' : '')} style={{ padding: '12px 14px', gap: 6 }}>
      <div className="row between">
        <span className="row muted" style={{ gap: 6 }}><Icon name="note" cell={1.5} /><span className="label">minha nota</span></span>
        <span className="small muted">{state === 'saving' ? 'salvando...' : state === 'saved' ? 'salvo ✓' : ''}</span>
      </div>
      <textarea className="note-area" value={text} onChange={(e) => change(e.target.value)} onBlur={() => void flush()}
        placeholder="por que atrasou, o que falta, algo importante..." rows={text ? Math.min(8, Math.max(2, text.split('\n').length)) : 2} />
    </div>
  )
}

/** "Termina em": encerra pelo Flick uma série da Agenda que não tem data de fim (a Agenda do Google não muda). */
function SeriesEndBox({ item, inset }: { item: Item; inset: boolean }) {
  const { settings, setSeriesEnd } = useApp()
  const end = seriesEnd(item, settings.seriesEnds)
  const d = new Date(item.due_at)
  const itemDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const [editing, setEditing] = useState(false)
  const [day, setDay] = useState(end ?? itemDay)
  const open = () => { setDay(end ?? itemDay); setEditing(true) }
  const save = async () => { await setSeriesEnd(item, day); setEditing(false) }

  return (
    <div className={'card col' + (inset ? ' inset' : '')} style={{ padding: '12px 14px', gap: 8 }}>
      <div className="row"><Icon name="calendar" cell={1.5} className="muted" /><span className="label">termina em</span></div>
      {editing ? (
        <>
          <span className="muted" style={{ fontSize: 13 }}>Último dia da série. Depois dele, o Flick esconde as repetições (a sua Agenda do Google não muda).</span>
          <div className="row wrap" style={{ gap: 8 }}>
            <span className="input" style={{ width: 170 }}><DateInput value={day} onChange={setDay} aria-label="último dia da série" /></span>
            <button className="btn sm green" onClick={() => void save()}><Icon name="check" cell={1.5} />salvar</button>
            <button className="btn sm ghost" onClick={() => setEditing(false)}>cancelar</button>
          </div>
        </>
      ) : end ? (
        <>
          <span style={{ fontSize: 14 }}>Termina em <b className="num">{fmtDay(end)}</b>. As repetições depois disso ficam escondidas.</span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm ghost" onClick={open}><Icon name="pencil" cell={1.5} />mudar</button>
            <button className="btn sm ghost" onClick={() => void setSeriesEnd(item, null)}>tirar o fim</button>
          </div>
        </>
      ) : (
        <>
          <span className="muted" style={{ fontSize: 13 }}>Esta série vem da Agenda. Se ela não tem data de fim, marque aqui quando acaba.</span>
          <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={open}><Icon name="calendar" cell={1.5} />definir o último dia</button>
        </>
      )}
    </div>
  )
}
