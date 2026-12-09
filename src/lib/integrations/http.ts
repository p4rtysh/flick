import { isTauri } from '../platform'

/** No app do Windows usa o HTTP do Tauri (sem bloqueio de CORS — o Notion exige isso). */
export async function http(url: string, init?: RequestInit): Promise<Response> {
  if (isTauri) {
    const { fetch } = await import('@tauri-apps/plugin-http')
    return fetch(url, init)
  }
  return window.fetch(url, init)
}

export class HttpError extends Error {
  status: number
  body: string
  constructor(status: number, body: string, where: string) {
    super(`${where}: erro ${status}`)
    this.status = status; this.body = body
  }
}

export async function json<T>(res: Response, where: string): Promise<T> {
  if (!res.ok) throw new HttpError(res.status, await res.text().catch(() => ''), where)
  return res.json() as Promise<T>
}
