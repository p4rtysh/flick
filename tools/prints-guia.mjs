// Tira os prints do guia (docs/img) com o Edge sem janela, pelo protocolo de depuração.
// uso: npm run build; npx vite preview --port 4174 --strictPort; depois: node tools/prints-guia.mjs docs/img
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = process.argv[2]
const BASE = 'http://localhost:4174/'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9333
const profile = mkdtempSync(join(tmpdir(), 'flick-prints-'))
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let targets
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break } catch { /* */ } await sleep(200) }
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0; const pending = new Map()
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const js = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log('erro js:', JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value }

await send('Page.enable'); await send('Runtime.enable')
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
async function device(kind) {
  if (kind === 'phone') { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setUserAgentOverride', { userAgent: ANDROID }) }
  else { await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 820, deviceScaleFactor: 1, mobile: false }); await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0' }) }
}
// fetch do Supabase de mentira: status escolhido por cena (200 = acordado, 540 = pausado)
let fakeScript
async function fakeSupabase(status) {
  if (fakeScript) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fakeScript })
  const r = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const f = window.fetch; window.fetch = (u, o) => String(u).includes('supabase.co') ? Promise.resolve(new Response('{}', { status: ${status} })) : f(u, o) })()` })
  fakeScript = r.result.identifier
}
async function fresh(ls = {}) {
  await send('Page.navigate', { url: BASE }); await sleep(1500)
  await js(`for (const r of (await navigator.serviceWorker?.getRegistrations?.()) ?? []) await r.unregister(); localStorage.clear(); sessionStorage.clear(); const ls = ${JSON.stringify(ls)}; for (const k in ls) localStorage.setItem(k, ls[k]); return 1`)
  await send('Page.reload', { ignoreCache: true }); await sleep(1800)
}
const click = (text) => js(`const b = [...document.querySelectorAll('button, a')].find((x) => x.textContent.trim().toLowerCase().includes(${JSON.stringify(text.toLowerCase())})); if (!b) return 'não achei ' + ${JSON.stringify(text)}; b.scrollIntoView({ block: 'center' }); b.click(); await new Promise((r) => setTimeout(r, 600)); return 'ok'`)
async function shot(name, clipSel) {
  await sleep(500)
  let clip
  if (clipSel) { const r = await js(`const e = document.querySelector(${JSON.stringify(clipSel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: b.width + 24, height: b.height + 24, scale: 1 }`); clip = r ?? undefined }
  const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) })
  writeFileSync(join(OUT, name), Buffer.from(r.result.data, 'base64')); console.log('print:', name)
}

const CLOUD = { 'flick.supabase': JSON.stringify({ url: 'https://seu-projeto.supabase.co', key: 'sb_publishable_exemplo1234567890' }) }
const theme = (t) => js(`document.querySelectorAll('[data-theme]').forEach((e) => { e.dataset.theme = ${JSON.stringify(t)} }); document.documentElement.dataset.theme = ${JSON.stringify(t)}; return 1`)
try {
  // 0) tela inicial com os prazos de exemplo (vai no README): PC no tema claro, celular no escuro
  await device('pc'); await fakeSupabase(200); await fresh(); await shot('inicio-pc.png')
  await device('phone'); await fresh(); await theme('escuro'); await shot('inicio-celular.png')
  // 1) PC: tela de conectar (primeiro: colar o código)
  await device('pc'); await fakeSupabase(200); await fresh()
  console.log(await click('ajustes')); console.log(await js(`const rows = [...document.querySelectorAll('*')].filter((e) => e.querySelector(':scope > * button, button') && /^Sincroniza/.test(e.innerText?.trim() ?? '') && e.querySelectorAll('button').length === 1); const row = rows.at(-1); if (!row) return 'sem linha'; const b = row.querySelector('button'); b.scrollIntoView({ block: 'center' }); b.click(); await new Promise((r) => setTimeout(r, 700)); return 'ok ' + b.textContent`))
  await shot('conectar-codigo.png', '.modal')
  // 2) PC: primeira vez
  console.log(await click('primeira vez')); await shot('conectar-primeira-vez.png', '.modal')
  // 3) PC: copiar o código (Supabase já conectado; tela de entrar → trocar o Supabase)
  await fresh(CLOUD); await shot('entrar.png', '.login .card')
  console.log(await click('trocar o supabase')); await shot('copiar-codigo.png', '.modal')
  // 4) aviso de Supabase pausado
  await fakeSupabase(540); await fresh(CLOUD); await shot('supabase-dormiu.png', '.cloud-sleep')
  // 5) celular Android: Ajustes → Instalar o Flick
  await fakeSupabase(200); await device('phone'); await fresh()
  console.log(await click('ajustes'))
  console.log(await js(`const t = [...document.querySelectorAll('*')].find((e) => e.childElementCount === 0 && e.textContent.trim() === 'Instalar o Flick'); if (!t) return 'sem linha de instalar'; t.scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 400)); return 'ok instalar'`))
  await shot('celular-instalar.png')
  // 6) celular: tela de conectar
  console.log(await js(`const rows = [...document.querySelectorAll('*')].filter((e) => e.querySelector(':scope > * button, button') && /^Sincroniza/.test(e.innerText?.trim() ?? '') && e.querySelectorAll('button').length === 1); const row = rows.at(-1); if (!row) return 'sem linha'; const b = row.querySelector('button'); b.scrollIntoView({ block: 'center' }); b.click(); await new Promise((r) => setTimeout(r, 700)); return 'ok ' + b.textContent`))
  await shot('celular-conectar.png')
} finally { ws.close(); edge.kill() }
