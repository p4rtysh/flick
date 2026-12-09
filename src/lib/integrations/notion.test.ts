import { describe, expect, it } from 'vitest'
import { guessMapping, inferType, pageToItem, parseDatabaseId, type NotionProp } from './notion'

const props: NotionProp[] = [
  { id: 'a', name: 'Nome', type: 'title' },
  { id: 'b', name: 'Criado em', type: 'created_time' },
  { id: 'c', name: 'Data de entrega', type: 'date' },
  { id: 'd', name: 'Status', type: 'status', options: ['Não iniciado', 'Em andamento', 'Concluído'] },
  { id: 'e', name: 'Matéria', type: 'select', options: ['Estatística', 'Java'] },
]
const map = guessMapping(props)
const now = new Date(2026, 11, 5, 12)
const page = (o: { title?: string; date?: string | null; end?: string | null; status?: string; materia?: string }) => ({
  id: 'p1', url: 'https://notion.so/p1',
  properties: {
    Nome: { type: 'title', title: o.title === undefined ? [{ plain_text: 'Lista 3' }] : [{ plain_text: o.title }] },
    'Data de entrega': { type: 'date', date: o.date === null ? null : { start: o.date ?? '2026-12-10', end: o.end ?? null } },
    Status: { type: 'status', status: { name: o.status ?? 'Não iniciado' } },
    Matéria: { type: 'select', select: o.materia ? { name: o.materia } : null },
  },
})

describe('notion', () => {
  it('lê o ID do link', () => {
    expect(parseDatabaseId('https://www.notion.so/exemplo/1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d?v=0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c'))
      .toBe('1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d')
    expect(parseDatabaseId('nada aqui')).toBeNull()
  })
  it('adivinha as colunas', () => expect(map).toEqual({ title: 'Nome', date: 'Data de entrega', done: 'Status', type: 'Matéria' }))
  it('página futura vira pendente às 23h59', () => {
    const it = pageToItem(page({ materia: 'Estatística' }), map, true, now)!
    expect(it.status).toBe('pendente'); expect(it.type).toBe('atividade'); expect(new Date(it.due_at).getHours()).toBe(23); expect(it.subtitle).toBe('Estatística')
  })
  it('status concluído vira feito', () => expect(pageToItem(page({ status: 'Concluído' }), map, true, now)!.status).toBe('feito'))
  it('passado é pulado com "só futuros"', () => expect(pageToItem(page({ date: '2026-05-01' }), map, true, now)).toBeNull())
  it('passado entra como feito no histórico', () => {
    const it = pageToItem(page({ date: '2026-05-01' }), map, false, now)!
    expect(it.status).toBe('feito'); expect(it.completed_at).toBe(it.due_at)
  })
  it('sem data é ignorada', () => expect(pageToItem(page({ date: null }), map, false, now)).toBeNull())
  it('duração pelo intervalo', () => expect(pageToItem(page({ date: '2026-12-10T19:00:00-03:00', end: '2026-12-10T21:00:00-03:00' }), map, true, now)!.duration_min).toBe(120))
  it('tipo pelo título', () => {
    expect(inferType('Prova de Java')).toBe('prova'); expect(inferType('Reunião do grupo')).toBe('evento')
    expect(inferType('Entrevista Acme')).toBe('assessment'); expect(inferType('Comprar presente')).toBe('outro')
  })
})
