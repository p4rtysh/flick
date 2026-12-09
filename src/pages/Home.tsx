import { useMemo, useState } from 'react'
import { Icon } from '../components/PixelIcon'
import { Section, StreakBadge, WeekCard, useIsDesktop } from '../components/ui'
import { useApp } from '../lib/AppContext'
import { bucketOf, fmtLongToday, greeting, sameDay } from '../lib/logic'
import { Detail } from './Detail'
import { Cat } from '../components/Cat'
import { NowPlaying } from '../components/NowPlaying'

export function Home() {
  const { items, now, selectedId, settings } = useApp()
  const desk = useIsDesktop()
  const [q, setQ] = useState('')

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = items.filter((i) => i.status !== 'ignorado' && (!term || i.title.toLowerCase().includes(term)))
    const pending = list.filter((i) => i.status === 'pendente').sort((a, b) => a.due_at.localeCompare(b.due_at))
    const g = { passado: [], atrasados: [], hoje: [], amanha: [], semana: [], depois: [] } as Record<ReturnType<typeof bucketOf>, typeof pending>
    for (const i of pending) g[bucketOf(i, now)].push(i)
    // "para hoje" mostra o dia inteiro até 23h59: o que falta, o que já passou e o que você já marcou
    const isToday = (i: (typeof list)[number]) => sameDay(new Date(i.due_at), now)
    g.hoje = list.filter((i) => isToday(i)).sort((a, b) => a.due_at.localeCompare(b.due_at))
    const perdidos = list.filter((i) => i.status === 'perdido' && !isToday(i)).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')).slice(0, 10)
    const feitos = list.filter((i) => i.status === 'feito' && !isToday(i)).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')).slice(0, 10)
    const { passado: _passado, ...visible } = g // eventos que já aconteceram saem da home (continuam no calendário)
    void _passado
    return { ...visible, feitos, perdidos }
  }, [items, now, q])

  const firstPending = groups.atrasados[0] ?? groups.hoje[0] ?? groups.amanha[0] ?? groups.semana[0]
  // null = nada escolhido ainda: mostra o primeiro pendente. '' = a pessoa fechou o painel: fica vazio.
  const panelItem = selectedId === '' ? undefined : items.find((i) => i.id === selectedId) ?? firstPending
  const empty = !Object.values(groups).some((g) => g.length)

  const list = (
    <>
      <header className="row between">
        <div className="col" style={{ gap: 2 }}>
          <div className="row"><h1 className="pixel" style={{ fontSize: desk ? 26 : 24, margin: 0 }}>{greeting(now)}{settings.displayName ? `, ${settings.displayName}` : ''}!</h1><Icon name="heart" className="primary" /></div>
          <span className="muted" style={{ fontSize: desk ? 14 : 13 }}>{fmtLongToday(now)}</span>
        </div>
        {desk ? <SearchBox q={q} setQ={setQ} width={240} /> : <StreakBadge />}
      </header>
      {!desk && <SearchBox q={q} setQ={setQ} />}
      <WeekCard />
      {!desk && <NowPlaying compact />}
      <Section title="atrasados" items={groups.atrasados} color="var(--late)" selectedId={desk ? panelItem?.id : null} />
      <Section title="para hoje" items={groups.hoje} selectedId={desk ? panelItem?.id : null} always emptyText="nada pra hoje. respira ✿" />
      <Section title="para amanhã" items={groups.amanha} defaultOpen={desk} selectedId={desk ? panelItem?.id : null} />
      <Section title="próximos 7 dias" items={groups.semana} defaultOpen={false} selectedId={desk ? panelItem?.id : null} />
      <Section title="depois" items={groups.depois} defaultOpen={false} selectedId={desk ? panelItem?.id : null} />
      <Section title="não consegui" items={groups.perdidos} defaultOpen={false} color="var(--muted)" selectedId={desk ? panelItem?.id : null} />
      <Section title="feitos" items={groups.feitos} defaultOpen={false} color="var(--green)" selectedId={desk ? panelItem?.id : null} />
      {empty && <div className="empty col" style={{ alignItems: 'center', gap: 10 }}>{!q && <Cat cell={2.5} className="cat-hop" />}<span className="pixel">{q ? 'nada encontrado' : 'nenhum prazo por aqui. aproveite! ✿'}</span></div>}
    </>
  )

  if (!desk) return <div className="page">{list}</div>
  return (
    <>
      <div className="desk-scroll">{list}</div>
      <aside key={panelItem?.id ?? 'vazio'} className="desk-panel panel-anim">{panelItem ? <Detail item={panelItem} panel /> : <div className="empty col" style={{ alignItems: 'center', gap: 10 }}><span className="cat-backdrop"><Cat variant="head" cell={3} /></span><span className="pixel">selecione um prazo</span></div>}</aside>
    </>
  )
}

function SearchBox({ q, setQ, width }: { q: string; setQ: (v: string) => void; width?: number }) {
  return (
    <label className="input" style={{ width, boxShadow: 'none' }}>
      <Icon name="search" />
      <input placeholder="pesquisar prazo..." value={q} onChange={(e) => setQ(e.target.value)} />
    </label>
  )
}
