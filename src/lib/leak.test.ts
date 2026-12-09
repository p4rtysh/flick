import { describe, expect, it } from 'vitest'
import { cleanLeakedSettingsOnce } from './store'

function mem(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init))
  return {
    get length() { return m.size }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)) }, removeItem: (k) => { m.delete(k) },
  }
}

describe('ajustes da conta não vazam para o modo sem conta', () => {
  const daConta = JSON.stringify({ theme: 'escuro', displayName: 'Fulana', rules: [{ id: 'x' }] })
  it('aparelho que já usou conta: apaga a cópia, guarda só o tema', () => {
    const ls = mem({ 'flick.settings': daConta, 'flick.supabase': '{}' })
    // Object.keys(ls) não enxerga o Map: simula o uso pela marca flick.supabase
    cleanLeakedSettingsOnce(ls)
    expect(ls.getItem('flick.settings')).toBeNull()
    expect(ls.getItem('flick.theme')).toBe('escuro')
  })
  it('aparelho que só usou o modo sem conta: não mexe em nada', () => {
    const ls = mem({ 'flick.settings': daConta })
    cleanLeakedSettingsOnce(ls)
    expect(ls.getItem('flick.settings')).toBe(daConta)
  })
  it('só uma vez: ajustes novos do modo sem conta ficam', () => {
    const ls = mem({ 'flick.settings': daConta, 'flick.mode': 'cloud' })
    cleanLeakedSettingsOnce(ls)
    ls.setItem('flick.settings', '{"displayName":"local"}')
    cleanLeakedSettingsOnce(ls)
    expect(ls.getItem('flick.settings')).toBe('{"displayName":"local"}')
  })
})
