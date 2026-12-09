// Flick: widget para o iPhone (app Scriptable, grátis na App Store).
// Baixe em https://SEU-FLICK.vercel.app/widget.js
// Mostra os próximos prazos pendentes. Na primeira vez, pede o código do Flick
// (app → ajustes → conexões → Sincronização → ajustar → copiar código), o seu
// e-mail e a senha. Tudo fica no Keychain do iPhone (cofre do sistema), nunca neste arquivo.

// cada pessoa usa o próprio Supabase: vazio aqui = pergunta o código na primeira vez
let SUPABASE_URL = '__SUPABASE_URL__'
let SUPABASE_KEY = '__SUPABASE_ANON_KEY__'
const FLICK_URL = '__FLICK_URL__'

const KC = 'flick.widget.auth'
const KC_CACHE = 'flick.widget.cache'
const KC_CLOUD = 'flick.widget.cloud'

// ---------- qual Supabase (código "flick1:" copiado do app) ----------
function parseCode(raw) {
  const s = raw.trim()
  if (!s.startsWith('flick1:')) return null
  try { const j = JSON.parse(Data.fromBase64String(s.slice(7)).toRawString()); return j.u && j.k ? { url: j.u, key: j.k } : null } catch (e) { return null }
}
async function cloud() {
  if (SUPABASE_URL && !SUPABASE_URL.startsWith('__')) return true
  if (!Keychain.contains(KC_CLOUD)) {
    if (config.runsInWidget) return false
    const a = new Alert()
    a.title = 'Conectar o Flick'
    a.message = 'No app do Flick: ajustes → conexões → Sincronização → ajustar → copiar código. Cole aqui (começa com flick1:).'
    a.addTextField('flick1:...')
    a.addAction('conectar')
    a.addCancelAction('cancelar')
    if ((await a.present()) === -1) return false
    const c = parseCode(a.textFieldValue(0))
    if (!c) throw new Error('Esse não é o código do Flick. Ele começa com "flick1:".')
    Keychain.set(KC_CLOUD, JSON.stringify(c))
  }
  const c = JSON.parse(Keychain.get(KC_CLOUD))
  SUPABASE_URL = c.url; SUPABASE_KEY = c.key
  return true
}

// ---------- cores (tema claro / escuro do Flick) ----------
const C = {
  bg: Color.dynamic(new Color('#ffe6ef'), new Color('#1a1220')),
  card: Color.dynamic(new Color('#ffffff'), new Color('#2a1d33')),
  primary: Color.dynamic(new Color('#e8508a'), new Color('#ff7aae')),
  green: Color.dynamic(new Color('#3e9e4c'), new Color('#6bd17a')),
  text: Color.dynamic(new Color('#3a2230'), new Color('#f5e9f0')),
  muted: Color.dynamic(new Color('#9a7487'), new Color('#b49bb0')),
  late: Color.dynamic(new Color('#d64545'), new Color('#ff7a7a')),
}
const ICON = { prova: '✎', atividade: '❒', assessment: '✦', evento: '✿', entrevista: '☏', aula: '✐', aniversario: '🎂', outro: '•' }
const pixel = (size) => Font.boldMonospacedSystemFont(size)
const body = (size) => Font.systemFont(size)

// ---------- login ----------
async function auth(body) {
  const r = new Request(`${SUPABASE_URL}/auth/v1/token?grant_type=${body.refresh_token ? 'refresh_token' : 'password'}`)
  r.method = 'POST'
  r.headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }
  r.body = JSON.stringify(body)
  const j = await r.loadJSON()
  if (!j.access_token) throw new Error(j.error_description || j.msg || 'login falhou')
  return j
}

async function askLogin() {
  const a = new Alert()
  a.title = 'Entrar no Flick'
  a.message = 'Mesmo e-mail e senha do app. Ficam guardados no Keychain do iPhone.'
  a.addTextField('e-mail')
  a.addSecureTextField('senha')
  a.addAction('entrar')
  a.addCancelAction('cancelar')
  if ((await a.present()) === -1) return null
  const email = a.textFieldValue(0).trim(), password = a.textFieldValue(1)
  const j = await auth({ email, password })
  Keychain.set(KC, JSON.stringify({ email, password, refresh: j.refresh_token }))
  return j.access_token
}

async function token() {
  if (!(await cloud())) return null
  if (!Keychain.contains(KC)) return config.runsInWidget ? null : askLogin()
  const saved = JSON.parse(Keychain.get(KC))
  let j
  try { j = await auth({ refresh_token: saved.refresh }) } catch (e) { j = await auth({ email: saved.email, password: saved.password }) }
  saved.refresh = j.refresh_token
  Keychain.set(KC, JSON.stringify(saved))
  return j.access_token
}

