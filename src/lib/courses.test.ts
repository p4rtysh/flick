import { describe, expect, it } from 'vitest'
import { courseOf, DEFAULT_COURSES, stageOf } from './courses'
import { weekLoad } from './logic'
import type { Item } from './types'

const mk = (p: Partial<Item>): Item => ({
  id: Math.random().toString(), source: 'manual', external_id: null, title: 'x', subtitle: null, type: 'atividade',
  due_at: new Date(2026, 11, 10, 23, 59).toISOString(), duration_min: 120, status: 'pendente', priority: 2, link: null, notes: null,
  needs_confirmation: false, completed_at: null, created_at: '2026-12-01T00:00:00Z', account: null, missed_reason: null, justification: null, ...p,
})

describe('cursos', () => {
  const c = [
    { id: 'faculdade', name: 'Faculdade', color: '', link: null, keywords: ['faculdade'], source: 'portal-da-faculdade', kind: 'curso' as const },
    { id: 'java', name: 'Java', color: '', link: null, keywords: ['java'], kind: 'curso' as const },
    { id: 'ingles', name: 'Inglês', color: '', link: null, keywords: ['ingles', 'english'], kind: 'curso' as const },
    ...DEFAULT_COURSES.filter((x) => x.id === 'livre'),
  ]
  it('conexão personalizada da faculdade é sempre faculdade', () => expect(courseOf(mk({ source: 'portal-da-faculdade', title: 'Trabalho de Algoritmos' }), c)?.id).toBe('faculdade'))
  it('por palavra do título', () => {
    expect(courseOf(mk({ title: 'Trabalho de Java' }), c)?.id).toBe('java')
    expect(courseOf(mk({ title: 'Aula de inglês', type: 'aula' }), c)?.id).toBe('ingles')
    expect(courseOf(mk({ title: 'Comprar pão' }), c)).toBeNull()
  })
  it('padrão para todos: só Faculdade e Por conta própria', () => expect(DEFAULT_COURSES.map((x) => x.id)).toEqual(['faculdade', 'livre']))
  it('curso escolhido na mão vence; "nenhum" tira do curso', () => {
    expect(courseOf(mk({ title: 'Trabalho de Java', course: 'livre' }), c)?.id).toBe('livre')
    expect(courseOf(mk({ title: 'Trabalho de Java', course: '' }), c)).toBeNull()
  })
  it('colunas do quadro', () => {
    expect(stageOf(mk({}))).toBe('afazer')
    expect(stageOf(mk({ planned_at: new Date().toISOString() }))).toBe('fazendo')
    expect(stageOf(mk({ status: 'feito', planned_at: new Date().toISOString() }))).toBe('entregue')
    const a = mk({})
    expect(stageOf(a, { [a.id]: new Date().toISOString() })).toBe('fazendo')
  })
  it('tarefa marcada conta na semana no dia em que vou fazer', () => {
    const now = new Date(2026, 11, 7, 10)
    const w = weekLoad([mk({ planned_at: new Date(2026, 11, 8, 19).toISOString() })], now)
    expect(w.days[1].taskHours).toBe(2) // terça (dia marcado)
    expect(w.days[3].taskHours).toBe(0) // quinta (entrega) não conta
  })
})
