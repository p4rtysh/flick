import { describe, expect, it } from 'vitest'
import { outcomeOf, searchItems, summarize } from './search'
import type { Item } from './types'

const now = new Date(2026, 11, 8, 12)
const mk = (id: string, title: string, day: number, p: Partial<Item> = {}): Item => ({
  id, source: 'manual', external_id: null, title, subtitle: null, type: 'outro', due_at: new Date(2026, 11, day, 10).toISOString(), duration_min: 60,
  status: 'pendente', priority: 2, link: null, notes: null, needs_confirmation: false, completed_at: null, created_at: '', account: null,
  missed_reason: null, justification: null, ...p,
} as Item)

describe('busca', () => {
  const items = [
    mk('a', 'Ir ao Mercado', 1, { status: 'feito' }),
    mk('b', 'mercado da semana', 4, { status: 'perdido' }),
    mk('c', 'Mercado', 6),
    mk('d', 'Mercado', 15),
    mk('e', 'Farmácia', 3, { notes: 'passar no mercado depois' }),
    mk('f', 'Mercado', 2, { status: 'ignorado' }),
  ]
  it('acha sem acento e sem maiúscula, também nas anotações', () => {
    const hits = searchItems(items, 'MERCADO')
    expect(hits.map((h) => h.item.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(hits.find((h) => h.item.id === 'e')?.snippet).toContain('mercado')
    expect(searchItems(items, 'farmacia').map((h) => h.item.id)).toEqual(['e'])
  })
  it('todas as palavras precisam aparecer', () => {
    expect(searchItems(items, 'mercado semana').map((h) => h.item.id)).toEqual(['b'])
  })
  it('acha na minha nota', () => {
    expect(searchItems(items, 'cupom', { c: 'levar o cupom' }).map((h) => h.item.id)).toEqual(['c'])
  })
  it('resume', () => {
    const s = summarize(searchItems(items, 'mercado'), now)
    expect(s).toMatchObject({ total: 5, done: 1, missed: 1, late: 2, upcoming: 1 })
    expect(s.next?.id).toBe('d')
    expect(s.last?.id).toBe('c')
    expect(outcomeOf(items[2], now)).toBe('atrasado')
  })
})
