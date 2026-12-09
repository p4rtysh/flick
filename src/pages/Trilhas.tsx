import { useEffect, useRef, useState } from 'react'
import { DateInput } from '../components/DateInput'
import { Icon } from '../components/PixelIcon'
import { useAnimatedClose } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { addDays, dayLabel, fmtTime, startOfDay } from '../lib/logic'
import { coursesOf, stageOf, type Course } from '../lib/courses'
import { guessKind, MATERIAL_LABEL, newTrail, topicDone, topicItem, topicsFromText, trailProgress, uid, type Material, type Topic, type Trail } from '../lib/trails'

/** Aba "trilhas" da página Estudos. */
export function Trilhas() {
  const { settings, items, saveSettings } = useApp()
  const courses = coursesOf(settings)
  const trails = settings.trails ?? []
  const [open, setOpen] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const visible = trails.filter((t) => !!t.archived === showArchived)
  const add = async () => {
    const course = courses.find((c) => c.kind === 'livre')?.id ?? courses[0]?.id ?? ''
    const t = newTrail(course)
    await saveSettings({ trails: [...trails, t] })
    setOpen(t.id)
  }
  const current = trails.find((t) => t.id === open)

  return (
    <>
      <div className="row between wrap" style={{ gap: 8 }}>
        <span className="small muted">Organize o que você estuda em tópicos e materiais. Um tópico pode ir pro quadro e ganhar dia e hora.</span>
        <div className="row" style={{ gap: 6 }}>
          {trails.some((t) => t.archived) && <button className="chip sm" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'ver ativas' : 'arquivadas'}</button>}
          <button className="btn sm" onClick={() => void add()}><Icon name="plus" cell={1.5} />nova trilha</button>
        </div>
      </div>
      {!visible.length && (
        <div className="empty col" style={{ alignItems: 'center', gap: 8 }}>
          <span className="pixel">{showArchived ? 'nenhuma trilha arquivada' : 'nenhuma trilha ainda'}</span>
          {!showArchived && <span className="small muted">ex.: "Spring Boot", "Estruturas de dados", "Inglês: listening"</span>}
        </div>
      )}
      <div className="course-grid">
        {visible.map((t) => {
          const c = courses.find((x) => x.id === t.course)
          const p = trailProgress(t, items)
          const left = t.deadline ? Math.ceil((new Date(`${t.deadline}T23:59`).getTime() - Date.now()) / 86_400_000) : null
          return (
            <button key={t.id} className="card course-card trail-card" style={{ '--cc': c?.color ?? 'var(--border)' } as React.CSSProperties} onClick={() => setOpen(t.id)}>
              <span className="row between" style={{ gap: 8, width: '100%' }}>
                <span className="pixel truncate" style={{ fontSize: 15 }}>{t.name}</span>
                {c && <span className="small" style={{ color: c.color }}>{c.name}</span>}
              </span>
              {t.goal && <span className="small muted trail-goal">{t.goal}</span>}
              <div className="col" style={{ gap: 3, width: '100%' }}>
                <div className="cc-bar"><span style={{ width: `${p.pct}%` }} /></div>
                <span className="small muted">{p.total ? `${p.done} de ${p.total} tópicos · ${p.pct}%` : 'sem tópicos ainda'}</span>
              </div>
              <span className="small" style={{ textAlign: 'left' }}>{p.next ? <>próximo: <b>{p.next.title}</b></> : p.total ? <span className="green">trilha concluída ✦</span> : <span className="muted">adicione tópicos</span>}</span>
              <span className="row small muted" style={{ gap: 10, marginTop: 'auto' }}>
                <span><Icon name="link" cell={1.25} /> {t.materials.length} material(is)</span>
                {left !== null && <span className={left < 0 ? 'late' : left <= 7 ? 'warn' : ''}>{left < 0 ? 'passou da data' : left === 0 ? 'meta: hoje' : `meta em ${left}d`}</span>}
              </span>
            </button>
          )
        })}
      </div>
      {current && <TrailEditor key={current.id} trail={current} courses={courses} onClose={() => setOpen(null)} />}
    </>
  )
}

