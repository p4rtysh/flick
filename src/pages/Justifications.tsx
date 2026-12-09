import { useMemo } from 'react'
import { Icon } from '../components/PixelIcon'
import { useIsDesktop } from '../components/ui'
import { Cat } from '../components/Cat'
import { useApp } from '../lib/AppContext'
import { fmtDate } from '../lib/logic'
import { MISSED_REASONS, TYPE_ICON, missedVerb, type MissedReason } from '../lib/types'

/** Aba "justificativas": tudo o que não deu certo, sem julgamento, para enxergar padrões. */
export function Justifications() {
  const { items, now, select, openMissed, reopen } = useApp()
  const desk = useIsDesktop()

  const missed = useMemo(() => items.filter((i) => i.status === 'perdido').sort((a, b) => b.due_at.localeCompare(a.due_at)), [items])
  const last30 = missed.filter((i) => now.getTime() - new Date(i.due_at).getTime() < 30 * 86_400_000).length
  const doneCount = items.filter((i) => i.status === 'feito').length
  const counts = useMemo(() => {
    const c = new Map<MissedReason, number>()
    for (const i of missed) if (i.missed_reason) c.set(i.missed_reason, (c.get(i.missed_reason) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1])
  }, [missed])
  const max = counts[0]?.[1] ?? 1
  const top = counts[0]?.[0]

  const stats = (
    <div className="col" style={{ gap: 14 }}>
      <div className="row" style={{ gap: 10 }}>
        <div className="card pad grow col" style={{ gap: 2 }}><span className="num" style={{ fontSize: 26 }}>{last30}</span><span className="muted small">nos últimos 30 dias</span></div>
        <div className="card pad grow col" style={{ gap: 2 }}>
          <span className="num green" style={{ fontSize: 26 }}>{doneCount + missed.length ? Math.round((doneCount / (doneCount + missed.length)) * 100) : 100}%</span>
          <span className="muted small">dos prazos fechados foram feitos</span>
        </div>
      </div>
      {counts.length > 0 && (
        <div className="card pad col" style={{ gap: 10 }}>
          <span className="pixel" style={{ fontSize: 14 }}>MOTIVOS</span>
          {counts.map(([r, n]) => (
            <div key={r} className="col" style={{ gap: 4 }}>
              <div className="row between"><span style={{ fontSize: 13 }}>{MISSED_REASONS[r].label}</span><span className="num muted" style={{ fontSize: 13 }}>{n}</span></div>
              <div style={{ display: 'flex', gap: 2 }}>
                {Array.from({ length: 10 }, (_, k) => <i key={k} style={{ flex: 1, height: 8, background: k < Math.max(1, Math.round((n / max) * 10)) ? 'var(--primary)' : 'var(--surface-2)' }} />)}
              </div>
            </div>
          ))}
          {top && MISSED_REASONS[top].tip && (
            <div className="notice" style={{ marginTop: 4 }}><span className="primary" style={{ display: 'flex', paddingTop: 1 }}><Icon name="sprout" cell={1.5} /></span>
              <span>O motivo mais comum é <b>{MISSED_REASONS[top].label}</b>. {MISSED_REASONS[top].tip}</span></div>
          )}
        </div>
      )}
    </div>
  )

  const list = (
    <div className="col stagger" style={{ gap: 10 }}>
      {missed.length === 0 && <div className="empty col" style={{ alignItems: 'center', gap: 10 }}><Cat cell={2.5} className="cat-hop" /><span className="pixel">nada por aqui. continue assim! ✿</span></div>}
      {missed.map((i, k) => (
        <div key={i.id} className="card col" style={{ padding: '12px 14px', gap: 8, '--i': Math.min(k, 8) } as React.CSSProperties}>
          <div className="row" style={{ gap: 10 }}>
            <span className="icon-box sm"><Icon name={TYPE_ICON[i.type]} cell={1.5} /></span>
            <button className="grow col" style={{ gap: 1, background: 'none', border: 0, padding: 0, textAlign: 'left', minWidth: 0 }} onClick={() => select(i.id)}>
              <span className="truncate" style={{ fontWeight: 600 }}>{i.title}</span>
              <span className="muted small">{missedVerb(i.type)} · {fmtDate(new Date(i.due_at))}</span>
            </button>
            {i.missed_reason && <span className="chip sm soft">{MISSED_REASONS[i.missed_reason].label}</span>}
          </div>
          <button style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', fontSize: 14, whiteSpace: 'pre-wrap', color: i.justification ? 'var(--text)' : 'var(--muted)', cursor: 'text' }}
            title="editar justificativa" onClick={() => openMissed({ item: i })}>
            {i.justification || 'sem justificativa, toque para escrever'}
          </button>
          <div className="row" style={{ gap: 14 }}>
            <button className="primary pixel" style={{ background: 'none', border: 0, padding: 0, fontSize: 12 }} onClick={() => openMissed({ item: i })}>editar</button>
            <button className="muted pixel" style={{ background: 'none', border: 0, padding: 0, fontSize: 12 }} onClick={() => reopen(i)}>desfazer</button>
          </div>
        </div>
      ))}
    </div>
  )

  const header = (
    <div className="col" style={{ gap: 2 }}>
      <h1 className="page-title">JUSTIFICATIVAS</h1>
      <span className="muted" style={{ fontSize: desk ? 14 : 13 }}>o que não deu certo, sem julgamento, só para aprender ✿</span>
    </div>
  )
  return desk
    ? <div className="desk-scroll">{header}<div className="two-col" style={{ gridTemplateColumns: '1fr 1.3fr' }}>{stats}{list}</div></div>
    : <div className="page">{header}{stats}{list}</div>
}
