import { describe, expect, it } from 'vitest'
import { fmtDate, maskDate, parseDate } from './DateInput'

const hoje = new Date(2026, 11, 8) // 08/12/2026

describe('campo de data dd/mm/aaaa', () => {
  it('mostra AAAA-MM-DD como DD/MM/AAAA', () => {
    expect(fmtDate('2026-12-08')).toBe('08/12/2026')
    expect(fmtDate('')).toBe('')
    expect(fmtDate(null)).toBe('')
  })
  it('máscara enquanto digita', () => {
    expect(maskDate('08')).toBe('08')
    expect(maskDate('0812')).toBe('08/12')
    expect(maskDate('08122026')).toBe('08/12/2026')
    expect(maskDate('081220269')).toBe('08/12/2026')
    expect(maskDate('8/12/26')).toBe('8/12/26')
  })
  it('entende os jeitos comuns de digitar', () => {
    expect(parseDate('08/12/2026', hoje)).toBe('2026-12-08')
    expect(parseDate('8/12/26', hoje)).toBe('2026-12-08')
    expect(parseDate('8/1', hoje)).toBe('2026-01-08')
    expect(parseDate('08122026', hoje)).toBe('2026-12-08')
    expect(parseDate('0812', hoje)).toBe('2026-12-08')
    expect(parseDate('29/02/2028', hoje)).toBe('2028-02-29')
  })
  it('sem ano, prazo que já passou vai pro ano que vem', () => {
    expect(parseDate('8/1', hoje, true)).toBe('2027-01-08')
    expect(parseDate('8/12', hoje, true)).toBe('2026-12-08') // hoje conta
    expect(parseDate('20/12', hoje, true)).toBe('2026-12-20')
    expect(parseDate('8/1/26', hoje, true)).toBe('2026-01-08') // ano digitado manda
  })
  it('recusa datas que não existem', () => {
    for (const s of ['', '31/02/2026', '29/02/2027', '00/12/2026', '12/13/2026', '1/2/202', 'abc', '123'])
      expect(parseDate(s, hoje)).toBeNull()
  })
})
