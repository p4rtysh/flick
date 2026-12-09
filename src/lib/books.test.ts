import { describe, expect, it } from 'vitest'
import { blankBook, forecast, pace, pagesSince, progress } from './books'

describe('leituras', () => {
  const now = new Date(2026, 11, 6, 20)
  const b = blankBook({ id: 'b', title: 'Duna', pages: 600, current_page: 200, status: 'lendo', started_at: '2026-11-27' })
  const logs = [
    { id: '1', book_id: 'b', day: '2026-11-27', pages: 50, minutes: null },
    { id: '2', book_id: 'b', day: '2026-12-01', pages: 100, minutes: null },
    { id: '3', book_id: 'b', day: '2026-12-06', pages: 50, minutes: 60 },
    { id: '4', book_id: 'x', day: '2026-12-06', pages: 30, minutes: null },
  ]
  it('progresso', () => expect(progress(b)).toBe(33))
  it('ritmo: 200 páginas em 10 dias = 20/dia', () => expect(pace(b, logs, now)).toBe(20))
  it('previsão: faltam 400 páginas a 20/dia = 20 dias', () => {
    const f = forecast(b, logs, now)!
    expect(f.getDate()).toBe(26)
    expect(f.getMonth()).toBe(11)
  })
  it('páginas desde segunda', () => expect(pagesSince(logs, new Date(2026, 11, 1))).toBe(180))
})

import { afterEach, vi } from 'vitest'
import { searchBooks } from './books'
describe('busca em várias fontes', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('junta Google Books e Open Library sem repetir, completando a capa', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes('googleapis')
        ? { items: [{ volumeInfo: { title: 'Torto Arado', authors: ['Itamar Vieira Junior'], pageCount: 264 } }] }
        : { docs: [{ title: 'Torto arado', author_name: ['Itamar Vieira Junior'], cover_i: 123, language: ['por'] }, { title: 'Salvar o Fogo', author_name: ['Itamar Vieira Junior'], number_of_pages_median: 320 }] },
    })))
    const r = await searchBooks('torto arado')
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ title: 'Torto Arado', pages: 264, cover_url: 'https://covers.openlibrary.org/b/id/123-M.jpg', source: 'Google Books' })
    expect(r[1].source).toBe('Open Library')
  })
  it('ISBN usa a BrasilAPI também', async () => {
    const f = vi.fn(async (url: string) => ({ ok: true, json: async () => (url.includes('brasilapi') ? { title: 'Dom Casmurro', authors: ['Machado de Assis'], page_count: 256 } : url.includes('googleapis') ? {} : { docs: [] }) }))
    vi.stubGlobal('fetch', f)
    const r = await searchBooks('978-85-359-0277-7')
    expect(f.mock.calls.some(([u]) => String(u).includes('brasilapi.com.br/api/isbn/v1/9788535902777'))).toBe(true)
    expect(r[0]).toMatchObject({ title: 'Dom Casmurro', source: 'BrasilAPI' })
  })
})

describe('mais fontes', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('edição brasileira achada na Open Library é completada pela BrasilAPI', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes('openlibrary') ? { docs: [{ title: 'Antes que o café esfrie (, Vol. 2', author_name: ['Toshikazu Kawaguchi'], isbn: ['9786588490594'] }] }
        : url.includes('brasilapi') ? { title: 'Antes que o café esfrie 2', authors: ['Toshikazu Kawaguchi'], page_count: 184 }
        : url.includes('archive.org') ? { response: { docs: [] } }
        : url.includes('wikidata') ? { query: { search: [] } }
        : { error: { message: 'Quota exceeded' } },
    })))
    const r = await searchBooks('antes que o café esfrie')
    expect(r[0]).toMatchObject({ title: 'Antes que o café esfrie 2', pages: 184, source: 'BrasilAPI' })
    expect(r).toHaveLength(1) // a versão quebrada da Open Library não aparece repetida
  })
})

describe('ponto de partida', () => {
  const now = new Date(2026, 11, 7, 1)
  it('sem registros: média desde "comecei em" (82 páginas desde 8/11 = 2,7/dia)', () => {
    const b = blankBook({ id: 'c', pages: 208, current_page: 82, status: 'lendo', started_at: '2026-11-08' })
    expect(pace(b, [], now)).toBeCloseTo(82 / 30, 2)
  })
  it('começou hoje e sem registros: ainda sem ritmo', () => {
    const b = blankBook({ id: 'c', pages: 208, current_page: 82, status: 'lendo', started_at: '2026-12-07' })
    expect(pace(b, [], now)).toBe(0)
  })
  it('depois do ponto de partida, só os registros contam', () => {
    const b = blankBook({ id: 'c', pages: 208, current_page: 102, status: 'lendo', started_at: '2026-11-08' })
    const logs = [{ id: '1', book_id: 'c', day: '2026-12-06', pages: 10, minutes: null }, { id: '2', book_id: 'c', day: '2026-12-07', pages: 10, minutes: null }]
    expect(pace(b, logs, now)).toBe(10)
  })
})
