import { describe, expect, it } from 'vitest'
import { hideEmails } from './privacy'

describe('e-mails escondidos na tela', () => {
  it('esconde o nome e deixa o domínio', () => {
    expect(hideEmails('fulana.teste@gmail.com')).toBe('••••••••@gmail.com')
    expect(hideEmails('19h30 – 21h30 · fulana@gmail.com')).toBe('19h30 – 21h30 · ••••••••@gmail.com')
  })
  it('não mexe no que não é e-mail', () => {
    expect(hideEmails('Google Meet')).toBe('Google Meet')
    expect(hideEmails('sala @ bloco 2')).toBe('sala @ bloco 2')
  })
})
