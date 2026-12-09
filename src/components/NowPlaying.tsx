import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './PixelIcon'
import { isTauri } from '../lib/platform'
import { useApp } from '../lib/AppContext'
import { accessToken, control, currentTrack, SpotifyAuthError, type Track } from '../lib/spotify'

type Action = 'prev' | 'toggle' | 'next'

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

/**
 * Música tocando no Spotify, com voltar / pausar / pular. Só aparece quando tem algo tocando.
 * - PC (app do Windows): controle de mídia do Windows, sem conta nem configuração.
 * - celular / navegador: Web API do Spotify (conectar em ajustes → conexões; precisa de Premium).
 */
export function NowPlaying({ compact }: { compact?: boolean }) {
  const { settings, saveSettings } = useApp()
  const cfg = settings.spotify
  const web = !isTauri && !!cfg
  const [now, setNow] = useState<Track | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const cfgRef = useRef(cfg); cfgRef.current = cfg

  const token = useCallback(() => accessToken(cfgRef.current!, (refresh) => void saveSettings({ spotify: { ...cfgRef.current!, refresh } })), [saveSettings])

  const refresh = useCallback(async () => {
    try {
      if (isTauri) setNow(await call<Track | null>('media_now'))
      else if (cfgRef.current) setNow(await currentTrack(await token()))
    } catch (e) {
      if (e instanceof SpotifyAuthError) { /* tenta de novo no próximo ciclo com token novo */ }
      setNow(null)
    }
  }, [token])

  useEffect(() => {
    if (!isTauri && !web) return
    void refresh()
    const tick = () => { if (document.visibilityState === 'visible') void refresh() }
    const id = window.setInterval(tick, isTauri ? 2000 : 5000) // a Web API tem limite: 5s no celular
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [web, refresh])

  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3500); return () => clearTimeout(t) }, [msg])

  if ((!isTauri && !web) || !now) return null
  const act = async (action: Action) => {
    setBusy(true)
    const wasPlaying = now.playing
    if (action === 'toggle') setNow({ ...now, playing: !now.playing })
    try {
      if (isTauri) await call('media_control', { action })
      else await control(await token(), action, wasPlaying)
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); if (action === 'toggle') setNow({ ...now, playing: wasPlaying }) }
    setTimeout(() => { void refresh(); setBusy(false) }, isTauri ? 350 : 700)
  }

  return (
    <div className={'card now-playing' + (compact ? ' compact' : '')} title={`${now.title} · ${now.artist}${now.album ? ' · ' + now.album : ''}`}>
      {now.cover ? <img src={now.cover} alt="" className="np-cover" /> : <span className="np-cover np-empty"><Icon name="note2" /></span>}
      <div className="np-body">
        <span className="np-title truncate">{now.title}</span>
        <span className="np-artist truncate">{msg ?? now.artist}</span>
        <div className="np-ctrl">
          <button className="icon-btn sm" aria-label="música anterior" disabled={busy} onClick={() => act('prev')}><Icon name="prev" cell={1.5} /></button>
          <button className="icon-btn sm np-play" aria-label={now.playing ? 'pausar' : 'tocar'} disabled={busy} onClick={() => act('toggle')}><Icon name={now.playing ? 'pause' : 'play'} cell={1.5} /></button>
          <button className="icon-btn sm" aria-label="próxima música" disabled={busy} onClick={() => act('next')}><Icon name="next" cell={1.5} /></button>
          {now.playing && <span className="np-eq" aria-hidden><i /><i /><i /></span>}
        </div>
      </div>
    </div>
  )
}
