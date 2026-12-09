// Tomatinho do pomodoro (desenho original do Flick, 37×23 px) com os dígitos pixelados por cima do visor.
import tomatinho from '../assets/tomatinho.png'

const W = 37, H = 23
const SCREEN = { cx: 18.5, cy: 12.4 } // centro do visor creme no desenho
const DIGIT = '#3a1d24'

// dígitos 3x5
const FONT: Record<string, string[]> = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'], ':': ['0', '1', '0', '1', '0'],
}

export function Tomato({ time, size = 88, blink, paused, title }: { time: string; size?: number; blink?: boolean; paused?: boolean; title?: string }) {
  const du = 1.5 // tamanho de cada "pixel" do dígito, em pixels do desenho
  const chars = [...time]
  const cols = chars.reduce((n, ch, k) => n + (ch === ':' ? 1 : 3) + (k ? 1 : 0), 0)
  let x = SCREEN.cx - (cols * du) / 2
  const y0 = SCREEN.cy - (5 * du) / 2
  const rects: { x: number; y: number; colon: boolean }[] = []
  chars.forEach((ch, k) => {
    if (k) x += du
    const g = FONT[ch] ?? FONT[0]
    g.forEach((row, ry) => [...row].forEach((b, rx) => { if (b === '1') rects.push({ x: x + rx * du, y: y0 + ry * du, colon: ch === ':' }) }))
    x += g[0].length * du
  })
  const h = size * (H / W)
  return (
    <span className={'tomato' + (blink ? ' blink' : '') + (paused ? ' paused' : '')} style={{ width: size, height: h }} role="img" aria-label={title ?? `cronômetro ${time}`}>
      <img src={tomatinho} alt="" width={size} height={h} draggable={false} />
      <svg viewBox={`0 0 ${W} ${H}`} width={size} height={h} shapeRendering="crispEdges" aria-hidden>
        {rects.map((r, k) => <rect key={k} className={r.colon ? 'tomato-colon' : undefined} x={r.x} y={r.y} width={du} height={du} fill={DIGIT} />)}
      </svg>
    </span>
  )
}
