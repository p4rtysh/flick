import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from './components/PixelIcon'
import { Pattern } from './components/Pattern'
import { isDemoItem, localStore, remoteStore } from './lib/store'
import type { Item, Settings } from './lib/types'

/** Na primeira vez que entra na conta, oferece levar os prazos do modo local para ela. */
export function MigrationGate({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `flick.migrated.${userId}`
  const [state, setState] = useState<'checking' | 'ask' | 'done'>(() => (localStorage.getItem(key) ? 'done' : 'checking'))
  const [items, setItems] = useState<Item[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [withDemo, setWithDemo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (state !== 'checking') return
    void (async () => {
      const hasLocal = !!localStorage.getItem('flick.items')
      const list = hasLocal ? await localStore.list(true) : []
      const real = list.filter((i) => !isDemoItem(i))
      if (!real.length) { localStorage.setItem(key, '1'); setState('done'); return }
      setItems(list); setSettings(await localStore.getSettings()); setState('ask')
    })()
  }, [state, key])

  if (state === 'done') return <>{children}</>
  if (state === 'checking') return null
  const demo = items.filter(isDemoItem).length
  const toMove = withDemo ? items : items.filter((i) => !isDemoItem(i))
  const finish = () => { localStorage.setItem(key, '1'); setState('done') }
  async function move() {
    setBusy(true); setErr(null)
    try { await remoteStore!.importAll(toMove, settings); finish() } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <>
      <Pattern />
      <div className="login">
        <div className="card pad col" style={{ width: 'min(440px, 100%)', gap: 14, padding: 24 }}>
          <span className="pixel" style={{ fontSize: 20 }}>LEVAR SEUS PRAZOS?</span>
          <span style={{ fontSize: 14 }}>Encontrei <b className="num">{items.length - demo}</b> prazo(s) salvos só neste aparelho. Quer levar para a sua conta? Assim eles aparecem no celular também.</span>
          {demo > 0 && (
            <label className="row" style={{ gap: 10, fontSize: 13 }}>
              <button className={'check' + (withDemo ? ' on' : '')} onClick={() => setWithDemo(!withDemo)} aria-label="incluir exemplos">{withDemo && <Icon name="check" cell={1.5} />}</button>
              levar também os {demo} prazos de exemplo
            </label>
          )}
          <span className="muted small">As regras, o tema e os outros ajustes vão junto. As contas do Gmail e do Notion continuam configuradas neste PC.</span>
          {err && <span className="error">{err}</span>}
          <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
            <button className="btn ghost" disabled={busy} onClick={finish}>começar do zero</button>
            <button className="btn" disabled={busy} onClick={move}><Icon name="check" />{busy ? 'levando...' : `levar ${toMove.length}`}</button>
          </div>
        </div>
      </div>
    </>
  )
}
