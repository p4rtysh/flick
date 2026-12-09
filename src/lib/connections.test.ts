import { describe, expect, it } from 'vitest'
import { claimUnclaimed, importConnections, orphanItems, otherVaultSummary, switchConnectionsTo, unclaimedSummary } from './connections'

/** localStorage de mentira */
function mem(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init))
  return {
    get length() { return m.size }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)) }, removeItem: (k) => { m.delete(k) },
  }
}
const contas = (ls: Storage) => JSON.parse(ls.getItem('flick.google') || '[]').map((a: { email: string }) => a.email)

describe('conexões separadas por conta do Flick', () => {
  it('outra conta não vê os e-mails da conta1, e eles voltam quando ela entra de novo', () => {
    const ls = mem({ 'flick.connOwner': 'conta1', 'flick.google': JSON.stringify([{ email: 'a@gmail.com' }]) })
    switchConnectionsTo('outra', ls)
    expect(contas(ls)).toEqual([])
    switchConnectionsTo('conta1', ls)
    expect(contas(ls)).toEqual(['a@gmail.com'])
  })
  it('cada conta guarda as suas', () => {
    const ls = mem({ 'flick.connOwner': 'conta1', 'flick.google': JSON.stringify([{ email: 'a@gmail.com' }]) })
    switchConnectionsTo('outra', ls)
    ls.setItem('flick.google', JSON.stringify([{ email: 'b@gmail.com' }]))
    switchConnectionsTo('conta1', ls)
    expect(contas(ls)).toEqual(['a@gmail.com'])
    switchConnectionsTo('outra', ls)
    expect(contas(ls)).toEqual(['b@gmail.com'])
  })
  it('conexões de antes (sem dono) esperam a pessoa confirmar, e aí voltam sem duplicar', () => {
    const ls = mem({ 'flick.google': JSON.stringify([{ email: 'a@gmail.com' }, { email: 'c@gmail.com' }]), 'flick.notion': JSON.stringify([{ databaseId: 'n1' }]) })
    switchConnectionsTo('conta1', ls)
    expect(contas(ls)).toEqual([])
    expect(unclaimedSummary(ls)).toEqual({ google: 2, notion: 1 })
    ls.setItem('flick.google', JSON.stringify([{ email: 'a@gmail.com' }]))
    claimUnclaimed(ls)
    expect(contas(ls)).toEqual(['a@gmail.com', 'c@gmail.com'])
    expect(unclaimedSummary(ls)).toBeNull()
  })
  it('entrar de novo na mesma conta não mexe em nada', () => {
    const ls = mem({ 'flick.connOwner': 'conta1', 'flick.google': JSON.stringify([{ email: 'a@gmail.com' }]) })
    expect(switchConnectionsTo('conta1', ls)).toBe(false)
    expect(contas(ls)).toEqual(['a@gmail.com'])
  })
})

describe('prazos de contas não conectadas', () => {
  const it_ = (source: string, account: string | null) => ({ source, account })
  it('acha só Gmail/Agenda de contas que não estão conectadas aqui', () => {
    const items = [it_('gcal', 'a@gmail.com'), it_('gmail', 'B@gmail.com'), it_('gmail', 'c@gmail.com'), it_('manual', null), it_('portal-do-curso', null), it_('gcal', null)]
    expect(orphanItems(items, ['b@gmail.com']).map((i) => i.account)).toEqual(['a@gmail.com', 'c@gmail.com'])
    expect(orphanItems(items, [])).toHaveLength(3)
  })
})

describe('trazer conexões de outra instalação do Flick', () => {
  const antigo = {
    'flick.connOwner': 'conta1',
    'flick.google': JSON.stringify([{ email: 'a@gmail.com' }, { email: 'c@gmail.com' }]),
    'flick.notion': JSON.stringify([{ databaseId: 'n1' }]),
    'flick.conn.conta2': JSON.stringify({ 'flick.google': JSON.stringify([{ email: 'b@gmail.com' }]) }),
  }
  it('conta', () => expect(otherVaultSummary(antigo)).toEqual({ google: 3, notion: 1 }))
  it('no modo sem conta: guarda para quando a mesma conta entrar', () => {
    const ls = mem()
    switchConnectionsTo('local', ls)
    importConnections(antigo, ls)
    expect(contas(ls)).toEqual([]) // o modo local não ganha os e-mails de ninguém
    switchConnectionsTo('conta1', ls)
    expect(contas(ls)).toEqual(['a@gmail.com', 'c@gmail.com'])
    switchConnectionsTo('conta2', ls)
    expect(contas(ls)).toEqual(['b@gmail.com'])
  })
  it('já dentro da mesma conta: entra direto, sem apagar o que já existe', () => {
    const ls = mem({ 'flick.connOwner': 'conta1', 'flick.notion': JSON.stringify([{ databaseId: 'novo' }]) })
    importConnections(antigo, ls)
    expect(contas(ls)).toEqual(['a@gmail.com', 'c@gmail.com'])
    expect(JSON.parse(ls.getItem('flick.notion')!)[0].databaseId).toBe('novo')
  })
})
