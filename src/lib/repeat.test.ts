import { describe, expect, it } from 'vitest'
import { expand, occurrences } from './repeat'
import { seriesKey } from './series'
import { autoType } from './types'

describe('repetição', () => {
  const start = new Date(2026, 7, 20, 19, 0) // qui, 20/08/2026 19h
  it('aula de java: terças e quintas, de 20/08 até 10/12', () => {
    const d = occurrences(start, { freq: 'semana', weekdays: [2, 4], until: '2026-12-10' })
    expect(d.every((x) => [2, 4].includes(x.getDay()) && x.getHours() === 19)).toBe(true)
    expect(d[0].getDate()).toBe(20)
    expect(d.at(-1)!.getMonth()).toBe(11)
    expect(d.at(-1)!.getDate()).toBe(10)
    expect(d.length).toBe(33)
  })
  it('todo mês no dia 31 cai no último dia dos meses curtos', () => {
    const d = occurrences(new Date(2027, 0, 31, 9), { freq: 'mes', weekdays: [], until: '2027-04-30' })
    expect(d.map((x) => x.getDate())).toEqual([31, 28, 31, 30])
  })
  it('todas as ocorrências são da mesma série', () => {
    const list = expand({ title: 'Java', type: 'aula', due_at: '', duration_min: 120, priority: 2 }, start, { freq: 'semana', weekdays: [2, 4], until: '2026-09-10' })
    const keys = new Set(list.map((i) => seriesKey({ ...i, external_id: i.external_id })))
    expect(keys.size).toBe(1)
  })
  it('evento que começa com "entrevista" vira entrevista', () => {
    expect(autoType('Entrevista com a Orbita', 'evento')).toBe('entrevista')
    expect(autoType('entrevista técnica', 'evento')).toBe('entrevista')
    expect(autoType('Preparar para a entrevista', 'evento')).toBe('evento')
    expect(autoType('Entrevista', 'atividade')).toBe('atividade')
  })
})
