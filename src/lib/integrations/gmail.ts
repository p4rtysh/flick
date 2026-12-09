import type { ExternalItem, Settings } from '../types'
import { detect, type MailInput } from './detector'
import { fetchMail, patchAccount, type GoogleAccount } from './google'
import { cacheMail } from './reapply'

export function htmlToText(html: string) {
  return html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
}

/** Lê e-mails novos de uma conta (IMAP) e devolve os que viraram prazo. */
export async function syncGmail(acc: GoogleAccount, s: Settings): Promise<ExternalItem[]> {
  const firstTime = !acc.lastUid
  const r = await fetchMail(acc.email, acc.lastUid, acc.uidValidity, firstTime ? 14 : 7)
  const out: ExternalItem[] = []
  for (const m of r.mails) {
    const body = /<\w+[^>]*>/.test(m.body) ? htmlToText(m.body) : m.body
    const mail: MailInput = {
      id: String(m.uid), messageId: m.message_id, account: acc.email, from: m.from, fromName: m.from_name,
      subject: m.subject, body, date: m.date_ms ? new Date(m.date_ms) : new Date(),
    }
    const d = detect(mail, s)
    if (!d.match) continue
    cacheMail(mail.messageId, { from: mail.from, fromName: mail.fromName, subject: mail.subject, body })
    const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 180)
    out.push({
      source: 'gmail', external_id: mail.messageId, account: acc.email,
      title: d.title, subtitle: d.subtitle, type: d.type, priority: d.priority, due_at: d.due.toISOString(),
      duration_min: d.type === 'assessment' ? 90 : 60, notes: snippet ? `"${snippet}${body.length > 180 ? '...' : ''}"` : null,
      link: `https://mail.google.com/mail/?authuser=${encodeURIComponent(acc.email)}#search/${encodeURIComponent('rfc822msgid:' + mail.messageId.replace(/[<>]/g, ''))}`,
      needs_confirmation: true,
    })
  }
  patchAccount(acc.email, { lastUid: r.last_uid, uidValidity: r.uid_validity })
  return out
}
