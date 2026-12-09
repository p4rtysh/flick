// Trilhas: o estudo por conta própria (e de qualquer curso) organizado em tópicos e materiais.
// Um tópico pode virar um flick ("levar pro quadro"): aí ele ganha prazo, horário marcado e aviso,
// e fica concluído sozinho quando o flick é marcado como feito.
import type { Item } from './types'

export type MaterialKind = 'video' | 'curso' | 'doc' | 'livro' | 'outro'
export type Material = { id: string; title: string; url: string; kind: MaterialKind }
export type Topic = { id: string; title: string; done: boolean; itemId?: string | null; minutes?: number }
export type Trail = {
  id: string
  name: string
  course: string
  goal?: string
  /** data alvo (AAAA-MM-DD), opcional */
  deadline?: string | null
  topics: Topic[]
  materials: Material[]
  archived?: boolean
  created: string
}

export const MATERIAL_LABEL: Record<MaterialKind, string> = { video: 'vídeo', curso: 'curso', doc: 'documentação', livro: 'livro', outro: 'link' }

export const uid = () => crypto.randomUUID().slice(0, 8)

export const newTrail = (course: string, name = 'Nova trilha'): Trail => ({ id: uid(), name, course, goal: '', deadline: null, topics: [], materials: [], created: new Date().toISOString() })

/** Tópico concluído: marcado na mão, ou o flick ligado a ele foi feito. */
export function topicDone(t: Topic, items: Item[]) {
  if (t.done) return true
  if (!t.itemId) return false
  return items.find((i) => i.id === t.itemId)?.status === 'feito'
}
/** Flick ligado ao tópico (se ainda existir e não foi escondido). */
export function topicItem(t: Topic, items: Item[]) {
  return t.itemId ? items.find((i) => i.id === t.itemId && i.status !== 'ignorado') ?? null : null
}

export function trailProgress(tr: Trail, items: Item[]) {
  const total = tr.topics.length
  const done = tr.topics.filter((t) => topicDone(t, items)).length
  const next = tr.topics.find((t) => !topicDone(t, items)) ?? null
  return { total, done, next, pct: total ? Math.round((done / total) * 100) : 0 }
}

/** Adivinha o tipo do material pelo link. */
export function guessKind(url: string): MaterialKind {
  const u = url.toLowerCase()
  if (/youtube\.com|youtu\.be|vimeo|twitch/.test(u)) return 'video'
  if (/udemy|coursera|alura|rocketseat|dio\.me|edx|cursoemvideo/.test(u)) return 'curso'
  if (/docs\.|\/docs|developer\.|mdn|readthedocs|spring\.io|oracle\.com\/java/.test(u)) return 'doc'
  if (/amazon\..*\/dp\/|goodreads|livro|book/.test(u)) return 'livro'
  return 'outro'
}

/** "Spring Boot\nJPA\n- Segurança" → tópicos (cola uma lista de uma vez). */
export function topicsFromText(text: string): Topic[] {
  return text.split(/\r?\n/).map((l) => l.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).map((title) => ({ id: uid(), title, done: false }))
}
