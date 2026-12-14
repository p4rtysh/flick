// Spotify pela Web API (para o celular). Precisa de Premium para pular/pausar.
// Login com PKCE (sem senha secreta no app). O refresh token fica nos ajustes da sua conta
// (protegido pelo Supabase), assim conectar em um lugar vale para o web app do iPhone também.
// O access token (curto, 1h) fica só no aparelho.

const AUTH = 'https://accounts.spotify.com'
const API = 'https://api.spotify.com/v1'
const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state'
const K_ACCESS = 'flick.spotify.access'
const K_PENDING = 'flick.spotify.pending'

export type SpotifyCfg = { clientId: string; refresh: string }
export type Track = { title: string; artist: string; album: string; playing: boolean; cover: string | null; app: string; key?: string }

export const redirectUri = () => `${location.origin}/`

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const rand = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)))

/** Vai para a tela de autorização do Spotify. */
export async function startConnect(clientId: string) {
  const verifier = rand(48)
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  // o verifier vai junto no "state": no iPhone o retorno pode abrir no Safari, que não vê o armazenamento do web app
  const state = `${rand(8)}.${verifier}.${clientId}`
  const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, state })
  location.assign(`${AUTH}/authorize?${q}`)
}

/** Ao abrir o Flick: se voltou do Spotify com ?code=, troca pelo token e guarda como "pendente". */
export async function finishConnectFromUrl(): Promise<boolean> {
  const p = new URLSearchParams(location.search)
  const code = p.get('code'), state = p.get('state'), err = p.get('error')
  if (!code && !err) return false
  history.replaceState(null, '', location.pathname) // limpa a URL
  if (err || !code || !state) { try { localStorage.setItem(K_PENDING, JSON.stringify({ error: err ?? 'cancelado' })) } catch { /* */ } return true }
  const [, verifier, clientId] = state.split('.')
  try {
    const r = await fetch(`${AUTH}/api/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier }),
    })
    const j = await r.json()
    if (!j.refresh_token) throw new Error(j.error_description || j.error || 'falhou')
    saveAccess(j.access_token, j.expires_in)
    localStorage.setItem(K_PENDING, JSON.stringify({ clientId, refresh: j.refresh_token }))
  } catch (e) {
    localStorage.setItem(K_PENDING, JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
  }
  return true
}

/** Resultado de uma conexão recém-feita (para o app salvar nos ajustes). */
export function takePending(): { cfg?: SpotifyCfg; error?: string } | null {
  try {
    const raw = localStorage.getItem(K_PENDING); if (!raw) return null
    localStorage.removeItem(K_PENDING)
    const j = JSON.parse(raw)
    return j.error ? { error: j.error } : { cfg: { clientId: j.clientId, refresh: j.refresh } }
  } catch { return null }
}

function saveAccess(token: string, expiresIn: number) {
  try { localStorage.setItem(K_ACCESS, JSON.stringify({ token, until: Date.now() + (expiresIn - 60) * 1000 })) } catch { /* */ }
}
export function forgetAccess() { try { localStorage.removeItem(K_ACCESS) } catch { /* */ } }

/** Token válido; renova quando precisa. onRotate recebe o refresh token novo (o Spotify troca às vezes). */
export async function accessToken(cfg: SpotifyCfg, onRotate: (refresh: string) => void): Promise<string> {
  try {
    const a = JSON.parse(localStorage.getItem(K_ACCESS) || 'null')
    if (a && a.until > Date.now()) return a.token
  } catch { /* */ }
  const r = await fetch(`${AUTH}/api/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.clientId, grant_type: 'refresh_token', refresh_token: cfg.refresh }),
  })
  const j = await r.json()
  if (!j.access_token) throw new SpotifyAuthError(j.error_description || j.error || 'Spotify desconectado')
  saveAccess(j.access_token, j.expires_in)
  if (j.refresh_token && j.refresh_token !== cfg.refresh) onRotate(j.refresh_token)
  return j.access_token
}
export class SpotifyAuthError extends Error {}

export async function currentTrack(token: string): Promise<Track | null> {
  const r = await fetch(`${API}/me/player/currently-playing?additional_types=episode`, { headers: { Authorization: `Bearer ${token}` } })
  if (r.status === 204 || r.status === 202) return null
  if (r.status === 401) { forgetAccess(); throw new SpotifyAuthError('token expirado') }
  if (!r.ok) return null
  const j = await r.json()
  const it = j.item
  if (!it) return null
  const imgs: { url: string; width: number }[] = it.album?.images ?? it.images ?? []
  const img = [...imgs].sort((a, b) => a.width - b.width).find((i) => i.width >= 64) ?? imgs[0]
  return {
    title: it.name, artist: (it.artists ?? []).map((a: { name: string }) => a.name).join(', ') || it.show?.name || '',
    album: it.album?.name ?? '', playing: !!j.is_playing, cover: img?.url ?? null, app: j.device?.name ?? 'Spotify',
  }
}

export async function control(token: string, action: 'prev' | 'toggle' | 'next', playing: boolean) {
  const [method, path] = action === 'next' ? ['POST', 'next'] : action === 'prev' ? ['POST', 'previous'] : playing ? ['PUT', 'pause'] : ['PUT', 'play']
  const r = await fetch(`${API}/me/player/${path}`, { method, headers: { Authorization: `Bearer ${token}` } })
  if (r.status === 404) throw new Error('Abra o Spotify em algum aparelho e dê play primeiro.')
  if (r.status === 403) throw new Error('O Spotify recusou (precisa de Premium).')
}