// ------------------------------------------------------------------ editor
function TrailEditor({ trail, courses, onClose: closed }: { trail: Trail; courses: Course[]; onClose: () => void }) {
  const { settings, saveSettings, items, createItem, select, now } = useApp()
  const [t, setT] = useState<Trail>(trail)
  const [closing, close] = useAnimatedClose(closed)
  const [newTopic, setNewTopic] = useState('')
  const [mUrl, setMUrl] = useState('')
  const [mTitle, setMTitle] = useState('')
  const first = useRef(true)

  // salva sozinho (com uma pausinha enquanto você digita) e ao fechar
  const latest = useRef(t); latest.current = t
  const settingsRef = useRef(settings); settingsRef.current = settings
  const dirty = useRef(false), gone = useRef(false)
  const flush = () => {
    if (!dirty.current || gone.current) return
    dirty.current = false
    const cur = latest.current, list = settingsRef.current.trails ?? []
    void saveSettings({ trails: list.some((x) => x.id === cur.id) ? list.map((x) => (x.id === cur.id ? cur : x)) : [...list, cur] })
  }
  useEffect(() => {
    if (first.current) { first.current = false; return }
    dirty.current = true
    const id = setTimeout(flush, 500)
    return () => clearTimeout(id)
  }, [t]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<Trail>) => setT((cur) => ({ ...cur, ...p }))
  const setTopic = (id: string, p: Partial<Topic>) => setT((cur) => ({ ...cur, topics: cur.topics.map((x) => (x.id === id ? { ...x, ...p } : x)) }))
  const move = (k: number, d: -1 | 1) => setT((cur) => {
    const a = [...cur.topics]; const j = k + d
    if (j < 0 || j >= a.length) return cur
    ;[a[k], a[j]] = [a[j], a[k]]; return { ...cur, topics: a }
  })
  const addTopics = (text: string) => { const ts = topicsFromText(text); if (ts.length) setT((cur) => ({ ...cur, topics: [...cur.topics, ...ts] })); setNewTopic('') }
  const addMaterial = () => {
    const url = mUrl.trim(); if (!url) return
    const href = /^https?:\/\//.test(url) ? url : `https://${url}`
    let title = mTitle.trim()
    if (!title) { try { title = new URL(href).hostname.replace(/^www\./, '') } catch { title = url } }
    const m: Material = { id: uid(), title, url: href, kind: guessKind(href) }
    setT((cur) => ({ ...cur, materials: [...cur.materials, m] })); setMUrl(''); setMTitle('')
  }
  const toBoard = async (tp: Topic) => {
    const due = t.deadline ? new Date(`${t.deadline}T23:59`) : (() => { const d = addDays(startOfDay(now), 7); d.setHours(23, 59, 0, 0); return d })()
    const it = await createItem({ title: `${t.name}: ${tp.title}`, type: 'atividade', due_at: due.toISOString(), duration_min: tp.minutes ?? 60, priority: 2, course: t.course, notes: `Trilha "${t.name}"` })
    if (it) setTopic(tp.id, { itemId: it.id })
  }
  const remove = async () => {
    if (!confirm(`Apagar a trilha "${t.name}"? Os flicks que foram pro quadro continuam.`)) return
    gone.current = true
    await saveSettings({ trails: (settings.trails ?? []).filter((x) => x.id !== t.id) }); closed()
  }
  const p = trailProgress(t, items)

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal col trail-editor" onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div className="row" style={{ gap: 8 }}>
          <span className="input grow"><input className="pixel" style={{ fontSize: 17 }} value={t.name} onChange={(e) => set({ name: e.target.value })} placeholder="nome da trilha" /></span>
          <button className="icon-btn" aria-label="fechar" onClick={close}><Icon name="close" cell={1.5} /></button>
        </div>

        <div className="row wrap" style={{ gap: 6 }}>
          {courses.map((c) => (
            <button key={c.id} className={'chip sm typed' + (t.course === c.id ? ' on' : '')} style={{ '--tc': c.color } as React.CSSProperties} onClick={() => set({ course: c.id })}>
              <span className="tic"><i className="cc-dot" style={{ background: 'currentColor' }} /></span>{c.name}</button>))}
        </div>

        <div className="two-col" style={{ gap: 12 }}>
          <label className="field"><span className="label">objetivo (opcional)</span>
            <span className="input"><input value={t.goal ?? ''} onChange={(e) => set({ goal: e.target.value })} placeholder="ex.: fazer uma API REST com login" /></span></label>
          <label className="field"><span className="label">terminar até (opcional)</span>
            <span className="input"><DateInput optional value={t.deadline ?? ''} onChange={(v) => set({ deadline: v || null })} aria-label="prazo da trilha" /></span></label>
        </div>

        {/* tópicos */}
        <div className="col" style={{ gap: 6 }}>
          <div className="row between"><span className="label">{`tópicos · ${p.done}/${p.total}`}</span>{p.total > 0 && <span className="small muted">{p.pct}%</span>}</div>
          {p.total > 0 && <div className="cc-bar" style={{ '--cc': courses.find((c) => c.id === t.course)?.color } as React.CSSProperties}><span style={{ width: `${p.pct}%` }} /></div>}
          {t.topics.map((tp, k) => {
            const it = topicItem(tp, items)
            const done = topicDone(tp, items)
            const st = it ? stageOf(it, settings.inProgress) : null
            return (
              <div key={tp.id} className={'topic-row' + (done ? ' done' : '')}>
                <button className={'check' + (done ? ' on' : '')} aria-label="concluído" onClick={() => setTopic(tp.id, { done: !tp.done })} disabled={!!it && it.status === 'feito'}>{done && <Icon name="check" cell={1.5} />}</button>
                <input className="topic-title" value={tp.title} onChange={(e) => setTopic(tp.id, { title: e.target.value })} />
                {it ? (
                  <button className={'chip sm ' + (st === 'entregue' ? 'ok' : st === 'fazendo' ? 'soft-primary' : 'soft')} onClick={() => { close(); select(it.id) }} title="abrir o flick">
                    {st === 'entregue' ? 'feito' : st === 'fazendo' && it.planned_at ? `${dayLabel(new Date(it.planned_at), now)} ${fmtTime(new Date(it.planned_at))}` : 'no quadro'}</button>
                ) : !done && (
                  <button className="chip sm" onClick={() => void toBoard(tp)} title="vira um flick no quadro (a fazer), aí você marca dia e hora">pro quadro</button>
                )}
                <span className="topic-tools">
                  <button className="icon-btn sm" aria-label="subir" onClick={() => move(k, -1)} disabled={k === 0}><Icon name="chevLeft" cell={1.25} /></button>
                  <button className="icon-btn sm" aria-label="descer" onClick={() => move(k, 1)} disabled={k === t.topics.length - 1}><Icon name="chevRight" cell={1.25} /></button>
                  <button className="icon-btn sm" aria-label="remover tópico" onClick={() => setT((cur) => ({ ...cur, topics: cur.topics.filter((x) => x.id !== tp.id) }))}><Icon name="trash" cell={1.25} /></button>
                </span>
              </div>
            )
          })}
          <span className="input"><Icon name="plus" />
            <input value={newTopic} placeholder="novo tópico (Enter). Dá para colar uma lista inteira" onChange={(e) => setNewTopic(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTopics(newTopic) } }}
              onPaste={(e) => { const txt = e.clipboardData.getData('text'); if (txt.includes('\n')) { e.preventDefault(); addTopics(txt) } }} /></span>
        </div>

        {/* materiais */}
        <div className="col" style={{ gap: 6 }}>
          <span className="label">materiais</span>
          {t.materials.map((m) => (
            <div key={m.id} className="material-row">
              <span className="chip sm soft">{MATERIAL_LABEL[m.kind]}</span>
              <a href={m.url} target="_blank" rel="noreferrer" className="truncate">{m.title} ↗</a>
              <button className="icon-btn sm" aria-label="remover material" onClick={() => setT((cur) => ({ ...cur, materials: cur.materials.filter((x) => x.id !== m.id) }))}><Icon name="trash" cell={1.25} /></button>
            </div>
          ))}
          <div className="row" style={{ gap: 6 }}>
            <span className="input grow"><Icon name="link" /><input value={mUrl} onChange={(e) => setMUrl(e.target.value)} placeholder="link (vídeo, curso, documentação...)" onKeyDown={(e) => e.key === 'Enter' && addMaterial()} /></span>
            <span className="input grow"><input value={mTitle} onChange={(e) => setMTitle(e.target.value)} placeholder="nome (opcional)" onKeyDown={(e) => e.key === 'Enter' && addMaterial()} /></span>
            <button className="btn ghost sm" onClick={addMaterial} disabled={!mUrl.trim()}>adicionar</button>
          </div>
        </div>

        <div className="row between" style={{ marginTop: 4 }}>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn ghost sm" onClick={() => set({ archived: !t.archived })}>{t.archived ? 'desarquivar' : 'arquivar'}</button>
            <button className="btn ghost sm" style={{ color: 'var(--late)' }} onClick={() => void remove()}><Icon name="trash" cell={1.25} />apagar</button>
          </div>
          <span className="small muted">salva sozinho ✓</span>
        </div>
      </div>
    </div>
  )
}
