import { useState } from 'react'
import { Icon } from './components/PixelIcon'
import { Pattern } from './components/Pattern'
import { Cat } from './components/Cat'
import { supabase } from './lib/store'
import { CloudSetup } from './components/CloudSetup'

/** Entrar com e-mail e senha (sem e-mail de confirmação: desligue "Confirm email" no Supabase). */
export function Login({ onLocal }: { onLocal: () => void }) {
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [cloudForm, setCloudForm] = useState(false)

  const traduz = (m: string) =>
    /invalid login credentials/i.test(m) ? 'E-mail ou senha incorretos.'
      : /already registered|already exists/i.test(m) ? 'Essa conta já existe. Use "entrar".'
      : /email not confirmed/i.test(m) ? 'O Supabase está pedindo confirmação por e-mail. Desligue "Confirm email" em Authentication → Sign In / Providers → Email.'
      : /signups not allowed|signup.*disabled/i.test(m) ? 'Criar conta está desligado no Supabase. Use "entrar".'
      : /password should be at least/i.test(m) ? 'A senha precisa ter pelo menos 6 caracteres.'
      : m

  async function submit() {
    if (!supabase) return
    setError(null); setInfo(null)
    if (mode === 'criar' && pass !== pass2) { setError('As senhas não são iguais.'); return }
    setBusy(true)
    const creds = { email: email.trim(), password: pass }
    const { data, error } = mode === 'entrar' ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds)
    setBusy(false)
    if (error) { setError(traduz(error.message)); return }
    if (mode === 'criar' && !data.session) setInfo('Conta criada, mas o Supabase ainda pede confirmação por e-mail. Desligue "Confirm email" e tente entrar.')
  }

  const valid = email.includes('@') && pass.length >= 6 && (mode === 'entrar' || pass2.length >= 6)
  return (
    <>
      <Pattern />
      <div className="login">
        <div className="card pad col" style={{ width: 'min(380px, 100%)', gap: 14, padding: 24 }}>
          <div className="col" style={{ alignItems: 'center', gap: 6 }}><span className="cat-backdrop"><Cat cell={3.5} className="cat-hop" title="gatinho do Flick" /></span><span className="pixel" style={{ fontSize: 28 }}>FLICK</span></div>
          <div className="row" style={{ gap: 6, justifyContent: 'center' }}>
            <button className={'chip' + (mode === 'entrar' ? ' on' : '')} onClick={() => { setMode('entrar'); setError(null) }}>entrar</button>
            <button className={'chip' + (mode === 'criar' ? ' on' : '')} onClick={() => { setMode('criar'); setError(null) }}>criar conta</button>
          </div>
          <span className="muted" style={{ textAlign: 'center', fontSize: 13 }}>{mode === 'entrar' ? 'Entre para sincronizar o computador e o celular.' : 'Crie sua conta uma vez só. Depois é só entrar.'}</span>
          <span className="input"><Icon name="mail" /><input type="email" autoComplete="email" placeholder="seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} /></span>
          <span className="input"><input type="password" autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} placeholder="senha (mín. 6 caracteres)" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && mode === 'entrar' && valid && submit()} /></span>
          {mode === 'criar' && <span className="input"><input type="password" autoComplete="new-password" placeholder="repita a senha" value={pass2} onChange={(e) => setPass2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valid && submit()} /></span>}
          <button className="btn block" disabled={busy || !valid} onClick={submit}>{busy ? 'um instante...' : mode === 'entrar' ? 'entrar' : 'criar conta'}</button>
          {error && <span className="error">{error}</span>}
          {info && <span className="warn small">{info}</span>}
          <button className="btn ghost sm" onClick={onLocal}>usar sem conta (só neste aparelho)</button>
          <button className="link-btn small muted" style={{ alignSelf: 'center' }} onClick={() => setCloudForm(true)}>trocar o Supabase deste aparelho</button>
        </div>
      </div>
      {cloudForm && <CloudSetup onClose={() => setCloudForm(false)} />}
    </>
  )
}
