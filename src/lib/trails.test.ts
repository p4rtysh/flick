import { describe, expect, it } from 'vitest'
import { guessKind, newTrail, topicsFromText, trailProgress } from './trails'
import type { Item } from './types'

describe('trilhas', () => {
  it('cola uma lista e vira tópicos', () => {
    const t = topicsFromText('Spring Boot\n- JPA\n2) Segurança\n\n• Testes')
    expect(t.map((x) => x.title)).toEqual(['Spring Boot', 'JPA', 'Segurança', 'Testes'])
  })
  it('tópico ligado a um flick feito conta como concluído', () => {
    const tr = { ...newTrail('livre', 'Java'), topics: [{ id: 'a', title: 'JPA', done: false, itemId: 'x' }, { id: 'b', title: 'Testes', done: false }] }
    const items = [{ id: 'x', status: 'feito' } as Item]
    const p = trailProgress(tr, items)
    expect(p.done).toBe(1)
    expect(p.next?.title).toBe('Testes')
    expect(p.pct).toBe(50)
  })
  it('adivinha o tipo do material', () => {
    expect(guessKind('https://youtu.be/abc')).toBe('video')
    expect(guessKind('https://www.udemy.com/course/java')).toBe('curso')
    expect(guessKind('https://docs.spring.io/spring-boot')).toBe('doc')
  })
})
