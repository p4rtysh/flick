import { Icon } from './components/PixelIcon'
import { Pattern } from './components/Pattern'
import { Cat } from './components/Cat'
import { SeloCard, useIsDesktop } from './components/ui'
import { NowPlaying } from './components/NowPlaying'
import { PomodoroEngine, PomodoroWidget } from './components/Pomodoro'
import { useApp, type View } from './lib/AppContext'
import { isTauri, windowAction } from './lib/platform'
import { Home } from './pages/Home'
import { Detail } from './pages/Detail'
import { ItemForm } from './pages/ItemForm'
import { Calendar } from './pages/Calendar'
import { Rules } from './pages/Rules'
import { SettingsPage } from './pages/SettingsPage'
import { Justifications } from './pages/Justifications'
import { Estudos } from './pages/Estudos'
import { Leituras } from './pages/Leituras'
import { MissedModal } from './components/MissedModal'
import { UpdateEngine, UpdatePill } from './components/UpdatePill'

const NAV: [View, Parameters<typeof Icon>[0]['name'], string][] = [
  ['inicio', 'house', 'início'], ['calendario', 'calendar', 'calendário'], ['estudos', 'cap', 'estudos'], ['leituras', 'books', 'leituras'], ['justificativas', 'note', 'justificativas'], ['regras', 'mail', 'regras'], ['ajustes', 'gear', 'ajustes'],
]

export function Shell() {
  const { view, setView, selectedId, items, form, openForm, error, notice, loading, missed, store, onSignOut } = useApp()
  const localOnly = store.kind === 'local' && !!onSignOut
  const desk = useIsDesktop()
  const page = view === 'inicio' ? <Home /> : view === 'calendario' ? <Calendar /> : view === 'estudos' ? <Estudos /> : view === 'leituras' ? <Leituras /> : view === 'justificativas' ? <Justifications /> : view === 'regras' ? <Rules /> : <SettingsPage />
  const selected = items.find((i) => i.id === selectedId)

  if (loading) return <><Pattern /><div className="login"><div className="col" style={{ alignItems: 'center', gap: 12 }}><Cat cell={3} className="cat-hop" /><span className="pixel muted">carregando...</span></div></div></>

  if (desk) return (
    <>
      <Pattern />
      {isTauri && (
        <div className="titlebar" data-tauri-drag-region>
          <span style={{ display: 'flex' }} data-tauri-drag-region><Cat variant="head" cell={0.75} /></span>
          <span className="pixel muted" style={{ fontSize: 12, fontWeight: 500, flex: 1 }} data-tauri-drag-region>Flick</span>
          <UpdatePill />
          <button className="ctrl" aria-label="minimizar" onClick={() => windowAction('minimize')}><Icon name="min" cell={1.25} /></button>
          <button className="ctrl" aria-label="maximizar" onClick={() => windowAction('maximize')}><Icon name="max" cell={1.25} /></button>
          <button className="ctrl close" aria-label="fechar para a bandeja" onClick={() => windowAction('close')}><Icon name="close" cell={1.25} /></button>
        </div>
      )}
      <div className={'desk' + (isTauri ? ' with-titlebar' : '')}>
        <nav className="sidebar">
          <div className="logo"><Cat variant="head" cell={1.25} className="cat-logo" title="gatinho do Flick" />FLICK</div>
          <button className="btn" onClick={() => openForm({ mode: 'new' })}><Icon name="plus" />novo flick</button>
          <div style={{ height: 14 }} />
          {NAV.map(([v, ic, l]) => (
            <button key={v} className={'nav' + (view === v ? ' on' : '')} onClick={() => setView(v)}><span className="ic"><Icon name={ic} /></span>{l}</button>
          ))}
          <div style={{ flex: 1 }} />
          {localOnly && (
            <div className="card col local-warn" style={{ gap: 6, padding: 12, marginBottom: 10 }}>
              <span className="pixel" style={{ fontSize: 11, color: 'var(--primary)' }}>SALVO SÓ NESTE PC</span>
              <span className="small muted">O celular não vê estes prazos. Entre na sua conta para sincronizar.</span>
              <button className="btn sm" onClick={onSignOut}>entrar na conta</button>
            </div>
          )}
          <PomodoroWidget variant="side" />
          <NowPlaying />
          <SeloCard />
        </nav>
        <main className="desk-main">
          <div key={view} className="page-anim" style={{ display: 'flex', flex: 1, minWidth: 0 }}>
            {/* o mesmo lugar na árvore com ou sem painel: assim a página não reinicia (aba, filtro, mês) ao abrir um prazo */}
            {view !== 'inicio' ? <div className={selected ? 'desk-scroll' : 'as-contents'}>{page}</div> : page}
            {view !== 'inicio' && selected && <aside key={selected.id} className="desk-panel panel-anim"><Detail item={selected} panel /></aside>}
          </div>
        </main>
      </div>
      {form && <ItemForm key={form.mode === 'edit' ? form.item.id : 'new'} />}
      {missed && <MissedModal key={missed.item.id} />}
      <PomodoroEngine />
      {isTauri && <UpdateEngine />}
      {error ? <Toast text={error} /> : notice && <Toast text={notice} ok />}
    </>
  )

  return (
    <>
      <Pattern />
      <div className="app">
        {form ? <div key="form" className="slide-in"><ItemForm key={form.mode === 'edit' ? form.item.id : 'new'} /></div> : selected ? <div key={selected.id} className="slide-in"><Detail item={selected} /></div> : (
          <>
            <div key={view} className="page-anim">{page}</div>
            {view === 'inicio' && <button className="fab" aria-label="novo prazo" onClick={() => openForm({ mode: 'new' })}><Icon name="plus" cell={2.5} /></button>}
            <nav className="bottom-nav">
              {NAV.filter(([v]) => v !== 'justificativas' && v !== 'regras').map(([v, ic, l]) => (
                <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}><Icon name={ic} cell={2.5} />{l}</button>
              ))}
            </nav>
          </>
        )}
      </div>
      {missed && <MissedModal key={missed.item.id} />}
      <PomodoroEngine />
      {!form && !selected && <PomodoroWidget variant="float" />}
      {error ? <Toast text={error} /> : notice && <Toast text={notice} ok />}
    </>
  )
}

function Toast({ text, ok }: { text: string; ok?: boolean }) {
  const c = ok ? 'var(--green)' : 'var(--late)'
  return <div key={text} className="card toast" role={ok ? 'status' : 'alert'} style={{ position: 'fixed', left: '50%', bottom: 100, transform: 'translateX(-50%)', zIndex: 60, padding: '10px 14px', borderColor: c, color: c, fontSize: 13, maxWidth: 420 }}>{text}</div>
}
