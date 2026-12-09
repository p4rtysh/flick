import { useEffect, useState } from 'react'
import { Icon } from '../components/PixelIcon'
import { ListCard, ListRow, Toggle, useIsDesktop } from '../components/ui'
import { playClick, playSound } from '../lib/sounds'
import { Accounts } from './Accounts'
import { useApp } from '../lib/AppContext'
import { leadLabel } from '../lib/logic'
import { canPromptInstall, deviceOS, ensureNotifyPermission, isStandalone, isTauri, notify, onInstallChange, promptInstall, setAutostart } from '../lib/platform'
import { TYPE_ICON, TYPE_LABEL, type ItemType, type ThemeName } from '../lib/types'
import { TimeInput } from '../components/TimeInput'
import { checkForUpdate, installUpdate, useUpdater } from '../lib/updater'

const THEMES: Record<ThemeName, [string, string, string, string, string]> = {
  claro: ['#ffe6ef', '#ffffff', '#e8508a', '#3e9e4c', '#f0b8cc'],
  escuro: ['#1a1220', '#2a1d33', '#ff7aae', '#6bd17a', '#453052'],
  laranja: ['#fff1e2', '#ffffff', '#f2771f', '#3e9e4c', '#f2c9a0'],
}
const LEAD_OPTIONS = [0, 60, 180, 1440, 2880, 7 * 1440]

