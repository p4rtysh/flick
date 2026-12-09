// Contas Google sem Google Cloud:
//  - Gmail: "senha de app" (fica no Gerenciador de Credenciais do Windows, não aqui)
//  - Agenda: "endereço secreto no formato iCal" de cada agenda
import { isTauri } from '../platform'
import { persistVault } from '../vault'

export type GoogleAccount = {
  email: string
  label: string
  on: boolean
  gmail: boolean
  calendar: boolean
  /** links secretos iCal (um por agenda) */
  icalUrls: string[]
  uidValidity: number
  lastUid: number
  lastSync: string | null
  lastError: string | null
}

const K = 'flick.google'
export const canConnectGoogle = isTauri

export function loadAccounts(): GoogleAccount[] {
  try {
    const raw = JSON.parse(localStorage.getItem(K) || '[]') as Partial<GoogleAccount>[]
    return raw.filter((a) => a.email).map((a) => ({
      label: a.email!.split('@')[0], on: true, gmail: true, calendar: true, icalUrls: [], uidValidity: 0, lastUid: 0, lastSync: null, lastError: null,
      ...a,
    }) as GoogleAccount)
  } catch { return [] }
}
export function saveAccounts(a: GoogleAccount[]) {
  try { localStorage.setItem(K, JSON.stringify(a)) } catch { /* */ }
  persistVault()
}
export function patchAccount(email: string, p: Partial<GoogleAccount>) {
  const all = loadAccounts().map((a) => (a.email === email ? { ...a, ...p } : a)); saveAccounts(all); return all
}

async function invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  if (!isTauri) throw new Error('Isso só funciona no app do Windows.')
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

export const isIcalUrl = (u: string) => /^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/i.test(u.trim())

/** Testa a senha de app (login no Gmail) e guarda no cofre do Windows. Depois salva a conta. */
export async function addGoogleAccount(input: { email: string; label: string; appPassword: string; icalUrls: string[] }): Promise<GoogleAccount> {
  const email = input.email.trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('E-mail inválido.')
  const urls = input.icalUrls.map((u) => u.trim()).filter(Boolean)
  const bad = urls.find((u) => !isIcalUrl(u))
  if (bad) throw new Error('Esse link não parece o "endereço secreto no formato iCal" da Agenda (começa com https://calendar.google.com/calendar/ical/ e termina em .ics).')
  const existing = loadAccounts().find((a) => a.email === email)
  if (input.appPassword.trim()) await invoke('gmail_save_password', { email, password: input.appPassword })
  else if (!existing) throw new Error('Cole a senha de app.')
  const acc: GoogleAccount = {
    ...(existing ?? { on: true, gmail: true, calendar: true, uidValidity: 0, lastUid: 0, lastSync: null, lastError: null }),
    email, label: input.label.trim() || email.split('@')[0], icalUrls: urls, calendar: urls.length > 0, lastError: null,
  } as GoogleAccount
  saveAccounts([...loadAccounts().filter((a) => a.email !== email), acc])
  return acc
}

export async function removeGoogleAccount(email: string) {
  await invoke('gmail_delete_password', { email }).catch(() => {})
  saveAccounts(loadAccounts().filter((a) => a.email !== email))
}

export type RawMail = { uid: number; message_id: string; from: string; from_name: string; subject: string; body: string; date_ms: number }
export const fetchMail = (email: string, minUid: number, uidValidity: number, days: number) =>
  invoke<{ uid_validity: number; last_uid: number; mails: RawMail[] }>('gmail_fetch', { email, minUid, uidValidity, days })
