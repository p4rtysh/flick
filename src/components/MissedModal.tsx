import { useState } from 'react'
import { Icon } from './PixelIcon'
import { useAnimatedClose, useIsDesktop } from './ui'
import { useApp } from '../lib/AppContext'
import { isEventType, MISSED_REASONS, type MissedReason } from '../lib/types'

/** Janela de "não consegui fazer" / "não fui": motivo + justificativa. */
export function MissedModal() {
  const { missed, openMissed, markMissed } = useApp()
  const desk = useIsDesktop()
  const item = missed?.item
  const [reason, setReason] = useState<MissedReason | null>(item?.missed_reason ?? null)
  const [text, setText] = useState(item?.justification ?? '')
  const [saving, setSaving] = useState(false)
  const [closing, close] = useAnimatedClose(() => openMissed(null))
  if (!item) return null
  const isEvent = isEventType(item.type)
  const editing = item.status === 'perdido'

  async function save() {
    if (!reason || !item) return
    setSaving(true); await markMissed(item, reason, text); setSaving(false); close()
  }

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="card modal" style={{ width: desk ? 520 : '100%' }}>
        <div className="row between">
          <h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>{editing ? 'JUSTIFICATIVA' : isEvent ? 'NÃO FUI' : 'NÃO CONSEGUI'}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={close}><Icon name="close" cell={1.5} /></button>
        </div>
        <div className="col" style={{ gap: 2 }}>
          <span style={{ fontWeight: 600 }}>{item.title}</span>
          <span className="muted small">Tudo bem, acontece. Registrar o motivo ajuda a enxergar padrões depois. ✿</span>
        </div>
        <div className="field">
          <span className="label">o que aconteceu?</span>
          <div className="row wrap">
            {(Object.keys(MISSED_REASONS) as MissedReason[]).map((r) => (
              <button key={r} className={'chip' + (reason === r ? ' on' : '')} onClick={() => setReason(r)}>{MISSED_REASONS[r].label}</button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="label">justificativa (opcional, só você vê)</span>
          <span className="input"><textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={isEvent ? 'ex.: o horário bateu com a aula' : 'ex.: deixei para a última hora e o teste fechou antes'} style={{ minHeight: 90 }} /></span>
        </label>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={close}>cancelar</button>
          <button className="btn" disabled={!reason || saving} onClick={save}><Icon name="check" />salvar</button>
        </div>
      </div>
    </div>
  )
}
