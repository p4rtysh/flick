import { describe, expect, it } from 'vitest'
import { isDue, parseManifest, parseOutput } from './custom'

describe('conector.json', () => {
  it('lê nome, comando e intervalo', () => {
    const c = parseManifest('portal-da-faculdade', '{"nome":"Portal","comando":["python","coletar.py"],"intervaloMin":30}')
    expect(c.ok && c.m).toMatchObject({ nome: 'Portal', comando: ['python', 'coletar.py'], intervaloMin: 30, tempoMaxMin: 10 })
  })
  it('intervalo mínimo de 5 min; 0 = só pelo botão', () => {
    expect((parseManifest('a', '{"comando":["x"],"intervaloMin":1}') as { m: { intervaloMin: number } }).m.intervaloMin).toBe(5)
    expect((parseManifest('a', '{"comando":["x"],"intervaloMin":0}') as { m: { intervaloMin: number } }).m.intervaloMin).toBe(0)
  })
  it('recusa nome reservado, pasta com maiúscula e comando faltando', () => {
    expect(parseManifest('gmail', '{"comando":["x"]}').ok).toBe(false)
    expect(parseManifest('Portal', '{"comando":["x"]}').ok).toBe(false)
    expect(parseManifest('a', '{"nome":"x"}').ok).toBe(false)
    expect(parseManifest('a', 'não é json').ok).toBe(false)
  })
})

describe('resultado do script', () => {
  const now = new Date('2026-12-09T12:00:00Z')
  it('usa a última linha com { e ignora o log', () => {
    const out = 'entrando no portal...\n{"log": true}\n3 atividades\n{"prazos":[{"id":"a1","titulo":"Trabalho","prazo":"2026-12-12T23:59:00-03:00","tipo":"atividade","link":"https://x.com/a1"}]}\n'
    const r = parseOutput('portal', out, now)
    expect(r.items).toHaveLength(1)
    expect(r.items[0]).toMatchObject({ source: 'portal', external_id: 'a1', title: 'Trabalho', type: 'atividade', status: 'pendente', duration_min: 60, priority: 2, link: 'https://x.com/a1' })
    expect(r.items[0].due_at).toBe('2026-12-13T02:59:00.000Z')
  })
  it('feito, confirmar, tipo desconhecido e link perigoso', () => {
    const r = parseOutput('p', '{"prazos":[{"id":7,"titulo":"Prova","prazo":"2026-12-10","feito":true,"confirmar":true,"tipo":"xyz","link":"javascript:alert(1)"}]}', now)
    expect(r.items[0]).toMatchObject({ external_id: '7', status: 'feito', completed_at: now.toISOString(), needs_confirmation: true, type: 'outro', link: null })
  })
  it('entregue com o prazo já passado conta como no prazo (não quebra a sequência)', () => {
    const r = parseOutput('p', '{"prazos":[{"id":"x","titulo":"Antiga","prazo":"2026-12-01T12:00:00Z","feito":true}]}', now)
    expect(r.items[0].completed_at).toBe('2026-12-01T12:00:00.000Z')
  })
  it('prazos com problema viram aviso, os bons entram', () => {
    const r = parseOutput('p', '{"prazos":[{"id":"a","titulo":"ok","prazo":"2026-12-10"},{"titulo":"sem id","prazo":"2026-12-10"},{"id":"b","titulo":"data ruim","prazo":"amanhã"},{"id":"a","titulo":"repetido","prazo":"2026-12-10"}]}', now)
    expect(r.items.map((i) => i.external_id)).toEqual(['a'])
    expect(r.warnings).toHaveLength(3)
  })
  it('sem resultado = erro claro', () => {
    expect(() => parseOutput('p', 'só log\n', now)).toThrow(/não escreveu o resultado/)
    expect(() => parseOutput('p', '{"itens":[]}', now)).toThrow(/"prazos"/)
  })
})

describe('na hora de rodar', () => {
  const c = parseManifest('p', '{"comando":["x"],"intervaloMin":60}')
  const st = { on: true, approved: c.text }
  const now = new Date('2026-12-09T12:00:00Z').getTime()
  it('nunca rodou: roda', () => expect(isDue(c, st, now)).toBe(true))
  it('rodou há 30 min: espera', () => expect(isDue(c, { ...st, lastRun: new Date(now - 30 * 60_000).toISOString() }, now)).toBe(false))
  it('conector.json mudou depois de aprovado: não roda', () => expect(isDue(c, { ...st, approved: '{"comando":["outro"]}' }, now)).toBe(false))
  it('desligada: não roda', () => expect(isDue(c, { ...st, on: false }, now)).toBe(false))
})
