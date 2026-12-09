import { describe, expect, it } from 'vitest'
import { parseTime } from './TimeInput'
import { greeting } from '../lib/logic'

describe('horário 24h', () => {
  it('entende o que foi digitado', () => {
    expect(parseTime('1330')).toBe('13:30')
    expect(parseTime('9')).toBe('09:00')
    expect(parseTime('930')).toBe('09:30')
    expect(parseTime('21:05')).toBe('21:05')
    expect(parseTime('7h15')).toBe('07:15')
    expect(parseTime('2500')).toBeNull()
    expect(parseTime('12:60')).toBeNull()
  })
  it('cumprimenta conforme a hora', () => {
    const at = (h: number) => greeting(new Date(2026, 11, 8, h, 0))
    expect(at(0)).toBe('Boa madrugada')
    expect(at(4)).toBe('Boa madrugada')
    expect(at(5)).toBe('Bom dia')
    expect(at(12)).toBe('Boa tarde')
    expect(at(18)).toBe('Boa noite')
    expect(at(23)).toBe('Boa noite')
  })
})
