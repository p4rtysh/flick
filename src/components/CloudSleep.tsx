import { useCallback, useEffect, useState } from 'react'
import { Icon } from './PixelIcon'
import { cloudHealth, dashboardUrl, readCloudConfig, type CloudHealth } from '../lib/cloud'

const EVERY = 10 * 60_000

/** Aviso quando o Supabase da pessoa "dorme" (projeto grátis pausa depois de ~1 semana sem uso)
 *  ou não responde. Sem isso o Flick só parava de sincronizar, sem dizer por quê. */
export function CloudSleep() {
  const [health, setHealth] = useState<CloudHealth>('ok')
  const [busy, setBusy] = useState(false)
  const cfg = readCloudConfig()

  const check = useCallback(async () => {
    if (!cfg) return
    setBusy(true)
    setHealth(await cloudHealth(cfg))
    setBusy(false)
  }, [cfg?.url, cfg?.key]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void check()
    const t = setInterval(() => void check(), EVERY)
    const on = () => void check()
    window.addEventListener('online', on)
    return () => { clearInterval(t); window.removeEventListener('online', on) }
  }, [check])

  if (!cfg || health === 'ok' || health === 'offline') return null
  const paused = health === 'paused'
  return (
    <div className="card cloud-sleep col" role="alert">
      <span className="pixel" style={{ fontSize: 13, color: 'var(--primary)' }}>{paused ? 'SEU SUPABASE DORMIU 💤' : 'NÃO ACHEI SEU SUPABASE'}</span>
      <span className="small">
        {paused
          ? <>Projetos grátis do Supabase pausam depois de <b>1 semana sem uso</b>. Seus prazos estão guardados, só não sincronizam até ele acordar.</>
          : <>Há internet, mas o Supabase deste aparelho não respondeu. Se você ficou mais de 1 semana sem usar o Flick, ele pode ter pausado.</>}
      </span>
      <span className="small muted">No site, abra o seu projeto e clique em <b>"Restore project"</b>. Leva alguns minutos; depois toque em "conferir de novo".</span>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <a className="btn sm" href={dashboardUrl(cfg)} target="_blank" rel="noreferrer"><Icon name="link" cell={1.25} />abrir o Supabase</a>
        <button className="btn ghost sm" disabled={busy} onClick={() => void check()}>{busy ? 'conferindo...' : 'conferir de novo'}</button>
      </div>
    </div>
  )
}
