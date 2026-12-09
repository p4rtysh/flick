// Sons fofinhos (estilo 8-bit, combinando com o visual pixel). Feitos na hora com Web Audio:
// nenhum arquivo de som, nada para baixar ou licenciar. Volume baixinho de propósito.
// Escolhidos a partir de design/sons/amostras.html.

export type SoundName = 'feito' | 'foco' | 'pausa'

/** [frequência em Hz, início em segundos, duração em segundos] */
type Note = [number, number, number]

// notas (Hz)
const G5 = 783.99, C6 = 1046.5, D6 = 1174.66, E6 = 1318.51, G6 = 1567.98

export const MELODIES: Record<SoundName, { wave: OscillatorType; notes: Note[] }> = {
  // "plim!": concluiu um flick
  feito: { wave: 'triangle', notes: [[E6, 0, 0.09], [G6, 0.07, 0.18]] },
  // fim do foco: "caixinha de música", melodia calminha com notas que ecoam
  foco: { wave: 'sine', notes: [[C6, 0, 0.5], [G5, 0.18, 0.5], [E6, 0.36, 0.5], [D6, 0.54, 0.5], [C6, 0.72, 0.7]] },
  // fim da pausa: "despertador fofo", vai e volta entre duas notas
  pausa: { wave: 'sine', notes: [[E6, 0, 0.09], [C6, 0.1, 0.09], [E6, 0.2, 0.09], [C6, 0.3, 0.09], [E6, 0.4, 0.2]] },
}

/** Clique "apertar e soltar": [início (s), frequência (Hz), duração (s), volume, chiadinho 0-1].
 *  Imita o formato de um clique de botão de brinquedo: toque fraco ao apertar + "tic" agudo ao soltar. */
export const CLICK: [number, number, number, number, number][] = [[0, 690, 0.018, 0.3, 0.25], [0.062, 2000, 0.014, 1, 0.6]]

const VOLUME = 0.12
const CLICK_VOLUME = 0.08 // o clique toca toda hora: mais baixinho que os outros
let on = true
let clickOn = true
let ctx: AudioContext | null = null

/** Liga/desliga (vem de Ajustes → Sons fofinhos / Som de clique). */
export function setSoundsOn(v: boolean) { on = v }
export function setClickSoundOn(v: boolean) { clickOn = v }

function audio(): AudioContext | null {
  if (ctx) return ctx
  const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined
  if (!AC) return null
  try { ctx = new AC() } catch { return null }
  return ctx
}

/** O navegador só deixa tocar som depois de um toque/clique. Destrava no primeiro,
 *  para o som do fim do pomodoro (que chega sem clique) conseguir tocar. */
export function unlockSoundsOnFirstTouch() {
  if (typeof window === 'undefined') return
  const unlock = () => { void audio()?.resume(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
}

function ready(): AudioContext | null {
  const a = audio()
  if (a?.state === 'suspended') void a.resume()
  return a
}

export function playSound(name: SoundName, force = false) {
  if (!on && !force) return
  const a = ready()
  if (!a) return
  const { wave, notes } = MELODIES[name]
  const t0 = a.currentTime + 0.02
  const master = a.createGain()
  master.gain.value = wave === 'square' ? VOLUME * 0.5 : VOLUME // onda quadrada soa mais alta
  master.connect(a.destination)
  for (const [freq, at, dur] of notes) {
    const osc = a.createOscillator(), env = a.createGain()
    osc.type = wave
    osc.frequency.value = freq
    // ataque rapidinho e sumida suave (sem "clique" no fim)
    env.gain.setValueAtTime(0, t0 + at)
    env.gain.linearRampToValueAtTime(1, t0 + at + 0.01)
    env.gain.exponentialRampToValueAtTime(0.001, t0 + at + dur)
    osc.connect(env).connect(master)
    osc.start(t0 + at)
    osc.stop(t0 + at + dur + 0.02)
  }
}

export function playClick(force = false) {
  if (!clickOn && !force) return
  const a = ready()
  if (!a) return
  const t0 = a.currentTime + 0.005
  const master = a.createGain()
  master.gain.value = CLICK_VOLUME
  master.connect(a.destination)
  for (const [at, f, dur, g, noise] of CLICK) {
    const t = t0 + at
    // toque: um "tum" curtinho que cai de tom
    const osc = a.createOscillator(), env = a.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(f * 1.5, t)
    osc.frequency.exponentialRampToValueAtTime(f, t + dur * 0.5)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(g, t + 0.001)
    env.gain.exponentialRampToValueAtTime(0.001, t + dur)
    osc.connect(env).connect(master)
    osc.start(t)
    osc.stop(t + dur + 0.01)
    // chiadinho: ruído filtrado, bem rápido
    if (noise > 0) {
      const len = Math.ceil(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0)
      for (let k = 0; k < len; k++) ch[k] = Math.random() * 2 - 1
      const src = a.createBufferSource(), bp = a.createBiquadFilter(), ng = a.createGain()
      src.buffer = buf
      bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.2
      ng.gain.setValueAtTime(g * noise, t)
      ng.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.7)
      src.connect(bp).connect(ng).connect(master)
      src.start(t)
    }
  }
}

/** O que conta como "clicar em alguma coisa". Os botões de concluir (.check e [data-no-click]) ficam de fora: eles já têm o "plim". */
const CLICKABLE = 'button, a[href], [role="button"], [role="switch"], [role="tab"], [role="menuitem"], summary, select, input[type="checkbox"], input[type="radio"]'
export function isClickable(el: Element | null): boolean {
  const hit = el?.closest(CLICKABLE)
  if (!hit || hit.closest('.check, [data-no-click]')) return false
  return !(hit as HTMLButtonElement).disabled && hit.getAttribute('aria-disabled') !== 'true'
}

/** Liga o som de clique em todo o app (uma vez). */
export function installClickSound() {
  if (typeof document === 'undefined') return () => {}
  const onClick = (e: MouseEvent) => { if (isClickable(e.target as Element)) playClick() }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}