export function SettingsPage() {
  const { settings: s, saveSettings, store, onSignOut, setView } = useApp()
  const desk = useIsDesktop()
  const [openLead, setOpenLead] = useState<ItemType | null>(null)
  const [perm, setPerm] = useState<string>(() => isTauri ? 'granted' : ('Notification' in window ? Notification.permission : 'indisponivel'))
  const askPerm = async () => {
    const ok = await ensureNotifyPermission()
    setPerm('Notification' in window ? Notification.permission : 'indisponivel')
    if (ok) { if (!s.desktopNotify) void saveSettings({ desktopNotify: true }); void notify('Teste do Flick', 'As notificações estão funcionando ✿') }
  }

  const theme = (
    <div className="col" style={{ gap: 10 }}>
      <span className="label">seu nome</span>
      <span className="input"><input defaultValue={s.displayName ?? ''} placeholder="como o Flick te chama no início" maxLength={30}
        onBlur={(e) => { const v = e.target.value.trim(); if (v !== (s.displayName ?? '')) void saveSettings({ displayName: v || undefined }) }} /></span>
      <span className="label">tema</span>
      <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
        {(Object.keys(THEMES) as ThemeName[]).map((t) => {
          const [bg, sf, pr, gr, bd] = THEMES[t]; const on = s.theme === t
          return (
            <button key={t} className={'card grow col' + (on ? ' selected' : ' flat')} style={{ padding: 8, gap: 8, alignItems: 'center' }} onClick={() => saveSettings({ theme: t })}>
              <span style={{ width: '100%', height: desk ? 74 : 54, background: bg, border: `2px solid ${bd}`, borderRadius: 3, position: 'relative', display: 'block' }}>
                <i style={{ position: 'absolute', left: 8, top: 8, width: '60%', height: 12, background: sf, border: `1px solid ${bd}` }} />
                <i style={{ position: 'absolute', left: 8, top: 26, width: '40%', height: 12, background: sf, border: `1px solid ${bd}` }} />
                <i style={{ position: 'absolute', right: 8, bottom: 8, width: 14, height: 14, background: pr }} />
                <i style={{ position: 'absolute', right: 28, bottom: 10, width: 8, height: 8, background: gr }} />
              </span>
              <span className="row pixel" style={{ gap: 4, fontSize: 13, color: on ? 'var(--primary)' : 'var(--text)' }}>{on && <Icon name="check" cell={1.5} />}{t}</span>
            </button>
          )
        })}
      </div>
    </div>
  )

  const accounts = (
    <div className="col" style={{ gap: 10 }}>
      <Accounts />
      {onSignOut && <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={onSignOut}>{store.kind === 'supabase' ? 'sair da conta do Flick' : 'entrar com uma conta (sincronizar com o celular)'}</button>}
    </div>
  )

  const notifications = (
    <div className="col" style={{ gap: 10 }}>
      <span className="label">notificações</span>
      {perm !== 'granted' && (
        <div className="card col" style={{ gap: 8, borderColor: 'var(--primary)' }}>
          {perm === 'indisponivel' && <span className="small">Este navegador não deixa o Flick mandar avisos. {deviceOS === 'ios' ? <>No iPhone: abra o Flick <b>pelo ícone da tela de início</b> (não pelo Safari), com iOS 16.4 ou mais novo.</> : deviceOS === 'android' ? <>No Android: abra o Flick pelo <b>Chrome</b> ou pelo ícone da tela de início.</> : <>Tente outro navegador (Chrome, Edge ou Firefox).</>}</span>}
          {perm === 'default' && <><span className="small">O Flick ainda não tem permissão para mandar avisos aqui. Toque no botão e escolha <b>Permitir</b>.</span>
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={askPerm}><Icon name="bell" cell={1.5} />permitir avisos</button></>}
          {perm === 'denied' && <span className="small">Os avisos foram bloqueados. {deviceOS === 'ios' ? <>No iPhone: <b>Ajustes → Notificações → Flick</b> → Permitir Notificações.</> : deviceOS === 'android' ? <>No Android: <b>Configurações → Apps → Flick → Notificações</b> → permitir (ou toque no cadeado ao lado do endereço, no Chrome).</> : <>Clique no cadeado ao lado do endereço e permita as notificações.</>}</span>}
        </div>
      )}
      <ListCard>
        <ListRow icon="bell" label="Avisos" sub={isTauri ? 'notificações do Windows' : 'notificações do navegador'}
          right={<Toggle on={s.desktopNotify} label="avisos" onChange={async (on) => { if (on && !(await ensureNotifyPermission())) return; void saveSettings({ desktopNotify: on }) }} />} />
        <ListRow icon="music" label="Sons fofinhos" sub={s.sounds !== false ? 'concluir flick e fim do pomodoro' : 'desligados'}
          right={<div className="row"><button className="btn sm ghost" data-no-click onClick={() => playSound('feito', true)} title="ouvir o som de concluir">ouvir</button>
            <Toggle on={s.sounds !== false} label="sons fofinhos" onChange={(on) => { void saveSettings({ sounds: on }); if (on) playSound('feito', true) }} /></div>} />
        <ListRow icon="pointer" label="Som de clique" sub={s.clickSound !== false ? 'baixinho, em qualquer botão' : 'desligado'}
          right={<Toggle on={s.clickSound !== false} label="som de clique" onChange={(on) => { void saveSettings({ clickSound: on }); if (on) playClick(true) }} />} />
        <ListRow icon="clock" label="Resumo diário" sub={s.dailySummary.on ? `todo dia às ${s.dailySummary.time.replace(':', 'h')}` : 'desligado'}
          right={<div className="row"><TimeInput value={s.dailySummary.time} onChange={(v) => saveSettings({ dailySummary: { ...s.dailySummary, time: v } })} className="num" style={{ border: 0, background: 'transparent', color: 'var(--muted)', width: 96 }} />
            <Toggle on={s.dailySummary.on} label="resumo diário" onChange={(on) => saveSettings({ dailySummary: { ...s.dailySummary, on } })} /></div>} />
        <ListRow icon="moon" label="Horário de silêncio" sub={`das ${s.quiet.from.replace(':', 'h')} às ${s.quiet.to.replace(':', 'h')}`}
          right={<Toggle on={s.quiet.on} label="horário de silêncio" onChange={(on) => saveSettings({ quiet: { ...s.quiet, on } })} />} />
        <ListRow icon="hourglass" label="Semana pesada" sub={`avisar acima de ${s.heavyWeekHours}h`}
          right={<span className="input" style={{ minHeight: 32, width: 84, padding: '0 8px' }}><input type="number" min={1} value={s.heavyWeekHours} onChange={(e) => saveSettings({ heavyWeekHours: Math.max(1, Number(e.target.value) || 1) })} /><span className="small">h</span></span>} />
      </ListCard>
      <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={askPerm}><Icon name="bell" cell={1.5} />testar notificação</button>
    </div>
  )

  const leads = (
    <div className="col" style={{ gap: 10 }}>
      <span className="label">antecedência dos avisos</span>
      <ListCard>
        {(Object.keys(TYPE_LABEL) as ItemType[]).map((t) => {
          const cur = [...(s.leadTimes[t] ?? [])].sort((a, b) => b - a)
          return (
            <div key={t} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <button className="row" style={{ background: 'none', border: 0, padding: 0, gap: 12, textAlign: 'left' }} onClick={() => setOpenLead(openLead === t ? null : t)}>
                <span className="icon-box sm"><Icon name={TYPE_ICON[t]} cell={1.5} /></span>
                <span className="grow" style={{ fontWeight: 500, textTransform: 'capitalize' }}>{TYPE_LABEL[t]}</span>
                <span className="muted num" style={{ fontWeight: 500 }}>{cur.length ? cur.map(leadLabel).join(' · ') : 'sem aviso'}</span>
                <span className="muted"><Icon name={openLead === t ? 'chevDown' : 'chevRight'} cell={1.5} /></span>
              </button>
              {openLead === t && (
                <div className="row wrap" style={{ paddingTop: 10 }}>
                  {LEAD_OPTIONS.map((m) => {
                    const on = cur.includes(m)
                    return <button key={m} className={'chip sm' + (on ? ' on' : '')} onClick={() => saveSettings({ leadTimes: { ...s.leadTimes, [t]: on ? cur.filter((x) => x !== m) : [...cur, m] } })}>
                      <span className={m ? 'num' : ''}>{leadLabel(m)}{m ? ' antes' : ''}</span></button>
                  })}
                </div>
              )}
            </div>
          )
        })}
      </ListCard>
    </div>
  )

  const app = (
    <div className="col" style={{ gap: 10 }}>
      <span className="label">aplicativo</span>
      <ListCard>
        {isTauri && <ListRow icon="monitor" label="Iniciar com o Windows" sub="abre minimizado na bandeja"
          right={<Toggle on={s.autostart} label="iniciar com o Windows" onChange={async (on) => { await setAutostart(on); void saveSettings({ autostart: on }) }} />} />}
        {!isTauri && !isStandalone && <InstallRow />}
        {!isTauri && isStandalone && <ListRow icon="check" label="Flick instalado" sub="aberto pelo ícone da tela de início" />}
        {isTauri && <VersionRow />}
      </ListCard>
    </div>
  )

  return desk ? (
    <div className="desk-scroll">
      <h1 className="page-title">AJUSTES</h1>
      <div className="two-col">
        <div className="col" style={{ gap: 20 }}>{theme}{accounts}{app}</div>
        <div className="col" style={{ gap: 20 }}>{notifications}{leads}</div>
      </div>
    </div>
  ) : (
    <div className="page" style={{ gap: 20 }}><h1 className="page-title">AJUSTES</h1>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn ghost sm grow" onClick={() => setView('justificativas')}><Icon name="note" cell={1.5} />justificativas</button>
        <button className="btn ghost sm grow" onClick={() => setView('regras')}><Icon name="mail" cell={1.5} />regras do Gmail</button>
      </div>
      {theme}{accounts}{notifications}{leads}{app}</div>
  )
}

