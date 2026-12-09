import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AppProvider } from './lib/AppContext'
import { forgetAccountOnDevice, localStore, remoteStore, supabase } from './lib/store'
import { Shell } from './Shell'
import { Login } from './Login'
import { MigrationGate } from './MigrationGate'
import { CloudSleep } from './components/CloudSleep'

type Mode = 'local' | 'cloud'
const K_MODE = 'flick.mode'
const readMode = (): Mode => {
  if (!supabase) return 'local'
  try { return (localStorage.getItem(K_MODE) as Mode) || 'cloud' } catch { return 'cloud' }
}

export default function App() {
  const [mode, setModeState] = useState<Mode>(readMode)
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(mode === 'local')
  const setMode = (m: Mode) => { try { localStorage.setItem(K_MODE, m) } catch { /* */ } setModeState(m) }

  useEffect(() => {
    if (mode !== 'cloud' || !supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [mode])

  if (!ready) return null
  if (mode === 'local' || !remoteStore) {
    // ao sair do modo local, a conta volta a oferecer "levar seus prazos" (importar de novo não duplica: mesmo id)
    const toCloud = () => { try { Object.keys(localStorage).filter((k) => k.startsWith('flick.migrated.')).forEach((k) => localStorage.removeItem(k)) } catch { /* */ } setMode('cloud') }
    return <AppProvider store={localStore} owner="local" onSignOut={supabase ? toCloud : undefined}><Shell /></AppProvider>
  }
  if (!session) return <><Login onLocal={() => setMode('local')} /><CloudSleep /></>
  return (
    <>
    <CloudSleep />
    <MigrationGate userId={session.user.id}>
      <AppProvider key={session.user.id} store={remoteStore} owner={session.user.id} onSignOut={() => { forgetAccountOnDevice(); void supabase?.auth.signOut() }}>
        <Shell />
      </AppProvider>
    </MigrationGate>
    </>
  )
}
