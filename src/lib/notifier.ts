import { isEventType } from './types'
import type { Item, Settings } from './types'
import { durLabel, fmtTime, itemMeta, startBy, weekLoad, hoursLabel } from './logic'
import { notify } from './platform'

// Verifica a cada minuto se algum aviso deve sair. Guarda o que já foi enviado para não repetir.
const K_SENT = 'flick.sent'
const WINDOW = 6 * 60 * 60_000 // só avisa se o momento passou há menos de 6h

function sentSet(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(K_SENT) || '{}') } catch { return {} }
}
function markSent(key: string) {
  const s = sentSet(); s[key] = Date.now()
  const cutoff = Date.now() - 30 * 86_400_000 // limpa registros com mais de 30 dias
  for (const k of Object.keys(s)) if (s[k] < cutoff) delete s[k]
  try { localStorage.setItem(K_SENT, JSON.stringify(s)) } catch { /* */ }
}

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
function inQuiet(s: Settings, now: Date) {
  if (!s.quiet.on) return false
  const cur = now.getHours() * 60 + now.getMinutes(), a = toMin(s.quiet.from), b = toMin(s.quiet.to)
  return a <= b ? cur >= a && cur < b : cur >= a || cur < b
}

export function checkNotifications(items: Item[], s: Settings, now = new Date()) {
  if (!s.desktopNotify || inQuiet(s, now)) return
  const sent = sentSet()
  const fire = (key: string, at: number, title: string, body: string) => {
    if (sent[key] || now.getTime() < at || now.getTime() - at > WINDOW) return
    markSent(key); void notify(title, body)
  }
  for (const i of items) {
    if (i.status !== 'pendente') continue
    const due = new Date(i.due_at).getTime()
    for (const lead of s.leadTimes[i.type] ?? []) {
      const at = lead === 0 ? new Date(i.created_at).getTime() : due - lead * 60_000
      fire(`${i.id}:${lead}`, at, i.title, itemMeta(i, now))
    }
    if (!isEventType(i.type) && i.planned_at) {
      // você marcou um horário no quadro: avisa na hora (e não manda o "hora de começar" automático)
      fire(`${i.id}:plan:${i.planned_at}`, new Date(i.planned_at).getTime(), `Hora de fazer: ${i.title}`, `Você marcou agora · leva cerca de ${durLabel(i.duration_min)} · entrega às ${fmtTime(new Date(due))}`)
    } else if (!isEventType(i.type)) {
      const sb = startBy(i).getTime()
      fire(`${i.id}:start`, sb, `Hora de começar: ${i.title}`, `Leva cerca de ${durLabel(i.duration_min)} · entrega às ${fmtTime(new Date(due))}`)
    }
  }
  if (s.dailySummary.on) {
    const [h, m] = s.dailySummary.time.split(':').map(Number)
    const at = new Date(now); at.setHours(h, m, 0, 0)
    const day = now.toISOString().slice(0, 10)
    const w = weekLoad(items, now)
    const todayCount = items.filter((i) => i.status === 'pendente' && new Date(i.due_at).toDateString() === now.toDateString()).length
    fire(`resumo:${day}`, at.getTime(), 'Seu dia', `${todayCount} prazo(s) hoje · ${hoursLabel(w.total)} de tarefas na semana`)
  }
}
