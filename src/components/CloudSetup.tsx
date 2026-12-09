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

  // colou o código de outro aparelho em qualquer campo? preenche os dois
  const paste = (v: string, set: (s: string) => void) => {
    const c = parseCloudCode(v)
    if (c) { setUrl(c.url); setKey(c.key); setMsg({ ok: true, text: 'Código reconhecido! Agora é só conectar.' }) } else set(v)
  }

  async function connect() {
    const problem = checkCloudInput(url, key)
    if (problem) { setMsg({ ok: false, text: problem }); return }
    setBusy(true); setMsg(null)
    const c = { url: normalizeUrl(url), key: key.trim() }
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

        {!cur && (
          <div className="notice" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="pixel" style={{ fontSize: 12 }}>PRIMEIRA VEZ? (UNS 5 MINUTOS)</span>
            <span><b>1.</b> Crie um projeto grátis em <b>supabase.com</b>.</span>
            <span><b>2.</b> Em <b>SQL Editor</b>, cole o conteúdo do <a href={SQL_URL} target="_blank" rel="noreferrer">arquivo flick.sql</a> (copie tudo) e clique em <b>Run</b>.</span>
            <span><b>3.</b> Em <b>Authentication → Sign In / Providers → Email</b>, desligue <b>"Confirm email"</b>.</span>
            <span><b>4.</b> Em <b>Project Settings → API Keys</b>, copie o endereço e a chave <b>pública</b> ("publishable" ou "anon") e cole abaixo.</span>
            <span className="small muted">Já conectou em outro aparelho? Lá, em Conexões → Sincronização, toque em "copiar código" e cole o código aqui em qualquer campo.</span>
          </div>
        )}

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
      </div>
    </div>
  )
}
