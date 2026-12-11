import { useEffect, useState } from 'react'
import { findOtherVaults } from '../lib/vault'
import { Icon } from '../components/PixelIcon'
import { CloudSetup } from '../components/CloudSetup'
import { readCloudConfig } from '../lib/cloud'
import { Toggle, useAnimatedClose, useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { isTauri } from '../lib/platform'
import { forgetAccess, redirectUri, startConnect } from '../lib/spotify'
import { addGoogleAccount, canConnectGoogle, loadAccounts, patchAccount, removeGoogleAccount, type GoogleAccount } from '../lib/integrations/google'
import { importConnections, importedOtherVault, otherVaultSummary, skipOtherVault, claimUnclaimed, dismissedFor, dismissOrphansFor, dismissUnclaimedFor, orphanItems, orphansDismissedFor, unclaimedSummary } from '../lib/connections'
import { csvToItems, decodeCsv, guessCsvMapping, parseCsv, type CsvMapping } from '../lib/csv'
import { CAL_WINDOW_DAYS } from '../lib/integrations/calendar'
import { fetchIcs, loadIcs, normalizeIcsUrl, patchIcs, removeIcs, saveIcs, type IcsLink } from '../lib/integrations/ics'
import { connectorsDir, isApproved, listConnectors, loadCustom, openConnectorsFolder, patchCustom, type Connector } from '../lib/integrations/custom'
import { getDatabase, guessMapping, loadNotionDbs, parseDatabaseId, patchNotionDb, removeNotionDb, saveNotionDb, type NotionConfig, type NotionMapping, type NotionProp } from '../lib/integrations/notion'

export function ago(iso: string | null) {
  if (!iso) return 'ainda não sincronizado'
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (m < 1) return 'sincronizado agora'
  if (m < 60) return `sincronizado há ${m} min`
  const h = Math.round(m / 60)
  return h < 24 ? `sincronizado há ${h}h` : `sincronizado há ${Math.round(h / 24)}d`
}

export function Accounts() {
  const { syncNow, syncing, lastSync, bumpIntegrations, integrationsTick, store, settings, saveSettings, connOwner, items, deleteForever } = useApp()
  const old = dismissedFor(connOwner) ? null : unclaimedSummary()
  const [editing, setEditing] = useState<string | null>(null)
  const [notionForm, setNotionForm] = useState<NotionConfig | 'new' | null>(null)
  const [googleForm, setGoogleForm] = useState<GoogleAccount | 'new' | null>(null)
  const [cloudForm, setCloudForm] = useState(false)
  // conexões de outra instalação do Flick neste PC (ex.: a versão antiga): oferece trazer, uma vez
  const [other, setOther] = useState<{ data: Record<string, string>; google: number; notion: number } | null>(null)
  const [otherChecked, setOtherChecked] = useState(() => !isTauri || importedOtherVault())
  useEffect(() => {
    if (otherChecked) return
    void findOtherVaults().then((list) => {
      setOtherChecked(true)
      const best = list.map((v) => ({ data: v.data, ...otherVaultSummary(v.data) })).sort((a, b) => b.google + b.notion - (a.google + a.notion))[0]
      if (best && best.google + best.notion > 0) setOther(best)
    })
  }, [])
  const bringOther = async () => { if (!other) return; importConnections(other.data); setOther(null); bumpIntegrations(); await syncNow() }
  // sobras de contas de e-mail que não estão conectadas aqui (só depois de resolver o aviso acima)
  // só no PC: as conexões de e-mail/Agenda moram no app do Windows; no celular a lista é sempre vazia
  // e TODOS os prazos de e-mail/Agenda pareceriam sobras (bug de 09/12/2026)
  // e nunca antes de saber se há conexões de outra instalação para trazer (senão ofereceria apagar prazos de verdade)
  const orphans = !isTauri || !otherChecked || other || old || orphansDismissedFor(connOwner) ? [] : orphanItems(items, loadAccounts().map((a) => a.email))
  const purge = async () => {
    const all = orphanItems(await store.list(true), loadAccounts().map((a) => a.email)) // inclui os já escondidos
    if (!confirm(`Apagar de vez ${all.length} ${all.length === 1 ? 'prazo' : 'prazos'}? Não dá pra desfazer.`)) return
    await deleteForever(all.map((i) => i.id))
  }
  void integrationsTick
  const accounts = loadAccounts()
  const notionDbs = loadNotionDbs()
  const notion = notionDbs.length > 0
  const anyConn = accounts.length > 0 || notion || loadIcs().length > 0 || Object.keys(loadCustom()).length > 0

  const patch = (email: string, p: Parameters<typeof patchAccount>[1]) => { patchAccount(email, p); bumpIntegrations() }
  const removeAcc = async (email: string) => { if (confirm(`Desconectar ${accounts.find((a) => a.email === email)?.label ?? 'esta conta'}? Os prazos que já vieram dela continuam no app.`)) { await removeGoogleAccount(email); bumpIntegrations() } }

  return (
    <div className="col" style={{ gap: 10 }}>
      {old && (old.google > 0 || old.notion > 0) && (
        <div className="card flat col" style={{ borderColor: 'var(--warn)', padding: '12px 14px', gap: 8 }}>
          <span style={{ fontSize: 14 }}>Achei {[old.google && `${old.google} ${old.google === 1 ? 'conta de e-mail' : 'contas de e-mail'}`, old.notion && `${old.notion} ${old.notion === 1 ? 'banco do Notion' : 'bancos do Notion'}`].filter(Boolean).join(' e ')} de antes desta mudança. Agora cada conta do Flick tem as suas conexões: são desta conta?</span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm green" onClick={() => { claimUnclaimed(); bumpIntegrations() }}><Icon name="check" cell={1.5} />sim, são desta conta</button>
            <button className="btn sm ghost" onClick={() => { dismissUnclaimedFor(connOwner); bumpIntegrations() }}>não são</button>
          </div>
        </div>
      )}
      {other && (
        <div className="card flat col" style={{ borderColor: 'var(--warn)', padding: '12px 14px', gap: 8 }}>
          <span style={{ fontSize: 14 }}>Achei conexões de outra instalação do Flick neste PC: {[other.google && `${other.google} ${other.google === 1 ? 'conta de e-mail' : 'contas de e-mail'}`, other.notion && `${other.notion} ${other.notion === 1 ? 'banco do Notion' : 'bancos do Notion'}`].filter(Boolean).join(' e ')}. Trazer para cá? Cada uma volta para a mesma conta do Flick de onde veio.</span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm" onClick={() => void bringOther()}>trazer</button>
            <button className="btn sm ghost" onClick={() => { skipOtherVault(); setOther(null) }}>agora não</button>
          </div>
        </div>
      )}
      {orphans.length > 0 && (
        <div className="card flat col" style={{ borderColor: 'var(--warn)', padding: '12px 14px', gap: 8 }}>
          <span style={{ fontSize: 14 }}>{orphans.length === 1 ? 'Há 1 prazo que veio' : `Há ${orphans.length} prazos que vieram`} de contas de e-mail ou Agenda que não estão conectadas nesta conta do Flick. Se você usa essas contas em outro PC, conecte elas aqui em vez de apagar.</span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm" style={{ background: 'var(--late)', borderColor: 'var(--late)' }} onClick={() => void purge()}><Icon name="trash" cell={1.5} />apagar {orphans.length === 1 ? 'esse prazo' : `esses ${orphans.length}`}</button>
            <button className="btn sm ghost" onClick={() => { dismissOrphansFor(connOwner); bumpIntegrations() }}>deixar como estão</button>
          </div>
        </div>
      )}
      <div className="row between"><span className="label">conexões</span>
        {anyConn && isTauri && (
          <button className="row primary pixel" style={{ background: 'none', border: 0, gap: 6, fontSize: 12 }} disabled={syncing} onClick={() => syncNow()}>
            <Icon name="clock" cell={1.5} />{syncing ? 'sincronizando...' : 'sincronizar agora'}</button>)}
      </div>

      {isTauri && anyConn && (
        <div className="row wrap" style={{ gap: 6, alignItems: 'center' }}>
          <span className="muted small">sincronizar a cada</span>
          {[2, 5, 10, 30].map((m) => <button key={m} className={'chip sm' + ((settings.syncMinutes ?? 2) === m ? ' on' : '')} onClick={() => saveSettings({ syncMinutes: m })}><span className="num">{m}min</span></button>)}
        </div>
      )}

      <div className="card rows">
        {accounts.map((a) => (
          <div key={a.email} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div className="row" style={{ gap: 12 }}>
              <span className="icon-box sm"><Icon name="mail" cell={1.5} /></span>
              <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
                {editing === a.email ? (
                  <input autoFocus defaultValue={a.label} className="input" style={{ minHeight: 30, padding: '2px 8px', fontSize: 14 }}
                    onBlur={(e) => { patch(a.email, { label: e.target.value.trim() || a.label }); setEditing(null) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                ) : (
                  <button className="row" style={{ background: 'none', border: 0, padding: 0, gap: 6, fontWeight: 600, fontSize: 14 }} title="renomear" onClick={() => setEditing(a.email)}>
                    {a.label}<span className="muted" style={{ display: 'flex' }}><Icon name="pencil" cell={1} /></span></button>
                )}
                <HiddenEmail email={a.email} />
              </div>
              <Toggle on={a.on} label={`conta ${a.label}`} onChange={(on) => patch(a.email, { on })} />
            </div>
            <div className="row wrap" style={{ gap: 6, paddingLeft: 40 }}>
              <button className={'chip sm' + (a.gmail ? ' on' : '')} onClick={() => patch(a.email, { gmail: !a.gmail })}>gmail</button>
              {a.icalUrls.length > 0
                ? <button className={'chip sm' + (a.calendar ? ' on' : '')} onClick={() => patch(a.email, { calendar: !a.calendar })}>agenda{a.icalUrls.length > 1 ? ` ×${a.icalUrls.length}` : ''}</button>
                : <button className="chip sm dashed" onClick={() => setGoogleForm(a)}><Icon name="plus" cell={1} />agenda</button>}
              <button className="chip sm dashed" onClick={() => setGoogleForm(a)}>editar</button>
              <span className="grow" />
              <span className={'small truncate ' + (a.lastError ? 'late' : 'muted')} style={{ maxWidth: 220 }} title={a.lastError ?? ''}>{a.lastError ?? ago(a.lastSync)}</span>
              <button className="x muted" style={{ background: 'none', border: 0, display: 'flex' }} aria-label={`desconectar ${a.email}`} onClick={() => removeAcc(a.email)}><Icon name="trash" cell={1.5} /></button>
            </div>
          </div>
        ))}

        <div>
          <span className="icon-box sm"><Icon name="plus" cell={1.5} /></span>
          <div className="grow col" style={{ gap: 1 }}>
            <span style={{ fontWeight: 500, fontSize: 14 }}>{accounts.length ? 'Conectar outra conta Google' : 'Conectar conta Google'}</span>
            <span className="muted small">{!isTauri ? 'conecte pelo app do Windows' : 'Gmail (senha de app) e Agenda (link iCal)'}</span>
          </div>
          <button className="btn sm" disabled={!canConnectGoogle} onClick={() => setGoogleForm('new')}>conectar</button>
        </div>

        <IcsRows />

        {notionDbs.map((n) => (
          <div key={n.databaseId}>
            <span className="icon-box sm"><Icon name="book" cell={1.5} /></span>
            <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
              <span className="truncate" style={{ fontWeight: 500, fontSize: 14 }}>{n.databaseTitle}</span>
              <span className={'small truncate ' + (n.lastError ? 'late' : 'muted')} title={n.lastError ?? ''}>
                Notion · {n.lastError ?? (n.keepSyncing ? ago(n.lastSync) : 'importado uma vez')}</span>
            </div>
            {isTauri && <Toggle on={n.keepSyncing} label={`continuar buscando ${n.databaseTitle}`} onChange={(on) => { patchNotionDb(n.databaseId, { keepSyncing: on }); bumpIntegrations() }} />}
            <button className="btn ghost sm" disabled={!isTauri} onClick={() => setNotionForm(n)}>ajustar</button>
          </div>
        ))}

        <div>
          <span className="icon-box sm"><Icon name={notion ? 'plus' : 'book'} cell={1.5} /></span>
          <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
            <span style={{ fontWeight: 500, fontSize: 14 }}>{notion ? 'Conectar outro banco do Notion' : 'Notion'}</span>
            <span className="small truncate muted">{!isTauri ? 'conecte pelo app do Windows' : 'importar um banco de dados'}</span>
          </div>
          <button className="btn sm" disabled={!isTauri} onClick={() => setNotionForm('new')}>conectar</button>
        </div>

        <CsvRow />

        <CustomRows />

        <SpotifyRow />

        <div>
          <span className="icon-box sm"><Icon name="monitor" cell={1.5} /></span>
          <div className="grow col" style={{ gap: 1 }}><span style={{ fontWeight: 500, fontSize: 14 }}>Sincronização</span>
            <span className="muted small">{store.kind === 'supabase' ? 'conectado ao seu Supabase (PC + celular)' : readCloudConfig() ? 'seu Supabase está conectado, mas você está usando sem conta' : 'só neste aparelho · conecte seu Supabase para ver no PC e no celular'}</span></div>
          <button className={'btn sm' + (readCloudConfig() ? ' ghost' : '')} onClick={() => setCloudForm(true)}>{readCloudConfig() ? 'ajustar' : 'conectar'}</button>
        </div>
      </div>
      {lastSync && (lastSync.created > 0 || lastSync.errors.length > 0) && (
        <span className={'small ' + (lastSync.errors.length ? 'late' : 'green')}>
          {lastSync.created > 0 && `${lastSync.created} prazo(s) novo(s) na última sincronização. `}{lastSync.errors.join(' · ')}</span>)}
      {notionForm && <NotionSetup key={notionForm === 'new' ? 'new' : notionForm.databaseId} db={notionForm === 'new' ? null : notionForm} onClose={() => setNotionForm(null)} />}
      {cloudForm && <CloudSetup onClose={() => setCloudForm(false)} />}
      {googleForm && <GoogleSetup account={googleForm === 'new' ? null : googleForm} onClose={() => setGoogleForm(null)} />}
    </div>
  )
}

function NotionSetup({ db: cur, onClose: onClosed }: { db: NotionConfig | null; onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const { syncNow, bumpIntegrations } = useApp()
  const desk = useIsDesktop()
  // um banco novo já vem com o segredo do último conectado (normalmente é a mesma integração)
  const [token, setToken] = useState(cur?.token ?? loadNotionDbs().at(-1)?.token ?? '')
  const [link, setLink] = useState(cur?.databaseId ?? '')
  const [props, setProps] = useState<NotionProp[] | null>(null)
  const [title, setTitle] = useState(cur?.databaseTitle ?? '')
  const [map, setMap] = useState<NotionMapping | null>(cur?.mapping ?? null)
  const [onlyFuture, setOnlyFuture] = useState(cur?.onlyFuture ?? true)
  const [keep, setKeep] = useState(cur?.keepSyncing ?? false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function load() {
    const id = parseDatabaseId(link)
    if (id && !cur && loadNotionDbs().some((x) => x.databaseId === id)) { setMsg({ ok: false, text: 'Esse banco já está conectado. Use "ajustar" nele.' }); return }
    if (!id) { setMsg({ ok: false, text: 'Não achei o ID no link. Copie o link do banco (Compartilhar → Copiar link).' }); return }
    setBusy(true); setMsg(null)
    try { const db = await getDatabase(token, id); setProps(db.props); setTitle(db.title); setMap(cur?.databaseId === id && cur.mapping ? cur.mapping : guessMapping(db.props)); setLink(id) }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }) } finally { setBusy(false) }
  }
  async function importNow() {
    const id = parseDatabaseId(link); if (!id || !map?.title || !map.date) return
    const cfg: NotionConfig = { token: token.trim(), databaseId: id, databaseTitle: title, mapping: map, onlyFuture, keepSyncing: keep, lastSync: cur?.lastSync ?? null, lastError: null }
    if (cur && cur.databaseId !== id) removeNotionDb(cur.databaseId) // trocou o link: substitui o banco
    saveNotionDb(cfg); bumpIntegrations(); setBusy(true)
    const r = await syncNow({ notionNow: id }); setBusy(false)
    if (r) setMsg(r.errors.some((e) => e.startsWith('Notion')) ? { ok: false, text: r.errors.join(' · ') } : { ok: true, text: `Pronto! ${r.created} prazo(s) novo(s) importado(s).` })
  }
  const disconnect = () => { if (cur && confirm(`Desconectar o banco "${cur.databaseTitle}"? Os prazos já importados continuam.`)) { removeNotionDb(cur.databaseId); bumpIntegrations(); onClose() } }

  const select = (label: string, value: string | null, types: string[], onChange: (v: string | null) => void, optional = false) => (
    <label className="field"><span className="label">{label}</span>
      <span className="input"><select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        {optional && <option value="">— nenhuma —</option>}
        {(props ?? []).filter((p) => types.includes(p.type)).map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
        {!props && value && <option value={value}>{value}</option>}
      </select></span></label>
  )

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 560 : '100%' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>{cur ? 'AJUSTAR BANCO DO NOTION' : 'CONECTAR NOTION'}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>
        <div className="notice" style={{ flexDirection: 'column', gap: 4 }}>
          <span><b>1.</b> Em <b>notion.so/my-integrations</b>, crie uma integração interna e copie o <b>segredo</b>.</span>
          <span><b>2.</b> No seu banco: <b>•••</b> → <b>Conexões</b> → adicione essa integração.</span>
          <span><b>3.</b> Copie o link do banco (<b>Compartilhar → Copiar link</b>) e cole abaixo.</span>
        </div>
        <label className="field"><span className="label">segredo da integração</span>
          <span className="input"><input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ntn_..." /></span></label>
        <label className="field"><span className="label">link do banco de dados</span>
          <span className="input"><Icon name="link" /><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.notion.so/..." /></span></label>
        <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} disabled={busy || !token.trim() || !link.trim()} onClick={load}>{busy && !props ? 'carregando...' : 'carregar banco'}</button>

        {map && (
          <>
            <span className="pixel" style={{ fontSize: 14 }}>{title}</span>
            <div className={desk ? 'two-col' : 'col'} style={{ gap: 12 }}>
              {select('título', map.title, ['title'], (v) => setMap({ ...map, title: v ?? '' }))}
              {select('data do prazo', map.date, ['date'], (v) => setMap({ ...map, date: v ?? '' }))}
              {select('concluído (opcional)', map.done, ['checkbox', 'status'], (v) => setMap({ ...map, done: v }), true)}
              {select('tipo/matéria (opcional)', map.type, ['select', 'multi_select'], (v) => setMap({ ...map, type: v }), true)}
            </div>
            <div className="col" style={{ gap: 6 }}>
              <span className="label">o que importar</span>
              <div className="row wrap">
                <button className={'chip' + (onlyFuture ? ' on' : '')} onClick={() => setOnlyFuture(true)}>só de hoje em diante</button>
                <button className={'chip' + (!onlyFuture ? ' on' : '')} onClick={() => setOnlyFuture(false)}>tudo (antigos como feitos)</button>
              </div>
            </div>
            <div className="row between"><span style={{ fontSize: 14 }}>continuar buscando novidades do banco</span><Toggle on={keep} label="continuar sincronizando" onChange={setKeep} /></div>
          </>
        )}
        {msg && <span className={'small ' + (msg.ok ? 'green' : 'late')}>{msg.text}</span>}
        <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
          {cur ? <button className="btn danger sm" onClick={disconnect}>desconectar</button> : <span />}
          <button className="btn" disabled={busy || !map?.title || !map?.date} onClick={importNow}><Icon name="check" />{busy && props ? 'importando...' : 'importar'}</button>
        </div>
      </div>
    </div>
  )
}

function GoogleSetup({ account, onClose: onClosed }: { account: GoogleAccount | null; onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const { syncNow, bumpIntegrations } = useApp()
  const desk = useIsDesktop()
  const [email, setEmail] = useState(account?.email ?? '')
  const [label, setLabel] = useState(account?.label ?? '')
  const [pass, setPass] = useState('')
  const [urls, setUrls] = useState((account?.icalUrls ?? []).join('\n'))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function save() {
    setBusy(true); setMsg(null)
    try {
      await addGoogleAccount({ email, label, appPassword: pass, icalUrls: urls.split(/\s+/) })
      bumpIntegrations(); setMsg({ ok: true, text: 'Conta salva! Buscando prazos...' })
      await syncNow(); onClose()
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }) } finally { setBusy(false) }
  }
  const L = ({ children }: { children: string }) => <span className="label">{children}</span>
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 580 : '100%' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>{account ? 'EDITAR CONTA' : 'CONECTAR CONTA GOOGLE'}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>

        <div className={desk ? 'two-col' : 'col'} style={{ gap: 12 }}>
          <label className="field"><L>e-mail</L><span className="input"><Icon name="mail" /><input value={email} disabled={!!account} onChange={(e) => setEmail(e.target.value)} placeholder="voce@gmail.com" /></span></label>
          <label className="field"><L>apelido</L><span className="input"><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="ex.: pessoal, trabalho" /></span></label>
        </div>

        <div className="notice" style={{ flexDirection: 'column', gap: 4 }}>
          <span className="pixel" style={{ fontSize: 12 }}>GMAIL: SENHA DE APP</span>
          <span><b>1.</b> Em <b>myaccount.google.com/security</b>, ligue a <b>verificação em duas etapas</b> (se ainda não estiver).</span>
          <span><b>2.</b> Abra <b>myaccount.google.com/apppasswords</b>, digite o nome "Flick" e clique em <b>Criar</b>.</span>
          <span><b>3.</b> Copie as 16 letras e cole abaixo. Elas ficam guardadas no cofre do Windows.</span>
        </div>
        <label className="field"><L>{account ? 'senha de app (deixe vazio para manter)' : 'senha de app'}</L>
          <span className="input"><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="abcd efgh ijkl mnop" autoComplete="off" /></span></label>

        <div className="notice" style={{ flexDirection: 'column', gap: 4 }}>
          <span className="pixel" style={{ fontSize: 12 }}>AGENDA: LINK SECRETO (OPCIONAL)</span>
          <span><b>1.</b> No computador, abra o <b>Google Agenda → ⚙ Configurações</b>.</span>
          <span><b>2.</b> À esquerda, clique na agenda → <b>Integrar agenda</b>.</span>
          <span><b>3.</b> Copie o <b>Endereço secreto no formato iCal</b>. Para mais de uma agenda, cole um link por linha.</span>
        </div>
        <label className="field"><L>links iCal</L>
          <span className="input"><textarea value={urls} onChange={(e) => setUrls(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" style={{ minHeight: 60 }} /></span></label>

        {msg && <span className={'small ' + (msg.ok ? 'green' : 'late')}>{msg.text}</span>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={onClose}>cancelar</button>
          <button className="btn" disabled={busy || !email.trim() || (!account && !pass.trim())} onClick={save}><Icon name="check" />{busy ? 'testando...' : 'testar e salvar'}</button>
        </div>
      </div>
    </div>
  )
}

function SpotifyRow() {
  const { settings, saveSettings } = useApp()
  const [open, setOpen] = useState(false)
  const [clientId, setClientId] = useState(settings.spotify?.clientId ?? '')
  const on = !!settings.spotify
  const [pcTest, setPcTest] = useState<{ ok: boolean; text: string } | null>(null)
  // diagnóstico do player do PC: pergunta ao Windows o que o Spotify está tocando
  async function testPc() {
    setPcTest({ ok: true, text: 'perguntando ao Windows...' })
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      const r = await invoke<{ title: string; artist: string } | null>('media_now')
      setPcTest(r ? { ok: true, text: `funcionando: ${r.title} · ${r.artist}` } : { ok: false, text: 'O Windows não achou o Spotify tocando. Abra o app do Spotify (não o site) e dê play.' })
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      setPcTest({ ok: false, text: /not found|unknown|command/i.test(m) ? `O Flick ainda não tem o player (${m}). Feche o Flick (Ctrl+C) e rode npm run app:dev de novo.` : `erro: ${m}` })
    }
  }
  const sub = isTauri ? (on ? 'conectado (no PC usa o Spotify aberto aqui)' : 'no PC já funciona sozinho · conecte pelo celular para usar lá')
    : on ? 'conectado · tocando aparece na tela inicial' : 'ver e pular a música pelo celular (Premium)'
  return (
    <>
      <div>
        <span className="icon-box sm"><Icon name="note2" cell={1.5} /></span>
        <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
          <span style={{ fontWeight: 500, fontSize: 14 }}>Spotify</span>
          <span className="muted small">{sub}</span>
        </div>
        {isTauri && <button className="btn ghost sm" onClick={() => void testPc()}>testar</button>}
        {on ? <button className="btn ghost sm" onClick={() => { if (confirm('Desconectar o Spotify?')) { forgetAccess(); void saveSettings({ spotify: null }) } }}>desconectar</button>
          : !isTauri && <button className="btn sm" onClick={() => setOpen(!open)}>conectar</button>}
      </div>
      {pcTest && <div><span className={'small ' + (pcTest.ok ? 'green' : 'late')} style={{ wordBreak: 'break-word' }}>{pcTest.text}</span></div>}
      {open && !on && !isTauri && (
        <div style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <span className="small">1. Em <b>developer.spotify.com/dashboard</b>, crie um app (Web API) com este <b>Redirect URI</b>:</span>
          <code className="small" style={{ userSelect: 'all', wordBreak: 'break-all', background: 'var(--surface-2)', padding: '6px 8px' }}>{redirectUri()}</code>
          <span className="small">2. Copie o <b>Client ID</b> do app e cole aqui:</span>
          <span className="input"><input value={clientId} onChange={(e) => setClientId(e.target.value.trim())} placeholder="Client ID (32 letras e números)" /></span>
          <button className="btn sm" disabled={clientId.length < 20} onClick={() => void startConnect(clientId)}>entrar com o Spotify</button>
        </div>
      )}
    </>
  )
}

/** E-mail escondido ("••••••••@gmail.com"); clicar mostra, clicar de novo esconde. Começa sempre escondido. */
export function HiddenEmail({ email }: { email: string }) {
  const [show, setShow] = useState(false)
  const at = email.indexOf('@')
  const masked = '•'.repeat(8) + (at >= 0 ? email.slice(at) : '')
  return (
    <button type="button" className="muted small truncate hidden-email" onClick={() => setShow(!show)}
      title={show ? 'esconder e-mail' : 'mostrar e-mail'} aria-label={show ? `e-mail ${email}, clique para esconder` : 'e-mail escondido, clique para mostrar'}>
      {show ? email : masked}
    </button>
  )
}

// ------------------------------------------------------------------ conexões personalizadas (scripts da pessoa)
const GUIDE_URL = 'https://github.com/p4rtysh/flick/blob/main/CONECTORES.md'

function CustomRows() {
  const { syncNow, syncing, bumpIntegrations, integrationsTick } = useApp()
  const [list, setList] = useState<Connector[]>([])
  const [review, setReview] = useState<Connector | null>(null)
  const [log, setLog] = useState<Connector | null>(null)
  const [running, setRunning] = useState<string | null>(null)
  const refresh = () => void listConnectors().then(setList).catch(() => setList([]))
  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh) // voltou do Explorador de Arquivos: procura de novo
    return () => window.removeEventListener('focus', refresh)
  }, [integrationsTick])
  if (!isTauri) return null
  const st = loadCustom()

  const run = async (c: Connector) => { setRunning(c.id); try { await syncNow({ customNow: c.id }) } finally { setRunning(null); bumpIntegrations() } }
  return (
    <>
      {list.map((c) => {
        const s = st[c.id]
        const approved = isApproved(c, s)
        const changed = !!s?.approved && !approved
        const name = c.ok ? c.m.nome : c.id
        const sub = !c.ok ? c.error
          : changed ? 'o conector.json mudou: revise antes de rodar de novo'
          : !approved ? 'conexão personalizada · ainda não ativada'
          : s?.lastError ? `erro: ${s.lastError}`
          : !s?.on ? 'desligada'
          : running === c.id ? 'rodando...'
          : s?.lastRun ? `${ago(s.lastRun)} · ${s.lastCount ?? 0} prazo(s)${c.m.intervaloMin ? ` · a cada ${c.m.intervaloMin} min` : ' · só pelo botão'}`
          : 'ainda não rodou'
        return (
          <div key={'cx-' + c.id}>
            <span className="icon-box sm"><Icon name="link" cell={1.5} /></span>
            <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
              <span style={{ fontWeight: 500, fontSize: 14 }}>{name}</span>
              {approved && (s?.lastLog || s?.lastError)
                ? <button className={'link-btn small truncate ' + (s?.lastError || changed ? 'late' : 'muted')} style={{ textAlign: 'left' }} title="ver o que o script escreveu" onClick={() => setLog(c)}>{sub}</button>
                : <span className={'small truncate ' + (!c.ok || changed ? 'late' : 'muted')} title={sub}>{sub}</span>}
            </div>
            {c.ok && approved && <Toggle on={!!s?.on} label={`ligar ${name}`} onChange={(on) => { patchCustom(c.id, { on }); bumpIntegrations() }} />}
            {c.ok && approved && s?.on && <button className="btn ghost sm" disabled={syncing || !!running} onClick={() => void run(c)}>{running === c.id ? 'rodando...' : 'sincronizar'}</button>}
            {c.ok && !approved && <button className="btn sm" onClick={() => setReview(c)}>{changed ? 'revisar' : 'ativar'}</button>}
            {!c.ok && <button className="btn ghost sm" onClick={() => void openConnectorsFolder(c.id)}>abrir pasta</button>}
          </div>
        )
      })}
      <div>
        <span className="icon-box sm"><Icon name="plus" cell={1.5} /></span>
        <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
          <span style={{ fontWeight: 500, fontSize: 14 }}>Conexão personalizada</span>
          <span className="small muted">para quem programa: um script seu vira prazos · <a href={GUIDE_URL} target="_blank" rel="noreferrer">como criar</a></span>
        </div>
        <button className="btn ghost sm" onClick={() => void openConnectorsFolder()}>abrir pasta</button>
      </div>
      {review && <CustomReview c={review} onClose={() => { setReview(null); bumpIntegrations() }} />}
      {log && <CustomLog c={log} onClose={() => setLog(null)} />}
    </>
  )
}

