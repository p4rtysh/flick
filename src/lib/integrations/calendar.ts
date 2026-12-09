import ICAL from 'ical.js'
import type { ExternalItem } from '../types'
import { http } from './http'
import type { GoogleAccount } from './google'

export const CAL_WINDOW_DAYS = 45

/** Transforma um arquivo .ics em eventos dentro da janela (expande repetições, respeita fuso e exceções). */
export function parseIcs(text: string, account: string | null, from: Date, to: Date): ExternalItem[] {
  const root = new ICAL.Component(ICAL.parse(text))
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz)
  const calName = String(root.getFirstPropertyValue('x-wr-calname') ?? '')
  const vevents = root.getAllSubcomponents('vevent')
  const masters = new Map<string, ICAL.Event>()
  const exceptions: ICAL.Event[] = []
  for (const v of vevents) {
    const ev = new ICAL.Event(v)
    if (ev.isRecurrenceException()) exceptions.push(ev); else masters.set(ev.uid, ev)
  }
  for (const ex of exceptions) masters.get(ex.uid)?.relateException(ex)

  const out: ExternalItem[] = []
  const push = (ev: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const status = String(ev.component.getFirstPropertyValue('status') ?? '').toUpperCase()
    if (status === 'CANCELLED') return
    const allDay = start.isDate
    const s = allDay ? new Date(start.year, start.month - 1, start.day, 8, 0) : start.toJSDate()
    const e = allDay ? new Date(s.getTime() + 60 * 60_000) : end.toJSDate()
    if (s > to || e < from) return
    const loc = ev.location?.trim()
    const desc = ev.description ?? ''
    const meet = desc.match(/https:\/\/meet\.google\.com\/[a-z-]+/i)?.[0] ?? null
    out.push({
      source: 'gcal', external_id: `${ev.uid}|${start.toString()}`, account,
      title: ev.summary?.trim() || '(sem título)', type: 'evento', priority: 3, due_at: s.toISOString(),
      duration_min: Math.max(15, Math.round((e.getTime() - s.getTime()) / 60_000)),
      subtitle: allDay ? 'dia inteiro' : meet ? 'Google Meet' : loc || calName || null,
      link: meet, needs_confirmation: false,
    })
  }
  const until = ICAL.Time.fromJSDate(to, true)
  for (const ev of masters.values()) {
    if (!ev.isRecurring()) { push(ev, ev.startDate, ev.endDate); continue }
    const it = ev.iterator()
    let next: ICAL.Time | null
    let guard = 0
    while ((next = it.next()) && next.compare(until) <= 0 && guard++ < 2000) {
      const occ = ev.getOccurrenceDetails(next)
      push(occ.item, occ.startDate, occ.endDate)
    }
  }
  return out
}

/** Eventos dos próximos 45 dias de todas as agendas (links iCal) da conta. */
export async function syncCalendar(acc: GoogleAccount): Promise<ExternalItem[]> {
  const from = new Date(Date.now() - 86_400_000), to = new Date(Date.now() + CAL_WINDOW_DAYS * 86_400_000)
  const out: ExternalItem[] = []
  for (const url of acc.icalUrls) {
    const res = await http(url.trim())
    if (res.status === 404) throw new Error('link da agenda não encontrado (foi redefinido?)')
    if (!res.ok) throw new Error(`agenda: erro ${res.status}`)
    out.push(...parseIcs(await res.text(), acc.email, from, to))
  }
  return out
}
