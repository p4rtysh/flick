// E-mails das contas não aparecem inteiros na tela (ver CLAUDE.md). Ex.: a agenda principal do Google
// tem o próprio e-mail como nome, e ele vinha como subtítulo dos eventos.
const EMAIL = /[^\s@<>()"',;]+@([^\s@<>()"',;]+\.[a-z]{2,})/gi

/** "aula · fulana@gmail.com" → "aula · ••••••••@gmail.com" */
export const hideEmails = (s: string) => s.replace(EMAIL, (_m, domain: string) => `••••••••@${domain}`)
export const hideEmailsOrNull = (s: string | null | undefined) => (s ? hideEmails(s) : null)
