import { useEffect } from 'react'
import { useApp } from '../lib/AppContext'
import { installUpdate, startUpdater, useUpdater } from '../lib/updater'

/** Liga o atualizador (uma vez, no app do PC). */
export function UpdateEngine() {
  const { showNotice } = useApp()
  useEffect(() => startUpdater(showNotice), [showNotice])
  return null
}

/** Aviso discreto no canto da barra de título quando tem versão nova. */
export function UpdatePill() {
  const u = useUpdater()
  if (u.installing) return <span className="upd-pill busy">atualizando{u.pct != null ? ` ${u.pct}%` : '...'}</span>
  if (!u.available) return null
  return (
    <button className="upd-pill" onClick={() => void installUpdate()} title={`v${u.available.version}: clique para atualizar (o Flick fecha e abre de novo)`}>
      ✦ nova atualização disponível! ✦
    </button>
  )
}
