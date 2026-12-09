import { describe, expect, it } from 'vitest'
import { checkCloudInput, cloudCode, cloudHealth, dashboardUrl, normalizeUrl, parseCloudCode, testCloud } from './cloud'

// chaves de mentira no formato antigo (JWT): só o "role" importa aqui
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.assinatura`
const URL_OK = 'https://abcdefgh.supabase.co'

describe('conectar o próprio Supabase', () => {
  it('arruma o endereço colado', () => {
    expect(normalizeUrl(' abcdefgh.supabase.co/ ')).toBe(URL_OK)
    expect(normalizeUrl('https://abcdefgh.supabase.co/rest/v1/')).toBe(URL_OK)
  })
  it('aceita a chave pública (nova e antiga)', () => {
    expect(checkCloudInput(URL_OK, 'sb_publishable_abc123')).toBeNull()
    expect(checkCloudInput(URL_OK, jwt('anon'))).toBeNull()
  })
  it('recusa a chave secreta (nova e antiga)', () => {
    expect(checkCloudInput(URL_OK, 'sb_secret_abc123')).toMatch(/SECRETA/)
    expect(checkCloudInput(URL_OK, jwt('service_role'))).toMatch(/SECRETA/)
  })
  it('recusa endereço sem https e chave estranha', () => {
    expect(checkCloudInput('http://abcdefgh.supabase.co', 'sb_publishable_x')).toMatch(/https/)
    expect(checkCloudInput(URL_OK, 'qualquer-coisa')).toMatch(/pública/)
    expect(checkCloudInput('', 'sb_publishable_x')).toMatch(/endereço/)
  })
  it('código para outro aparelho vai e volta', () => {
    const c = { url: URL_OK, key: 'sb_publishable_abc' }
    expect(parseCloudCode(cloudCode(c))).toEqual(c)
    expect(parseCloudCode('https://abcdefgh.supabase.co')).toBeNull()
  })
  it('teste de conexão: tabelas faltando e chave recusada', async () => {
    const resp = (auth: number, items: number) => (async (u: string) => ({ ok: (u.includes('/auth/') ? auth : items) < 300, status: u.includes('/auth/') ? auth : items })) as unknown as typeof fetch
    const c = { url: URL_OK, key: 'sb_publishable_x' }
    expect(await testCloud(c, resp(200, 200))).toEqual({ ok: true })
    expect((await testCloud(c, resp(200, 404))) as { error: string }).toMatchObject({ ok: false, error: expect.stringMatching(/flick\.sql/) })
    expect((await testCloud(c, resp(401, 200))) as { error: string }).toMatchObject({ ok: false, error: expect.stringMatching(/recusou/) })
  })
})

describe('Supabase dormindo', () => {
  const c = { url: 'https://abcdefgh.supabase.co', key: 'sb_publishable_x' }
  const resp = (status: number) => (async () => new Response('{}', { status })) as unknown as typeof fetch
  it('540 = pausado', async () => expect(await cloudHealth(c, resp(540), true)).toBe('paused'))
  it('respondeu = acordado', async () => expect(await cloudHealth(c, resp(200), true)).toBe('ok'))
  it('sem resposta com internet = fora do ar', async () => expect(await cloudHealth(c, (async () => { throw new TypeError('x') }) as unknown as typeof fetch, true)).toBe('unreachable'))
  it('sem internet não culpa o Supabase', async () => expect(await cloudHealth(c, resp(540), false)).toBe('offline'))
  it('testar e conectar explica a pausa', async () => { const t = await testCloud(c, resp(540)); expect(t.ok).toBe(false); expect(!t.ok && t.error).toMatch(/Restore/) })
  it('link do painel do projeto', () => expect(dashboardUrl(c)).toBe('https://supabase.com/dashboard/project/abcdefgh'))
})
