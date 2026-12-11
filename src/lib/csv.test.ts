import { describe, expect, it } from 'vitest'
import { csvToItems, decodeCsv, detectDelimiter, guessCsvMapping, guessType, parseBrDate, parseCsv } from './csv'

const now = new Date(2026, 11, 9, 12, 0) // 09/12/2026 12h

describe('ler o CSV', () => {
  it('Excel em português: ponto e vírgula e aspas', () => {
    const t = 'Tarefa;Prazo;Obs\n"Trabalho; parte 1";12/12/2026;"disse ""ok"""\n\nProva;15/12;\n'
    expect(detectDelimiter(t)).toBe(';')
    expect(parseCsv(t)).toEqual([['Tarefa', 'Prazo', 'Obs'], ['Trabalho; parte 1', '12/12/2026', 'disse "ok"'], ['Prova', '15/12', '']])
  })
  it('vírgula (Google Planilhas) e quebra de linha do Windows', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']])
  })
  it('acentos do Excel (Windows-1252) e do UTF-8', () => {
    const latin1 = new Uint8Array([0x4d, 0x61, 0x74, 0xe9, 0x72, 0x69, 0x61]) // "Matéria" em 1252
    expect(decodeCsv(latin1.buffer)).toBe('Matéria')
    expect(decodeCsv(new TextEncoder().encode('\uFEFFMatéria').buffer)).toBe('Matéria')
  })
})

describe('datas', () => {
  it('formatos comuns', () => {
    expect(parseBrDate('12/12/2026', '', now)).toEqual(new Date(2026, 11, 12, 23, 59))
    expect(parseBrDate('12/12/26 18:30', '', now)).toEqual(new Date(2026, 11, 12, 18, 30))
    expect(parseBrDate('2026-12-12', '9h', now)).toEqual(new Date(2026, 11, 12, 9, 0))
    expect(parseBrDate('5/1', '14h30', now)).toEqual(new Date(2026, 0, 5, 14, 30))
  })
  it('recusa o que não é data', () => {
    expect(parseBrDate('amanhã', '', now)).toBeNull()
    expect(parseBrDate('31/02/2026', '', now)).toBeNull()
    expect(parseBrDate('12/13/2026', '', now)).toBeNull()
  })
})

describe('colunas e tipos', () => {
  it('acha as colunas pelo nome', () => {
    expect(guessCsvMapping(['Matéria', 'Atividade', 'Data de entrega', 'Hora', 'Concluído', 'Observações']))
      .toEqual({ title: 1, date: 2, time: 3, type: null, subtitle: 0, notes: 5, done: 4 })
  })
  it('tipo pelas palavras', () => {
    expect(guessType('', 'Prova de Cálculo')).toBe('prova')
    expect(guessType('Reunião', 'Equipe')).toBe('evento')
    expect(guessType('', 'Qualquer coisa')).toBe('atividade')
  })
})

describe('virar prazos', () => {
  const rows = parseCsv('Tarefa;Prazo;Feito\nTrabalho;12/12/2026;\nAntiga;01/12/2026;\nAntiga feita;02/12/2026;sim\n;12/12/2026;\nSem data;depois;')
  const map = guessCsvMapping(rows[0])
  it('só de hoje em diante: as que já passaram (e não foram feitas) ficam de fora', () => {
    const r = csvToItems(rows, map, { onlyFuture: true, now })
    expect(r.items.map((i) => [i.title, i.status])).toEqual([['Trabalho', 'pendente'], ['Antiga feita', 'feito']])
    expect(r.skipped.map((s) => s.why)).toEqual(['já passou', 'sem título', 'data não entendida ("depois")'])
  })
  it('tudo: as antigas entram como feitas, no prazo (não quebram a sequência)', () => {
    const r = csvToItems(rows, map, { onlyFuture: false, now })
    const antiga = r.items.find((i) => i.title === 'Antiga')!
    expect(antiga.status).toBe('feito'); expect(antiga.completed_at).toBe(antiga.due_at)
  })
  it('importar de novo não duplica (mesmo id)', () => {
    const a = csvToItems(rows, map, { onlyFuture: true, now }).items.map((i) => i.external_id)
    const b = csvToItems(rows, map, { onlyFuture: true, now }).items.map((i) => i.external_id)
    expect(a).toEqual(b); expect(new Set(a).size).toBe(a.length)
  })
})
