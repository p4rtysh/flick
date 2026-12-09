import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPomo, pause, remaining, resume, start, stop, tick } from './pomodoro'

describe('pomodoro', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 6, 20, 0)) })
  afterEach(() => { stop(); vi.useRealTimers() })

  it('25 min de foco viram uma sessão e começa a pausa', () => {
    start({ itemId: 'x', courseId: 'java', label: 'Java' })
    vi.advanceTimersByTime(25 * 60_000)
    const r = tick()
    expect(r.log).toMatchObject({ itemId: 'x', courseId: 'java', minutes: 25 })
    expect(getPomo().phase).toBe('pausa')
    expect(Math.round(remaining(getPomo()) / 60_000)).toBe(5)
  })
  it('pausar não conta o tempo parado', () => {
    start({ courseId: 'livre' })
    vi.advanceTimersByTime(10 * 60_000); pause()
    vi.advanceTimersByTime(30 * 60_000); resume()
    vi.advanceTimersByTime(5 * 60_000)
    expect(stop()).toMatchObject({ courseId: 'livre', minutes: 15 })
  })
  it('parar antes de 1 min não salva nada', () => {
    start(); vi.advanceTimersByTime(20_000)
    expect(stop()).toBeNull()
  })
})
