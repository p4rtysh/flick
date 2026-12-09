import { describe, expect, it } from 'vitest'
import { applyRules, canEndSeries, diffForSeries, pastSeriesEnd, planSeriesEdit, seriesEnd, seriesKey, withSeriesEnd } from './series'
import { DEFAULT_SETTINGS, type Item } from './types'

const mk = (day: number, p: Partial<Item> = {}): Item => ({
  id: `u${day}`, source: 'gcal', external_id: `abc@google.com|2026-12-${String(day).padStart(2, '0')}T19:30:00`, title: '+unidos', subtitle: null,
  type: 'evento', due_at: new Date(2026, 11, day, 19, 30).toISOString(), duration_min: 120, status: 'pendente', priority: 2, link: null, notes: null,
  needs_confirmation: false, completed_at: null, created_at: '', account: 'a@gmail.com', missed_reason: null, justification: null, ...p,
})

describe('séries', () => {
  const items = [mk(1), mk(8), mk(15), mk(22)]
  it('mesmo UID da Agenda = mesma série', () => expect(seriesKey(items[0])).toBe(seriesKey(items[3])))
  it('virar aula para todos', () => {
    const patch = diffForSeries(items[1], { type: 'aula' })
    const { targets, rules } = planSeriesEdit(items, items[1], patch, 'todos', DEFAULT_SETTINGS)
    expect(targets).toHaveLength(4)
    // a próxima repetição que vier da Agenda já chega como aula
    expect(applyRules(mk(29), rules).type).toBe('aula')
  })
  it('de agora em diante não mexe nas anteriores', () => {
    const patch = diffForSeries(items[1], { due_at: new Date(2026, 11, 8, 20, 0).toISOString() })
    expect(patch).toEqual({ startMin: 20 * 60 })
    const { targets, rules } = planSeriesEdit(items, items[1], patch, 'futuros', DEFAULT_SETTINGS)
    expect(targets.map((t) => t.id)).toEqual(['u8', 'u15', 'u22'])
    expect(new Date(applyRules(mk(1), rules).due_at).getHours()).toBe(19)
    expect(new Date(applyRules(mk(29), rules).due_at).getHours()).toBe(20)
  })
  it('só este: a sincronização não desfaz', () => {
    const patch = diffForSeries(items[2], { title: 'inglês' })
    const { rules } = planSeriesEdit(items, items[2], patch, 'este', DEFAULT_SETTINGS)
    expect(applyRules(mk(15), rules).title).toBe('inglês')
    expect(applyRules(mk(22), rules).title).toBe('+unidos')
  })
})

describe('"termina em" de séries da Agenda', () => {
  const aula = (iso: string) => ({ source: 'gcal' as const, external_id: `uid-unidos|${iso}`, title: 'Aula +unidos', due_at: new Date(iso).toISOString() })
  const ends = withSeriesEnd(undefined, aula('2026-12-01T19:00:00'), '2026-12-15')

  it('só vale para séries da Agenda', () => {
    expect(canEndSeries(aula('2026-12-01T19:00:00'))).toBe(true)
    expect(canEndSeries({ source: 'manual', external_id: 'rep:abc|2026-12-01', title: 'x', due_at: '2026-12-01T10:00:00Z' })).toBe(false)
  })
  it('esconde só as repetições depois do último dia (o próprio dia fica)', () => {
    expect(pastSeriesEnd(aula('2026-12-15T19:00:00'), ends)).toBe(false)
    expect(pastSeriesEnd(aula('2026-12-22T19:00:00'), ends)).toBe(true)
    expect(pastSeriesEnd(aula('2026-12-08T19:00:00'), ends)).toBe(false)
  })
  it('não mexe em outras séries e dá pra tirar o fim', () => {
    const outra = { ...aula('2026-12-22T19:00:00'), external_id: 'outra|2026-12-22' }
    expect(pastSeriesEnd(outra, ends)).toBe(false)
    expect(withSeriesEnd(ends, aula('2026-12-01T19:00:00'), null)).toEqual({})
    expect(seriesEnd(aula('2026-12-01T19:00:00'), ends)).toBe('2026-12-15')
  })
})