// ---------- dados ----------
async function loadItems() {
  const t = await token()
  if (!t) return null
  const now = new Date()
  const until = new Date(now.getTime() + 30 * 864e5).toISOString()
  const q = `select=id,title,type,due_at,duration_min,needs_confirmation&status=eq.pendente&due_at=lte.${until}&order=due_at.asc&limit=40`
  const r = new Request(`${SUPABASE_URL}/rest/v1/items?${q}`)
  r.headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${t}` }
  const rows = await r.loadJSON()
  if (!Array.isArray(rows)) throw new Error(rows.message || 'erro ao ler os prazos')
  // eventos que já começaram saem da lista (igual ao app)
  const list = rows.filter((i) => !((i.type === 'evento' || i.type === 'entrevista' || i.type === 'aula') && new Date(i.due_at) < now && i.type !== 'aniversario'))
  Keychain.set(KC_CACHE, JSON.stringify(list))
  return list
}

// ---------- texto ----------
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
function hhmm(d) { return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` }
function dayKey(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
function when(iso, now = new Date()) {
  const d = new Date(iso)
  if (d < now) return { txt: 'atrasado', late: true }
  const diff = Math.round((dayKey(d) - dayKey(now)) / 864e5)
  if (diff === 0) return { txt: `hoje ${hhmm(d)}`, soon: true }
  if (diff === 1) return { txt: `amanhã ${hhmm(d)}`, soon: true }
  if (diff < 7) return { txt: `${WD[d.getDay()]} ${hhmm(d)}` }
  return { txt: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}` }
}
function dur(min) { return min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}` : `${min}min` }

// ---------- desenho ----------
async function catImage() {
  if (!FLICK_URL.startsWith('http')) return null
  try { return await new Request(`${FLICK_URL}/icon-192.png`).loadImage() } catch (e) { return null }
}

function header(w, items, cat) {
  const h = w.addStack()
  h.centerAlignContent()
  if (cat) { const im = h.addImage(cat); im.imageSize = new Size(18, 18); im.cornerRadius = 4; h.addSpacer(6) }
  const t = h.addText('FLICK'); t.font = pixel(13); t.textColor = C.primary
  h.addSpacer()
  const today = items.filter((i) => when(i.due_at).late || dayKey(new Date(i.due_at)) === dayKey(new Date())).length
  const c = h.addText(today ? `${today} p/ hoje` : 'hoje livre ✿'); c.font = pixel(10); c.textColor = today ? C.muted : C.green
}

function row(w, i, compact) {
  const s = w.addStack()
  s.backgroundColor = C.card
  s.cornerRadius = 6
  s.setPadding(5, 8, 5, 8)
  s.centerAlignContent()
  const ic = s.addText(ICON[i.type] || '•'); ic.font = body(11); ic.textColor = C.primary
  s.addSpacer(6)
  const t = s.addText(i.title); t.font = body(compact ? 11 : 12); t.textColor = C.text; t.lineLimit = 1
  s.addSpacer()
  const wn = when(i.due_at)
  const d = s.addText(compact ? wn.txt : `${wn.txt} · ${dur(i.duration_min)}`)
  d.font = pixel(10); d.textColor = wn.late ? C.late : wn.soon ? C.primary : C.muted
  d.lineLimit = 1
}

function small(w, items) {
  const next = items[0]
  if (!next) { const t = w.addText('nada pendente ✿'); t.font = pixel(13); t.textColor = C.green; return }
  const lb = w.addText('próximo'); lb.font = pixel(10); lb.textColor = C.muted
  w.addSpacer(2)
  const t = w.addText(next.title); t.font = body(14); t.textColor = C.text; t.lineLimit = 3
  w.addSpacer()
  const wn = when(next.due_at)
  const d = w.addText(wn.txt); d.font = pixel(14); d.textColor = wn.late ? C.late : C.primary
  const du = w.addText(`leva ~${dur(next.duration_min)}`); du.font = pixel(10); du.textColor = C.muted
  if (items.length > 1) { const m = w.addText(`+${items.length - 1} na fila`); m.font = pixel(9); m.textColor = C.muted }
}

async function build(items, err) {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.setPadding(12, 12, 12, 12)
  if (FLICK_URL.startsWith('http')) w.url = FLICK_URL
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3)
  const fam = config.widgetFamily || 'large'

  if (!items) {
    const t = w.addText('FLICK'); t.font = pixel(13); t.textColor = C.primary
    w.addSpacer()
    const m = w.addText(err || 'Abra o Scriptable e toque no script para entrar.'); m.font = body(11); m.textColor = C.muted
    return w
  }

  if (fam === 'small') { small(w, items); return w }

  header(w, items, await catImage())
  w.addSpacer(8)
  const max = fam === 'medium' ? 3 : 8
  if (!items.length) {
    w.addSpacer()
    const t = w.addText('nada pendente, aproveita ✿'); t.font = pixel(12); t.textColor = C.green; t.centerAlignText()
    w.addSpacer()
    return w
  }
  items.slice(0, max).forEach((i, n) => { if (n) w.addSpacer(4); row(w, i, fam === 'medium') })
  w.addSpacer()
  if (items.length > max) { const m = w.addText(`+${items.length - max} prazos depois`); m.font = pixel(9); m.textColor = C.muted }
  return w
}

// ---------- rodar ----------
let items = null, err = null
try { items = await loadItems() } catch (e) {
  err = String(e.message || e)
  if (Keychain.contains(KC_CACHE)) { items = JSON.parse(Keychain.get(KC_CACHE)); err = null } // sem internet: mostra o último
}

if (config.runsInWidget) {
  Script.setWidget(await build(items, err))
} else {
  if (err) {
    const a = new Alert(); a.title = 'Flick'; a.message = err
    a.addAction('ok'); a.addDestructiveAction('sair da conta')
    if ((await a.present()) === 1) { for (const k of [KC, KC_CACHE, KC_CLOUD]) if (Keychain.contains(k)) Keychain.remove(k) }
  }
  const w = await build(items, err)
  await w.presentLarge()
}
Script.complete()