/** Aviso de segurança antes de ativar: mostra exatamente o que vai rodar. */
function CustomReview({ c, onClose: onClosed }: { c: Connector; onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const desk = useIsDesktop()
  const { syncNow } = useApp()
  const [dir, setDir] = useState('')
  useEffect(() => { void connectorsDir().then((d) => setDir(`${d}\\${c.id}`)).catch(() => {}) }, [c.id])
  if (!c.ok) return null
  const activate = async () => { patchCustom(c.id, { on: true, approved: c.text, lastError: null }); onClose(); await syncNow({ customNow: c.id }) }
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 560 : '100%' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>ATIVAR {c.m.nome.toUpperCase()}?</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>
        {c.m.descricao && <span className="muted" style={{ fontSize: 14 }}>{c.m.descricao}</span>}
        <div className="notice" style={{ flexDirection: 'column', gap: 6, border: '2px solid var(--late)' }}>
          <span className="pixel" style={{ fontSize: 12, color: 'var(--late)' }}>⚠ ISTO RODA UM PROGRAMA NO SEU COMPUTADOR</span>
          <span>O Flick vai rodar o comando abaixo {c.m.intervaloMin ? <>a cada <b>{c.m.intervaloMin} min</b></> : <>quando você apertar <b>sincronizar</b></>}, com as mesmas permissões que você tem no PC. Ele pode ler e mudar os seus arquivos.</span>
          <span><b>Só ative se você mesma(o) criou este script ou confia em quem criou.</b> O Flick não confere o que ele faz.</span>
        </div>
        <label className="field"><span className="label">comando</span>
          <code style={{ display: 'block', padding: '8px 10px', background: 'var(--surface-2)', borderRadius: 8, fontSize: 13, wordBreak: 'break-all' }}>{c.m.comando.join(' ')}</code></label>
        {dir && <label className="field"><span className="label">pasta</span><span className="small" style={{ wordBreak: 'break-all' }}>{dir}</span></label>}
        <span className="small muted">Se o conector.json mudar, o Flick pede para você revisar de novo. Para desligar depois, use a chavinha ao lado da conexão.</span>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => void activate()}>entendi, ativar</button>
          <button className="btn ghost" onClick={() => void openConnectorsFolder(c.id)}>ver os arquivos</button>
          <button className="btn ghost" onClick={onClose}>cancelar</button>
        </div>
      </div>
    </div>
  )
}