function VersionRow() {
  const u = useUpdater()
  const when = u.lastCheck ? new Date(u.lastCheck).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null
  const sub = u.installing ? `baixando a versão nova${u.pct != null ? ` (${u.pct}%)` : ''}...`
    : u.checking ? 'procurando versão nova...'
    : u.error ? `erro ao procurar: ${u.error}`
    : u.available ? `v${u.available.version} disponível`
    : when ? `você está na mais nova · conferido às ${when}` : 'ainda não conferido'
  return (
    <ListRow icon="star" label={`Versão do Flick${u.current ? ` · v${u.current}` : ''}`} sub={sub}
      right={u.available
        ? <button className="btn sm" disabled={u.installing} onClick={() => void installUpdate()}>atualizar</button>
        : <button className="btn ghost sm" disabled={u.checking || u.installing} onClick={() => void checkForUpdate()}>procurar agora</button>} />
  )
}

/** Instalar o PWA: Android/Chrome tem o botão do sistema; no iPhone é pelo Safari (Compartilhar → Adicionar à Tela de Início). */
function InstallRow() {
  const [, bump] = useState(0)
  useEffect(() => onInstallChange(() => bump((n) => n + 1)), [])
  const sub = canPromptInstall() ? 'vira um ícone na tela de início, como um app'
    : deviceOS === 'ios' ? 'no Safari: Compartilhar → Adicionar à Tela de Início'
    : deviceOS === 'android' ? 'no Chrome: menu ⋮ → Instalar app (ou Adicionar à tela inicial)'
    : 'no navegador: ícone de instalar na barra de endereço'
  return <ListRow icon="plus" label="Instalar o Flick" sub={sub}
    right={canPromptInstall() ? <button className="btn sm" onClick={() => void promptInstall()}>instalar</button> : undefined} />
}
