import { describe, expect, it } from 'vitest'
import { CLICK, MELODIES, playClick, playSound, setClickSoundOn, setSoundsOn } from './sounds'

describe('sons fofinhos', () => {
  it('cada som tem notas audíveis e curtas (menos de 1,5 segundo)', () => {
    for (const { notes } of Object.values(MELODIES)) {
      expect(notes.length).toBeGreaterThan(0)
      for (const [freq, at, dur] of notes) {
        expect(freq).toBeGreaterThan(200)
        expect(at + dur).toBeLessThan(1.5)
      }
    }
  })
  it('o clique é curtinho (menos de 0,1 segundo)', () => {
    for (const [at, , dur] of CLICK) expect(at + dur).toBeLessThan(0.1)
  })
  it('sem Web Audio (ou desligado) não quebra nada', () => {
    setSoundsOn(false); setClickSoundOn(false)
    expect(() => { playSound('feito'); playClick() }).not.toThrow()
    setSoundsOn(true); setClickSoundOn(true)
    expect(() => { playSound('foco'); playClick() }).not.toThrow()
  })
})
