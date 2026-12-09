import { useState } from 'react'
import { Icon } from '../components/PixelIcon'
import { ChipEditor, Toggle, useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { PRIORITY_LABEL, TYPE_LABEL, type CustomRule, type ItemType, type Priority } from '../lib/types'
import { loadAccounts } from '../lib/integrations/google'
import { accountLabel } from '../lib/integrations/sync'
import { isTauri } from '../lib/platform'

export function Rules() {
  const { settings, saveSettings, reanalyzeMail, syncing } = useApp()
  const desk = useIsDesktop()
  const d = settings.detector
  const setD = (p: Partial<typeof d>) => saveSettings((s) => ({ detector: { ...s.detector, ...p } }))
  // sempre em cima da lista mais recente (outro aparelho pode ter criado regras)
  const setRules = (f: (rules: CustomRule[]) => CustomRule[]) => saveSettings((s) => ({ rules: f(s.rules) }))
  const [adding, setAdding] = useState(false)

  const detector = (
    <div className="card pad col" style={{ gap: 14 }}>
      <div className="row" style={{ gap: 10 }}>
        <span className="icon-box"><Icon name="briefcase" /></span>
        <div className="grow col" style={{ gap: 2 }}><span className="pixel" style={{ fontSize: 15 }}>DETECTOR DE VAGAS</span><span className="muted small">e-mails de empresas e plataformas viram prazos</span></div>
        <Toggle on={d.on} onChange={(on) => setD({ on })} label="detector de vagas" />
      </div>
      <Group label="palavras-chave"><ChipEditor values={d.keywords} onChange={(keywords) => setD({ keywords })} /></Group>
      <Group label="plataformas"><ChipEditor values={d.platforms} onChange={(platforms) => setD({ platforms })} /></Group>
      <Group label="ignorar"><ChipEditor values={d.ignore} onChange={(ignore) => setD({ ignore })} tone="bad" /></Group>
    </div>
  )

  const mine = (
    <div className="col" style={{ gap: 12 }}>
      <div className="row between"><span className="pixel" style={{ fontSize: 16 }}>minhas regras</span>
        <button className="row primary pixel" style={{ background: 'none', border: 0, gap: 4, fontSize: 13 }} onClick={() => setAdding(true)}><Icon name="plus" cell={1.5} />nova regra</button></div>
      {adding && <RuleForm onCancel={() => setAdding(false)} onSave={(r) => { setRules((rs) => [...rs, r]); setAdding(false) }} />}
      {settings.rules.map((r) => (
        <div key={r.id} className="card row" style={{ padding: '12px 14px', gap: 10 }}>
          <div className="grow col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 600 }}>{r.name}</span>
            <span className="muted small">{r.field === 'from' ? 'remetente' : 'assunto'} contém "{r.contains}"{r.account ? ` · só em ${accountLabel(r.account) ?? "uma conta não conectada"}` : ''}</span>
            <div className="row" style={{ gap: 6 }}><span className="chip sm soft">{TYPE_LABEL[r.type]}</span><span className="chip sm soft">{PRIORITY_LABEL[r.priority]}</span></div>
          </div>
          <button className="icon-btn" style={{ border: 0, color: 'var(--muted)' }} aria-label="apagar regra" onClick={() => setRules((rs) => rs.filter((x) => x.id !== r.id))}><Icon name="trash" cell={1.5} /></button>
          <Toggle on={r.on} onChange={(on) => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, on } : x)))} label={`regra ${r.name}`} />
        </div>
      ))}
      {isTauri && loadAccounts().some((a) => a.gmail) && (
        <div className="card row" style={{ padding: '12px 14px', gap: 10 }}>
          <div className="grow col" style={{ gap: 2 }}><span style={{ fontWeight: 600 }}>Reanalisar e-mails</span>
            <span className="muted small">passa os últimos 14 dias de novo pelas regras atuais (não duplica nada)</span></div>
          <button className="btn ghost sm" disabled={syncing} onClick={() => reanalyzeMail()}><Icon name="mail" cell={1.5} />{syncing ? 'analisando...' : 'reanalisar'}</button>
        </div>
      )}
    </div>
  )

  return desk ? (
    <div className="desk-scroll">
      <div className="col" style={{ gap: 2 }}><h1 className="page-title">REGRAS</h1><span className="muted">o que vira prazo a partir do seu Gmail</span></div>
      <div className="two-col">{detector}{mine}</div>
    </div>
  ) : (
    <div className="page">
      <div className="col" style={{ gap: 2 }}><h1 className="page-title">REGRAS</h1><span className="muted" style={{ fontSize: 13 }}>o que vira prazo a partir do seu Gmail</span></div>
      {detector}{mine}
    </div>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="col" style={{ gap: 6 }}><span className="label" style={{ fontSize: 11 }}>{label}</span>{children}</div>
}

function RuleForm({ onSave, onCancel }: { onSave: (r: CustomRule) => void; onCancel: () => void }) {
  const [r, setR] = useState<CustomRule>({ id: crypto.randomUUID(), name: '', field: 'from', contains: '', type: 'atividade', priority: 2, on: true })
  const set = (p: Partial<CustomRule>) => setR({ ...r, ...p })
  return (
    <div className="card pad col" style={{ gap: 10 }}>
      <span className="input"><input placeholder="nome da regra (ex.: Faculdade)" value={r.name} onChange={(e) => set({ name: e.target.value })} /></span>
      <div className="row">
        <span className="input" style={{ width: 140 }}><select value={r.field} onChange={(e) => set({ field: e.target.value as CustomRule['field'] })}><option value="from">remetente</option><option value="subject">assunto</option></select></span>
        <span className="input grow"><input placeholder="contém..." value={r.contains} onChange={(e) => set({ contains: e.target.value })} /></span>
      </div>
      <div className="row">
        <span className="input grow"><select value={r.type} onChange={(e) => set({ type: e.target.value as ItemType })}>{(Object.keys(TYPE_LABEL) as ItemType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></span>
        <span className="input grow"><select value={r.priority} onChange={(e) => set({ priority: Number(e.target.value) as Priority })}><option value={1}>alta</option><option value={2}>média</option><option value={3}>baixa</option></select></span>
      </div>
      {loadAccounts().length > 1 && (
        <span className="input"><select value={r.account ?? ''} onChange={(e) => set({ account: e.target.value || null })}>
          <option value="">vale para todas as contas</option>
          {loadAccounts().map((a) => <option key={a.email} value={a.email}>só em {a.label}</option>)}
        </select></span>
      )}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost sm" onClick={onCancel}>cancelar</button>
        <button className="btn sm" disabled={!r.name.trim() || !r.contains.trim()} onClick={() => onSave({ ...r, name: r.name.trim(), contains: r.contains.trim() })}>salvar</button>
      </div>
    </div>
  )
}
