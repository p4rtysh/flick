// Cronômetro pomodoro: foco (25 min) → pausa (5 min) → foco...
// O estado fica no aparelho (sobrevive a recarregar/fechar). Cada foco concluído vira uma
// sessão de estudo salva (ligada a um flick e/ou a um curso), que alimenta as horas reais.
import { useSyncExternalStore } from 'react'

export type Phase = 'foco' | 'pausa'
export type PomoState = {
  phase: Phase
  running: boolean
  /** quando a fase atual acaba (ms), se rodando */
  endsAt: number | null
  /** quanto falta (ms) quando pausado */
  remainingMs: number
  /** foco já cumprido nesta rodada antes da última retomada (ms) */
  focusAccMs: number
  /** quando o foco foi retomado pela última vez (ms) */
  resumedAt: number | null
  /** quando esta rodada de foco começou (para a sessão) */
  roundStartedAt: number | null
  itemId: string | null
  courseId: string | null
  label: string | null
  focusMin: number
  breakMin: number
  /** focos concluídos hoje nesta sequência */
  rounds: number
}

const KEY = 'flick.pomo'
const idle = (focusMin = 25, breakMin = 5): PomoState => ({
  phase: 'foco', running: false, endsAt: null, remainingMs: focusMin * 60_000, focusAccMs: 0, resumedAt: null, roundStartedAt: null,
  itemId: null, courseId: null, label: null, focusMin, breakMin, rounds: 0,
})

let state: PomoState = (() => { try { return { ...idle(), ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return idle() } })()
const listeners = new Set<() => void>()
function set(next: PomoState) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* */ }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }
export const getPomo = () => state
export const usePomo = () => useSyncExternalStore(subscribe, getPomo)

/** ms restantes da fase atual */
export const remaining = (s: PomoState, now = Date.now()) => (s.running && s.endsAt ? Math.max(0, s.endsAt - now) : s.remainingMs)
/** foco cumprido nesta rodada (ms) */
export const focusDone = (s: PomoState, now = Date.now()) => s.focusAccMs + (s.running && s.phase === 'foco' && s.resumedAt ? now - s.resumedAt : 0)
/** a rodada está "em uso" (rodando, pausada no meio, ou em pausa) */
export const isActive = (s: PomoState) => s.running || s.roundStartedAt !== null || s.phase === 'pausa'

export function start(opts: { itemId?: string | null; courseId?: string | null; label?: string | null; focusMin?: number } = {}) {
  const focusMin = opts.focusMin ?? state.focusMin
  const now = Date.now()
  set({
    ...idle(focusMin, state.breakMin), rounds: state.rounds,
    phase: 'foco', running: true, endsAt: now + focusMin * 60_000, resumedAt: now, roundStartedAt: now,
    itemId: opts.itemId ?? null, courseId: opts.courseId ?? null, label: opts.label ?? null,
  })
}
export function pause() {
  if (!state.running) return
  const now = Date.now()
  set({ ...state, running: false, remainingMs: remaining(state, now), endsAt: null, focusAccMs: focusDone(state, now), resumedAt: null })
}
export function resume() {
  if (state.running) return
  const now = Date.now()
  set({ ...state, running: true, endsAt: now + state.remainingMs, resumedAt: state.phase === 'foco' ? now : null, roundStartedAt: state.roundStartedAt ?? (state.phase === 'foco' ? now : null) })
}
export function toggle() { if (state.running) pause(); else if (isActive(state)) resume(); else start() }

export type FocusLog = { itemId: string | null; courseId: string | null; startedAt: string; minutes: number }

/** Para tudo. Devolve o foco feito (se teve pelo menos 1 min) para salvar. */
export function stop(): FocusLog | null {
  const now = Date.now()
  const min = state.phase === 'foco' ? Math.round(focusDone(state, now) / 60_000) : 0
  const log = min >= 1 && state.roundStartedAt ? { itemId: state.itemId, courseId: state.courseId, startedAt: new Date(state.roundStartedAt).toISOString(), minutes: min } : null
  set({ ...idle(state.focusMin, state.breakMin), rounds: state.rounds })
  return log
}

/** Chamado a cada segundo: troca de fase quando o tempo acaba. Devolve o foco concluído (para salvar) e o aviso. */
export function tick(now = Date.now()): { log: FocusLog | null; notice: { title: string; body: string; phase: Phase } | null } {
  if (!state.running || !state.endsAt || now < state.endsAt) return { log: null, notice: null }
  if (state.phase === 'foco') {
    const log = state.roundStartedAt ? { itemId: state.itemId, courseId: state.courseId, startedAt: new Date(state.roundStartedAt).toISOString(), minutes: state.focusMin } : null
    const rounds = state.rounds + 1
    const breakMin = rounds % 4 === 0 ? state.breakMin * 3 : state.breakMin // a cada 4 focos, pausa longa
    set({ ...state, phase: 'pausa', running: true, endsAt: state.endsAt + breakMin * 60_000, remainingMs: breakMin * 60_000, focusAccMs: 0, resumedAt: null, roundStartedAt: null, rounds })
    return { log, notice: { title: '🍅 Foco concluído!', body: `${state.focusMin} min de ${state.label ?? 'estudo'}. Pausa de ${breakMin} min, levanta, bebe água ♥`, phase: 'foco' } }
  }
  // fim da pausa: deixa pronto para o próximo foco, esperando você
  set({ ...state, phase: 'foco', running: false, endsAt: null, remainingMs: state.focusMin * 60_000, focusAccMs: 0, resumedAt: null, roundStartedAt: null })
  return { log: null, notice: { title: '🍅 Pausa acabou', body: `Bora mais um foco${state.label ? ` em ${state.label}` : ''}?`, phase: 'pausa' } }
}

export const fmtClock = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  const m = Math.floor(s / 60), r = s % 60
  return `${String(Math.min(m, 99)).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}
