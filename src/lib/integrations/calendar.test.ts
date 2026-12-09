import { describe, expect, it } from 'vitest'
import { parseIcs } from './calendar'

// Formato igual ao "endereço secreto iCal" do Google Agenda
const ICS = `BEGIN:VCALENDAR
PRODID:-//Google Inc//Google Calendar 70.9054//EN
VERSION:2.0
CALSCALE:GREGORIAN
X-WR-CALNAME:Faculdade
X-WR-TIMEZONE:America/Sao_Paulo
BEGIN:VTIMEZONE
TZID:America/Sao_Paulo
X-LIC-LOCATION:America/Sao_Paulo
BEGIN:STANDARD
TZOFFSETFROM:-0300
TZOFFSETTO:-0300
TZNAME:-03
DTSTART:19700101T000000
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
DTSTART;TZID=America/Sao_Paulo:20261208T190000
DTEND;TZID=America/Sao_Paulo:20261208T210000
UID:aula-java@google.com
RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20261231T235959Z
EXDATE;TZID=America/Sao_Paulo:20261222T190000
SUMMARY:Aula de Java
LOCATION:Sala 12
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=America/Sao_Paulo:20261215T200000
DTEND;TZID=America/Sao_Paulo:20261215T220000
RECURRENCE-ID;TZID=America/Sao_Paulo:20261215T190000
UID:aula-java@google.com
SUMMARY:Aula de Java (reposição)
END:VEVENT
BEGIN:VEVENT
DTSTART:20261210T170000Z
DTEND:20261210T174500Z
UID:entrevista@google.com
SUMMARY:Entrevista Acme
DESCRIPTION:Participe: https://meet.google.com/abc-defg-hij
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261219
DTEND;VALUE=DATE:20261220
UID:formatura@google.com
SUMMARY:Formatura da Ana
END:VEVENT
BEGIN:VEVENT
DTSTART:20261211T120000Z
DTEND:20261211T130000Z
UID:cancelado@google.com
STATUS:CANCELLED
SUMMARY:Reunião cancelada
END:VEVENT
BEGIN:VEVENT
DTSTART:20260301T120000Z
DTEND:20260301T130000Z
UID:antigo@google.com
SUMMARY:Evento antigo
END:VEVENT
END:VCALENDAR`

const from = new Date('2026-12-04T00:00:00-03:00'), to = new Date('2027-01-20T00:00:00-03:00')
const evs = parseIcs(ICS, 'exemplo.um@gmail.com', from, to)
const local = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

describe('parseIcs', () => {
  it('expande a aula semanal, pula o feriado (EXDATE) e aplica a reposição', () => {
    const aulas = evs.filter((e) => e.title.startsWith('Aula de Java')).map((e) => `${local(e.due_at)} ${e.title}`)
    expect(aulas).toEqual(['08/12, 19:00 Aula de Java', '15/12, 20:00 Aula de Java (reposição)', '29/12, 19:00 Aula de Java'])
  })
  it('duração e local', () => {
    const a = evs.find((e) => e.title === 'Aula de Java')!
    expect(a.duration_min).toBe(120); expect(a.subtitle).toBe('Sala 12'); expect(a.account).toBe('exemplo.um@gmail.com')
  })
  it('evento em UTC vira horário de Brasília e acha o link do Meet', () => {
    const e = evs.find((x) => x.title === 'Entrevista Acme')!
    expect(local(e.due_at)).toBe('10/12, 14:00'); expect(e.duration_min).toBe(45); expect(e.link).toBe('https://meet.google.com/abc-defg-hij'); expect(e.subtitle).toBe('Google Meet')
  })
  it('dia inteiro', () => expect(evs.find((e) => e.title === 'Formatura da Ana')!.subtitle).toBe('dia inteiro'))
  it('ignora cancelados e fora da janela', () => {
    expect(evs.some((e) => e.title === 'Reunião cancelada')).toBe(false); expect(evs.some((e) => e.title === 'Evento antigo')).toBe(false)
  })
  it('ids diferentes para cada repetição', () => expect(new Set(evs.map((e) => e.external_id)).size).toBe(evs.length))
})
