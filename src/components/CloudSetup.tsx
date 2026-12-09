import { useState } from 'react'
import { Icon } from './PixelIcon'
import { useAnimatedClose, useIsDesktop } from './ui'
import { checkCloudInput, cloudCode, normalizeUrl, parseCloudCode, readCloudConfig, saveCloudConfig, testCloud } from '../lib/cloud'
import { persistVault } from '../lib/vault'

/** tabelas do Flick, num arquivo só (copiar e colar no SQL Editor do Supabase) */
const SQL_URL = 'https://raw.githubusercontent.com/p4rtysh/flick/main/supabase/flick.sql'

/** Conectar o PRÓPRIO Supabase (endereço + chave pública), trocar ou voltar a usar só o aparelho. */
export function CloudSetup({ onClose: onClosed }: { onClose: () => void }) {
  const [closing, onClose] = useAnimatedClose(onClosed)
  const desk = useIsDesktop()
  const cur = readCloudConfig()
  const [url, setUrl] = useState(cur?.url ?? '')
  const [key, setKey] = useState(cur?.key ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState(false)
  // sem Supabase ainda: primeiro "colar o código" (quem já usa em outro aparelho); criar um projeto novo fica num passo à parte
  const [fresh, setFresh] = useState(false)
  const [code, setCode] = useState('')

  // colou o código de outro aparelho em qualquer campo? preenche os dois
  const paste = (v: string, set: (s: string) => void) => {
    const c = parseCloudCode(v)
    if (c) { setUrl(c.url); setKey(c.key); setMsg({ ok: true, text: 'Código reconhecido! Agora é só conectar.' }) } else set(v)
  }

  // colou no campo do código: se for válido, já conecta
  const pasteCode = (v: string) => {
    setCode(v)
    const c = parseCloudCode(v)
    if (c) { setUrl(c.url); setKey(c.key); void connect(c) }
    else if (v.trim()) setMsg({ ok: false, text: 'Isso não parece o código do Flick. Ele começa com "flick1:".' })
    else setMsg(null)
  }

  async function connect(given?: { url: string; key: string }) {
    const u = given?.url ?? url, k = given?.key ?? key
    const problem = checkCloudInput(u, k)
    if (problem) { setMsg({ ok: false, text: problem }); return }
    setBusy(true); setMsg({ ok: true, text: 'Testando a conexão...' })
    const c = { url: normalizeUrl(u), key: k.trim() }
    const t = await testCloud(c)
    setBusy(false)
    if (!t.ok) { setMsg({ ok: false, text: t.error }); return }
    saveCloudConfig(c); persistVault()
    setMsg({ ok: true, text: 'Conectado! Abrindo a tela de entrar...' })
    setTimeout(() => location.reload(), 700)
  }
  function disconnect() {
    if (!confirm('Parar de usar este Supabase neste aparelho? Seus prazos continuam guardados lá; o Flick volta a usar só os dados deste aparelho.')) return
    saveCloudConfig(null); persistVault(); location.reload()
  }
  async function copyCode() {
    if (!cur) return
    try { await navigator.clipboard.writeText(cloudCode(cur)); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { setMsg({ ok: false, text: 'Não consegui copiar. Copie o endereço e a chave à mão.' }) }
  }

  const L = ({ children }: { children: string }) => <span className="label">{children}</span>
  return (
    <div className={'modal-back' + (closing ? ' closing' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" style={{ width: desk ? 580 : '100%' }}>
        <div className="row between"><h2 className="pixel" style={{ margin: 0, fontSize: 20 }}>{cur ? 'SEU SUPABASE' : 'CONECTAR SEU SUPABASE'}</h2>
          <button className="icon-btn" aria-label="fechar" onClick={onClose}><Icon name="close" cell={1.5} /></button></div>

        <span className="muted" style={{ fontSize: 14 }}>Com um Supabase seu (gratuito), o PC e o celular veem os mesmos prazos. Seus dados ficam no <b>seu</b> projeto: ninguém mais tem acesso.</span>

        {!cur && !fresh && (<>
          <div className="col" style={{ gap: 6 }}>
            <span className="pixel" style={{ fontSize: 12 }}>JÁ USA O FLICK EM OUTRO APARELHO?</span>
            <span className="input"><Icon name="link" /><input autoFocus value={code} onChange={(e) => pasteCode(e.target.value)} placeholder="cole o código aqui" autoComplete="off" spellCheck={false} /></span>
            <span className="small muted">No outro aparelho: <b>Ajustes → Conexões → Sincronização → ajustar → copiar código</b>.</span>
          </div>
          {msg && <span className={'small ' + (msg.ok ? 'green' : 'error')}>{msg.text}</span>}
          <span className="or-line">ou</span>
          <button className="btn ghost block" onClick={() => { setFresh(true); setMsg(null) }}>é a minha primeira vez: criar meu Supabase (uns 5 min)</button>
        </>)}

        {!cur && fresh && (
          <div className="notice" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="pixel" style={{ fontSize: 12 }}>CRIAR SEU SUPABASE (UNS 5 MINUTOS)</span>
            <span><b>1.</b> Crie uma conta e um projeto grátis em <a href="https://supabase.com/dashboard/new" target="_blank" rel="noreferrer"><b>supabase.com</b></a>.</span>
            <span><b>2.</b> Em <b>SQL Editor</b>, cole o conteúdo do <a href={SQL_URL} target="_blank" rel="noreferrer">arquivo flick.sql</a> (copie tudo) e clique em <b>Run</b>.</span>
            <span><b>3.</b> Em <b>Authentication → Sign In / Providers → Email</b>, desligue <b>"Confirm email"</b>.</span>
            <span><b>4.</b> Em <b>Project Settings → API Keys</b>, copie o endereço e a chave <b>pública</b> ("publishable" ou "anon") e cole abaixo.</span>
            <button className="link-btn small muted" style={{ alignSelf: 'flex-start' }} onClick={() => { setFresh(false); setMsg(null) }}>‹ voltar: já tenho um código</button>
          </div>
        )}

        {(cur || fresh) && (<>
        <label className="field"><L>endereço do projeto (Project URL)</L>
          <span className="input"><Icon name="link" /><input value={url} onChange={(e) => paste(e.target.value, setUrl)} placeholder="https://abcdefgh.supabase.co" autoComplete="off" spellCheck={false} /></span></label>
        <label className="field"><L>chave pública (publishable ou anon)</L>
          <span className="input"><input value={key} onChange={(e) => paste(e.target.value, setKey)} placeholder="sb_publishable_..." autoComplete="off" spellCheck={false} /></span></label>
        <span className="small muted">Nunca cole a chave <b>secreta</b> ("secret" ou "service_role"): o Flick recusa.</span>
        {msg && <span className={'small ' + (msg.ok ? 'green' : 'error')}>{msg.text}</span>}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" disabled={busy || !url.trim() || !key.trim()} onClick={() => void connect()}>{busy ? 'testando...' : cur ? 'salvar' : 'testar e conectar'}</button>
          {cur && <button className="btn ghost" onClick={() => void copyCode()}><Icon name="link" cell={1.5} />{copied ? 'copiado!' : 'copiar código para outro aparelho'}</button>}
          {cur && <button className="btn ghost" onClick={disconnect}>usar só este aparelho</button>}
        </div>
        </>)}
      </div>
    </div>
  )
}