function CustomLog({ c, onClose: onClosed }: { c: Connector; onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const desk = useIsDesktop()
  const s = loadCustom()[c.id]
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 640 : '100%' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>SAÍDA: {(c.ok ? c.m.nome : c.id).toUpperCase()}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>
        <span className="small muted">{s?.lastRun ? `rodou em ${new Date(s.lastRun).toLocaleString('pt-BR')}` : 'ainda não rodou'}</span>
        {s?.lastError && <span className="small late">{s.lastError}</span>}
        <pre style={{ margin: 0, maxHeight: 360, overflow: 'auto', padding: '10px 12px', background: 'var(--surface-2)', borderRadius: 8, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{s?.lastLog || '(o script não escreveu nada)'}</pre>
        <div className="row" style={{ gap: 8 }}><button className="btn ghost" onClick={() => void openConnectorsFolder(c.id)}>abrir pasta</button><button className="btn ghost" onClick={onClose}>fechar</button></div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ agendas por link .ics (Outlook, Apple, Moodle...)
function IcsRows() {
  const { bumpIntegrations, integrationsTick } = useApp()
  const [form, setForm] = useState<IcsLink | 'new' | null>(null)
  void integrationsTick
  const links = loadIcs()
  return (
    <>
      {links.map((l) => (
        <div key={'ics-' + l.id}>
          <span className="icon-box sm"><Icon name="calendar" cell={1.5} /></span>
          <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
            <span className="truncate" style={{ fontWeight: 500, fontSize: 14 }}>{l.label}</span>
            <span className={'small truncate ' + (l.lastError ? 'late' : 'muted')} title={l.lastError ?? ''}>agenda (.ics) · {l.lastError ?? ago(l.lastSync)}</span>
          </div>
          <Toggle on={l.on} label={`agenda ${l.label}`} onChange={(on) => { patchIcs(l.id, { on }); bumpIntegrations() }} />
          <button className="btn ghost sm" onClick={() => setForm(l)}>ajustar</button>
        </div>
      ))}
      <div>
        <span className="icon-box sm"><Icon name="calendar" cell={1.5} /></span>
        <div className="grow col" style={{ gap: 1 }}>
          <span style={{ fontWeight: 500, fontSize: 14 }}>{links.length ? 'Conectar outra agenda por link' : 'Agenda por link (.ics)'}</span>
          <span className="muted small">{!isTauri ? 'conecte pelo app do Windows' : 'Outlook, Apple, Moodle, portal da faculdade...'}</span>
        </div>
        <button className="btn sm" disabled={!isTauri} onClick={() => setForm('new')}>conectar</button>
      </div>
      {form && <IcsSetup link={form === 'new' ? null : form} onClose={() => { setForm(null); bumpIntegrations() }} />}
    </>
  )
}

function IcsSetup({ link: cur, onClose: onClosed }: { link: IcsLink | null; onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const desk = useIsDesktop()
  const { syncNow } = useApp()
  const [label, setLabel] = useState(cur?.label ?? '')
  const [url, setUrl] = useState(cur?.url ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [help, setHelp] = useState(false)

  async function save() {
    const u = normalizeIcsUrl(url)
    if (!u) { setMsg({ ok: false, text: 'Cole o link inteiro (começa com https:// ou webcal://).' }); return }
    if (loadIcs().some((x) => x.url === u && x.id !== cur?.id)) { setMsg({ ok: false, text: 'Essa agenda já está conectada.' }); return }
    setBusy(true); setMsg({ ok: true, text: 'Baixando a agenda...' })
    try {
      const r = await fetchIcs(u, null)
      const l: IcsLink = { id: cur?.id ?? crypto.randomUUID().slice(0, 8), label: label.trim() || r.name || 'Agenda', url: u, on: cur?.on ?? true, lastSync: cur?.lastSync ?? null, lastError: null }
      saveIcs(l)
      setMsg({ ok: true, text: `Conectada! ${r.items.length} evento(s) nos próximos ${CAL_WINDOW_DAYS} dias.` })
      void syncNow()
      setTimeout(onClose, 900)
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }
  const remove = () => { if (!cur || !confirm(`Desconectar ${cur.label}? Os eventos que já vieram dela continuam no app.`)) return; removeIcs(cur.id); onClose() }

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 560 : '100%' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>{cur ? 'AGENDA POR LINK' : 'CONECTAR AGENDA POR LINK'}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>
        <span className="muted" style={{ fontSize: 14 }}>Qualquer calendário que tenha um link de assinatura (termina em <b>.ics</b> ou começa com <b>webcal://</b>). Os eventos dos próximos {CAL_WINDOW_DAYS} dias entram no Flick e se atualizam sozinhos.</span>
        <button className="link-btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setHelp(!help)}>{help ? '▾' : '▸'} onde acho esse link?</button>
        {help && (
          <div className="notice" style={{ flexDirection: 'column', gap: 4 }}>
            <span><b>Outlook:</b> no site do Outlook, ⚙ Configurações → Calendário → Calendários compartilhados → Publicar um calendário → copie o link <b>ICS</b>.</span>
            <span><b>Apple (iCloud):</b> no app Calendário, toque no ⓘ ao lado do calendário → ligue <b>Calendário Público</b> → Compartilhar Link.</span>
            <span><b>Moodle:</b> Calendário → <b>Exportar calendário</b> → escolha os eventos → <b>Obter URL do calendário</b>.</span>
            <span><b>Google:</b> use "Conectar conta Google" (lá a Agenda fica junto com o Gmail).</span>
            <span className="small muted">Esse link funciona como uma senha da agenda: não compartilhe.</span>
          </div>
        )}
        <label className="field"><span className="label">apelido</span>
          <span className="input"><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="ex.: Moodle, trabalho (vazio = nome da agenda)" /></span></label>
        <label className="field"><span className="label">link da agenda</span>
          <span className="input"><Icon name="link" /><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://... ou webcal://..." autoComplete="off" spellCheck={false} /></span></label>
        {msg && <span className={'small ' + (msg.ok ? 'green' : 'error')}>{msg.text}</span>}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" disabled={busy || !url.trim()} onClick={() => void save()}>{busy ? 'testando...' : cur ? 'salvar' : 'testar e conectar'}</button>
          {cur && <button className="btn ghost" style={{ color: 'var(--late)' }} onClick={remove}><Icon name="trash" cell={1.5} />desconectar</button>}
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ importar planilha (CSV)
function CsvRow() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <span className="icon-box sm"><Icon name="note" cell={1.5} /></span>
      <div className="grow col" style={{ gap: 1 }}>
        <span style={{ fontWeight: 500, fontSize: 14 }}>Importar planilha</span>
        <span className="muted small">prazos de um arquivo CSV (Excel, Google Planilhas...)</span>
      </div>
      <button className="btn ghost sm" onClick={() => setOpen(true)}>importar</button>
      {open && <ImportCsv onClose={() => setOpen(false)} />}
    </div>
  )
}

function ImportCsv({ onClose: onClosed }: { onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const desk = useIsDesktop()
  const { importItems } = useApp()
  const [file, setFile] = useState<string | null>(null)
  const [rows, setRows] = useState<string[][] | null>(null)
  const [map, setMap] = useState<CsvMapping | null>(null)
  const [onlyFuture, setOnlyFuture] = useState(true)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function pick(f: File | undefined) {
    if (!f) return
    setMsg(null)
    const r = parseCsv(decodeCsv(await f.arrayBuffer()))
    if (r.length < 2) { setMsg({ ok: false, text: 'Não achei linhas nessa planilha. A primeira linha precisa ter os nomes das colunas.' }); return }
    setFile(f.name); setRows(r); setMap(guessCsvMapping(r[0]))
  }
  const res = rows && map ? csvToItems(rows, map, { onlyFuture }) : null
  async function go() {
    if (!res?.items.length) return
    setBusy(true)
    const n = await importItems(res.items)
    setBusy(false)
    if (n == null) return
    setMsg({ ok: true, text: n === res.items.length ? `${n} prazo(s) importado(s)!` : `${n} prazo(s) novo(s); ${res.items.length - n} já estavam no Flick.` })
    setTimeout(onClose, 1400)
  }

  const headers = rows?.[0] ?? []
  const col = (label: string, key: keyof CsvMapping, optional = false) => map && (
    <label className="field" style={{ flex: '1 1 160px' }}><span className="label">{label}</span>
      <select className="input" value={map[key] ?? ''} onChange={(e) => setMap({ ...map, [key]: e.target.value === '' ? null : Number(e.target.value) })}>
        {optional && <option value="">(nenhuma)</option>}
        {headers.map((h, i) => <option key={i} value={i}>{h || `coluna ${i + 1}`}</option>)}
      </select></label>
  )
  const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 640 : '100%', maxHeight: '90vh', overflow: 'auto' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>IMPORTAR PLANILHA</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>
        <span className="muted" style={{ fontSize: 14 }}>No Excel ou no Google Planilhas, salve como <b>CSV</b> (Arquivo → Salvar como / Fazer download → .csv). A primeira linha precisa ter os nomes das colunas, por exemplo: <b>Tarefa · Prazo · Hora · Matéria</b>.</span>
        <label className="btn ghost" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
          <Icon name="note" cell={1.5} />{file ? `trocar arquivo (${file})` : 'escolher arquivo .csv'}
          <input type="file" accept=".csv,.txt,text/csv" style={{ display: 'none' }} onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {map && res && (<>
          <div className="row wrap" style={{ gap: 8 }}>
            {col('título', 'title')}{col('data do prazo', 'date')}{col('hora (opcional)', 'time', true)}
            {col('matéria / projeto (opcional)', 'subtitle', true)}{col('tipo (opcional)', 'type', true)}{col('feito? (opcional)', 'done', true)}{col('notas (opcional)', 'notes', true)}
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className={'chip sm' + (onlyFuture ? ' on' : '')} onClick={() => setOnlyFuture(true)}>só de hoje em diante</button>
            <button className={'chip sm' + (!onlyFuture ? ' on' : '')} onClick={() => setOnlyFuture(false)}>tudo (os que já passaram entram como feitos)</button>
          </div>
          <div className="notice" style={{ flexDirection: 'column', gap: 3 }}>
            <span className="pixel" style={{ fontSize: 12 }}>{res.items.length} PRAZO(S) PARA IMPORTAR</span>
            {res.items.slice(0, 5).map((i) => <span key={i.external_id!} className="small truncate">{fmt(i.due_at)} · <b>{i.title}</b> · {i.type}{i.subtitle ? ` · ${i.subtitle}` : ''}{i.status === 'feito' ? ' · feito' : ''}</span>)}
            {res.items.length > 5 && <span className="small muted">e mais {res.items.length - 5}...</span>}
            {res.skipped.length > 0 && <span className="small muted">{res.skipped.length} linha(s) de fora: {res.skipped.slice(0, 4).map((s) => `linha ${s.line} (${s.why})`).join(', ')}{res.skipped.length > 4 ? '...' : ''}</span>}
          </div>
          <span className="small muted">Pode importar a mesma planilha de novo: o que já entrou não duplica. Sem hora, o prazo fica às 23h59.</span>
        </>)}
        {msg && <span className={'small ' + (msg.ok ? 'green' : 'error')}>{msg.text}</span>}
        {res && <div className="row" style={{ gap: 8 }}><button className="btn" disabled={busy || !res.items.length} onClick={() => void go()}>{busy ? 'importando...' : `importar ${res.items.length} prazo(s)`}</button></div>}
      </div>
    </div>
  )
}
