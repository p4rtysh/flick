import { useMemo, useState } from 'react'
import { DateInput } from '../components/DateInput'
import { Icon } from '../components/PixelIcon'
import { useAnimatedClose, useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { courseOf, coursesOf } from '../lib/courses'
import { expand, inferRepeat, newRepId, occurrences, repExternalId, repId, REPEAT_LABEL, type RepeatFreq } from '../lib/repeat'
import { diffForSeries, seriesOf, type SeriesScope } from '../lib/series'
import { addDays, dayLabel, durLabel, fmtTime, startBy, toLocalInput, toLocalTime } from '../lib/logic'
import { DUE_LABEL, TYPE_ICON, TYPE_LABEL, autoType, type NewItem, type Item, type ItemType, type Priority } from '../lib/types'
import { TimeInput } from '../components/TimeInput'

const DURS = [30, 60, 120, 180]
/** tipos com horário de início e fim (de / até); os outros têm entrega + quanto tempo vai levar */
const TIMED: ItemType[] = ['prova', 'evento', 'entrevista', 'aula', 'outro']
const WD1 = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const WD_NAME = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const minsOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
/** "1:30", "01:30", "130", "2" (horas) → minutos */
function parseHHMM(s: string): number | null {
  const t = s.trim()
  let m = t.match(/^(\d{1,2}):(\d{1,2})$/)
  if (m) { const v = Number(m[1]) * 60 + Number(m[2]); return Number(m[2]) < 60 && v > 0 ? v : null }
  m = t.match(/^(\d{1,2})(\d{2})$/)
  if (m) { const v = Number(m[1]) * 60 + Number(m[2]); return Number(m[2]) < 60 && v > 0 ? v : null }
  m = t.match(/^(\d{1,2})$/)
  return m && Number(m[1]) > 0 ? Number(m[1]) * 60 : null
}

export function ItemForm() {
  const { form, openForm, create, createMany, removeMany, update, editSeries, items, now, settings } = useApp()
  const desk = useIsDesktop()
  const editing: Item | null = form?.mode === 'edit' ? form.item : null
  const initDue = editing ? new Date(editing.due_at) : (() => { const d = addDays(now, 1); d.setHours(23, 59, 0, 0); return d })()

  const [title, setTitle] = useState(editing?.title ?? '')
  const [type, setType] = useState<ItemType>(editing?.type ?? 'atividade')
  const [date, setDate] = useState(toLocalInput(initDue))
  const [time, setTime] = useState(toLocalTime(initDue))
  const [dur, setDur] = useState(editing?.duration_min ?? 60)
  const [customDur, setCustomDur] = useState(!DURS.includes(editing?.duration_min ?? 60))
  const [durText, setDurText] = useState(toHHMM(editing?.duration_min ?? 60))
  const timed = TIMED.includes(type)
  const bday = type === 'aniversario' // dia todo: só a data
  const initTimed = editing && TIMED.includes(editing.type)
  const [startT, setStartT] = useState(initTimed ? toLocalTime(initDue) : '19:00')
  const [endT, setEndT] = useState(initTimed ? toLocalTime(new Date(initDue.getTime() + editing!.duration_min * 60000)) : '20:00')
  const span = startT && endT ? minsOf(endT) - minsOf(startT) : 0
  const [priority, setPriority] = useState<Priority>(editing?.priority ?? 2)
  const [link, setLink] = useState(editing?.link ?? '')
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [saving, setSaving] = useState(false)
  // ao editar uma repetição criada no Flick, o formulário já mostra a regra atual
  const curRep = editing ? repId(editing.external_id) : null
  const curSeries = useMemo(() => (curRep ? items.filter((i) => repId(i.external_id) === curRep) : []), [items, curRep])
  const initRule = useMemo(() => (curSeries.length > 1 ? inferRepeat(curSeries.map((i) => new Date(i.due_at))) : null), [curSeries])
  const [freq, setFreqState] = useState<RepeatFreq>(initRule?.freq ?? 'nao')
  const [weekdays, setWeekdaysState] = useState<number[]>(initRule?.weekdays ?? [])
  const [until, setUntilState] = useState(() => initRule?.until || toLocalInput(addDays(initDue, 90)))
  const [repTouched, setRepTouched] = useState(false)
  const setFreq = (f: RepeatFreq) => { setFreqState(f); setRepTouched(true) }
  const setWeekdays = (w: number[]) => { setWeekdaysState(w); setRepTouched(true) }
  const setUntil = (u: string) => { setUntilState(u); setRepTouched(true) }
  // Agenda/Gmail/conexões já têm a repetição deles; aqui repete o que foi criado no Flick
  const canRepeat = !bday && (!editing || editing.source === 'manual')
  // curso: null = automático (pelas palavras), '' = nenhum, id = escolhido
  const [courseSel, setCourseSel] = useState<string | null>(editing?.course ?? null)
  const courses = coursesOf(settings)
  const autoCourse = courseOf({ ...(editing ?? {}), title, subtitle: editing?.subtitle ?? null, source: editing?.source ?? 'manual', course: null } as Item, courses)
  const [ask, setAsk] = useState<null | { change: Partial<Item>; count: number; future: number }>(null)

  const due = useMemo(() => new Date(`${date}T${bday ? '00:00' : (timed ? startT : time) || '23:59'}`), [date, time, startT, timed, bday])
  const minutes = bday ? 1440 : timed ? span : dur
  const sb = useMemo(() => startBy({ due_at: due.toISOString(), duration_min: dur } as Item), [due, dur])
  const valid = title.trim() && !Number.isNaN(due.getTime()) && minutes > 0
  const [closing, closeAnimated] = useAnimatedClose(() => openForm(null))
  const close = desk ? closeAnimated : () => openForm(null)

  const repeating = canRepeat && freq !== 'nao'
  const wdays = weekdays.length ? weekdays : [due.getDay()]
  const count = useMemo(() => (repeating && !Number.isNaN(due.getTime()) ? occurrences(due, { freq, weekdays: wdays, until }).length : 1), [repeating, due, freq, wdays, until])

  async function save() {
    if (!valid) return
    setSaving(true)
    const data: NewItem & Partial<Item> = { title: title.trim(), type: autoType(title, type), due_at: due.toISOString(), duration_min: minutes, priority, link: link.trim() || null, notes: notes.trim() || null }
    // só manda o curso quando foi escolhido/mudado (assim funciona mesmo antes da migração 006)
    if (editing ? (courseSel ?? null) !== (editing.course ?? null) : courseSel !== null) data.course = courseSel
    if (editing && repTouched && canRepeat) {
      // mudou a repetição: refaz daqui para frente (as anteriores ficam como estão)
      const id = curRep ?? newRepId()
      const later = curSeries.filter((i) => i.id !== editing.id && new Date(i.due_at) >= new Date(editing.due_at))
      if (later.length) await removeMany(later.map((i) => i.id))
      await update(editing.id, { ...data, external_id: freq === 'nao' && !curRep ? editing.external_id : repExternalId(id, due), needs_confirmation: false })
      if (freq !== 'nao') {
        const rest = expand(data, due, { freq, weekdays: wdays, until }, id).filter((x) => new Date(x.due_at).getTime() !== due.getTime())
        if (rest.length) await createMany(rest)
      }
      setSaving(false); close(); return
    }
    if (editing) {
      const patch = diffForSeries(editing, data)
      const changed = Object.keys(patch).length > 0
      const series = seriesOf(items, editing)
      if (changed && series.length > 1) {
        const future = series.filter((i) => new Date(i.due_at) >= new Date(editing.due_at)).length
        setAsk({ change: data, count: series.length, future }); setSaving(false); return
      }
      if (changed && editing.source === 'gcal') await editSeries(editing, data, 'este') // a Agenda não desfaz
      else await update(editing.id, { ...data, needs_confirmation: false })
    } else if (repeating) await createMany(expand(data, due, { freq, weekdays: wdays, until }))
    else await create(data)
    setSaving(false); close()
  }

  async function applyScope(scope: SeriesScope) {
    if (!editing || !ask) return
    setSaving(true)
    await editSeries(editing, ask.change, scope)
    setSaving(false); setAsk(null); close()
  }

  const askBox = ask && (
    <div className="modal-back" style={{ zIndex: 60 }} onMouseDown={(e) => e.target === e.currentTarget && setAsk(null)}>
      <div className="card modal col" style={{ maxWidth: 420, gap: 12 }}>
        <span className="pixel" style={{ fontSize: 16 }}>ISSO SE REPETE</span>
        <span style={{ fontSize: 14 }}>"{editing?.title}" aparece <b className="num">{ask.count}</b> vezes. Onde aplicar as alterações?</span>
        <button className="btn" disabled={saving} onClick={() => applyScope('todos')}>aplicar alterações para todos <span className="num" style={{ opacity: .8 }}>({ask.count})</span></button>
        <button className="btn ghost" disabled={saving} onClick={() => applyScope('futuros')}>aplicar alterações de agora em diante <span className="num" style={{ opacity: .8 }}>({ask.future})</span></button>
        <button className="btn ghost" disabled={saving} onClick={() => applyScope('este')}>só neste</button>
        <span className="muted small">As próximas repetições que vierem da Agenda já chegam com essas alterações. A data só muda neste.</span>
      </div>
    </div>
  )

  const L = ({ children }: { children: string }) => <span className="label">{children}</span>
  const fields = (
    <>
      <label className="field"><L>{bday ? 'de quem é o aniversário?' : 'o que precisa ser feito?'}</L>
        <span className="input"><input autoFocus value={title} onChange={(e) => { setTitle(e.target.value); setType((t) => autoType(e.target.value, t)) }} placeholder={bday ? 'ex.: Aniversário da Ana' : 'ex.: Trabalho de Java'} /></span></label>

      <div className="field"><L>tipo</L>
        <div className="row wrap">{(Object.keys(TYPE_LABEL) as ItemType[]).map((t) => (
          <button key={t} className={'chip typed' + (type === t ? ' on' : '')} onClick={() => setType(t)}
            style={{ '--tc': `var(--t-${t})`, '--tc-on': `var(--t-${t}-on, #fff)` } as React.CSSProperties}>
            <span className="tic"><Icon name={TYPE_ICON[t]} /></span>{TYPE_LABEL[t]}</button>))}</div></div>

      {!bday && (
        <div className="field"><L>curso</L>
          <div className="row wrap">
            <button className={'chip sm' + (courseSel === null ? ' on' : '')} onClick={() => setCourseSel(null)} title="pelas palavras do título">automático{autoCourse ? ` · ${autoCourse.name}` : ''}</button>
            {courses.map((c) => (
              <button key={c.id} className={'chip sm typed' + (courseSel === c.id ? ' on' : '')} style={{ '--tc': c.color } as React.CSSProperties} onClick={() => setCourseSel(c.id)}>
                <span className="tic"><i className="cc-dot" style={{ background: 'currentColor' }} /></span>{c.name}</button>))}
            <button className={'chip sm' + (courseSel === '' ? ' on' : '')} onClick={() => setCourseSel('')}>nenhum</button>
          </div></div>
      )}

      <div className={desk ? 'two-col' : 'col'} style={{ gap: desk ? 16 : 16 }}>
        <div className="field"><L>{DUE_LABEL[type]}</L>
          <div className="row">
            <span className="input grow"><DateInput value={date} onChange={setDate} /></span>
            {!timed && !bday && <span className="input" style={{ width: 130 }}><Icon name="clock" /><TimeInput value={time} onChange={setTime} /></span>}
          </div></div>
        {bday ? (
          <div className="field"><L>quando</L><span className="muted" style={{ fontSize: 13, paddingTop: 8 }}>o dia todo · todo ano o Flick cria o próximo sozinho 🎂</span></div>
        ) : timed ? (
          <div className="field"><L>{'horário' + (span > 0 ? ` · ${durLabel(span)}` : '')}</L>
            <div className="row time-range">
              <span className="lbl">de</span>
              <span className="input grow"><Icon name="clock" /><TimeInput aria-label="início" value={startT} onChange={setStartT} /></span>
              <span className="lbl">até</span>
              <span className={'input grow' + (span > 0 ? '' : ' invalid')} title={span > 0 ? '' : 'o término precisa ser depois do início'}><Icon name="clock" /><TimeInput aria-label="término" value={endT} onChange={setEndT} /></span>
            </div></div>
        ) : (
        <div className="field"><L>quanto tempo vai levar?</L>
          <div className="row wrap">
            {DURS.map((d) => <button key={d} className={'chip' + (!customDur && dur === d ? ' on' : '')} onClick={() => { setCustomDur(false); setDur(d) }}><span className="num">{durLabel(d)}</span></button>)}
            {customDur
              ? <span className={'input' + (parseHHMM(durText) ? '' : ' invalid')} style={{ minHeight: 36, width: 120 }} title="horas:minutos, ex.: 01:30">
                  <input className="num" inputMode="numeric" autoFocus placeholder="HH:MM" maxLength={5} value={durText}
                    onChange={(e) => { const v = e.target.value.replace(/[^\d:]/g, ''); setDurText(v); const m = parseHHMM(v); if (m) setDur(m) }}
                    onBlur={() => { const m = parseHHMM(durText); if (m) setDurText(toHHMM(m)) }} /><span className="small">h:min</span></span>
              : <button className="chip" onClick={() => { setDurText(toHHMM(dur)); setCustomDur(true) }}>outro</button>}
          </div></div>
        )}
      </div>

      {!timed && !bday && valid && (
        <div className="notice" style={{ alignItems: 'center' }}>
          <span className="warn" style={{ display: 'flex' }}><Icon name="hourglass" cell={1.5} /></span>
          <span className="pixel warn" style={{ fontSize: 12 }}>COMECE ATÉ</span>
          <span style={{ fontWeight: 500 }}>{dayLabel(sb, now)}, {fmtTime(sb)}</span>
        </div>
      )}

      {canRepeat && (
        <div className="field"><L>{'repetir' + (repeating ? ` · ${count} ${count === 1 ? 'vez' : 'vezes'}${editing ? ' a partir deste' : ''}` : '')}</L>
          <div className="row wrap">{(Object.keys(REPEAT_LABEL) as RepeatFreq[]).map((f) => (
            <button key={f} className={'chip' + (freq === f ? ' on' : '')} onClick={() => setFreq(f)}>{REPEAT_LABEL[f]}</button>))}</div>
          {freq === 'semana' && (
            <div className="row" style={{ gap: 6, marginTop: 8 }}>{WD1.map((l, d) => {
              const on = wdays.includes(d)
              return <button key={d} className={'chip wd-chip' + (on ? ' on' : '')} aria-label={WD_NAME[d]} title={WD_NAME[d]}
                onClick={() => setWeekdays(on ? wdays.filter((x) => x !== d) : [...wdays, d].sort())}>{l}</button>
            })}</div>
          )}
          {editing && curSeries.length > 1 && repTouched && <span className="muted small" style={{ marginTop: 6 }}>vale deste dia em diante: as repetições anteriores continuam como estão.</span>}
          {repeating && (
            <div className="row" style={{ gap: 8, marginTop: 8, alignItems: 'center' }}>
              <span className="lbl muted small">até</span>
              <span className="input" style={{ width: 200 }}><DateInput value={until} min={date} onChange={setUntil} aria-label="repete até" /></span>
              <span className="muted small">{freq === 'semana' ? wdays.map((d) => WD_NAME[d]).join(', ') : ''}{count >= 800 ? ' · limite de 800' : ''}</span>
            </div>
          )}
        </div>
      )}

      <div className={desk ? 'two-col' : 'col'} style={{ gap: 16 }}>
        <div className="field"><L>prioridade</L>
          <div className="row">{([1, 2, 3] as Priority[]).map((p) => (
            <button key={p} className={'chip grow' + (priority === p ? ' on' : '')} style={{ justifyContent: 'center' }} onClick={() => setPriority(p)}>
              <span style={{ color: priority === p ? undefined : ['', 'var(--late)', 'var(--warn)', 'var(--muted)'][p], display: 'flex' }}><Icon name="flag" /></span>{['', 'alta', 'média', 'baixa'][p]}</button>))}</div></div>
        <label className="field"><L>link (opcional)</L>
          <span className="input"><Icon name="link" /><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="cole o link da plataforma, Gupy..." /></span></label>
      </div>

      <label className="field"><L>anotações (opcional)</L>
        <span className="input"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="o que lembrar sobre esse prazo" /></span></label>
    </>
  )

  if (desk) return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal" onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>{editing ? 'EDITAR FLICK' : 'NOVO FLICK'}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={close}><Icon name="close" cell={1.5} /></button></div>
        {fields}
        {askBox}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={close}>cancelar</button>
          <button className="btn" disabled={!valid || saving} onClick={save}><Icon name="check" />SALVAR FLICK</button>
        </div>
      </div>
    </div>
  )
  return (
    <div className="page" style={{ paddingBottom: 110 }}>
      <div className="topbar"><button className="icon-btn" aria-label="voltar" onClick={close}><Icon name="chevLeft" /></button><h1>{editing ? 'EDITAR FLICK' : 'NOVO FLICK'}</h1></div>
      {fields}
      {askBox}
      <div className="sticky-actions"><button className="btn block" disabled={!valid || saving} onClick={save}><Icon name="check" />SALVAR FLICK</button></div>
    </div>
  )
}
