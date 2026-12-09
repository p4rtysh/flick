import { useMemo } from 'react'
import { pixelPath } from './PixelIcon'

// Desenhinhos discretos do fundo (estilo pixel art)
const DOODLES = {
  flower: ['..#..', '.###.', '##.##', '.###.', '..#..', '..#.#', '#.##.', '.##..', '..#..'],
  code: ['..#...#..', '.#.....#.', '#.......#', '.#.....#.', '..#...#..'],
  braces: ['.##...##.', '.#.....#.', '.#.....#.', '#.......#', '.#.....#.', '.#.....#.', '.##...##.'],
  sparkle: ['..#..', '..#..', '##.##', '..#..', '..#..'],
  star: ['..#..', '.###.', '#####', '.#.#.', '#...#'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  mush: ['..###..', '.#####.', '#.###.#', '#######', '..#.#..', '..###..'],
  semi: ['.#', '.#', '..', '.#', '.#', '#.'],
}

/** Gera posições sempre iguais (semente fixa) numa grade de 105×95 px. */
export function Pattern() {
  const items = useMemo(() => {
    let seed = 11
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const types = Object.keys(DOODLES) as (keyof typeof DOODLES)[]
    const out: { x: number; y: number; t: keyof typeof DOODLES }[] = []
    let k = 0
    for (let r = 0; r < 24; r++)
      for (let c = 0; c < 20; c++) {
        const s = rnd(), jx = rnd(), jy = rnd()
        if (s < 0.35) continue
        out.push({ x: Math.round(c * 105 + 8 + jx * 60), y: Math.round(r * 95 + 10 + jy * 50), t: types[(k++ + r * 3) % types.length] })
      }
    return out
  }, [])

  return (
    <svg className="pattern" width="100%" height="100%" shapeRendering="crispEdges" aria-hidden>
      {items.map((it, i) => {
        const p = pixelPath(DOODLES[it.t])
        return (
          <g key={i} transform={`translate(${it.x} ${it.y}) scale(3)`}>
            <path d={p.d} fill="currentColor" />
          </g>
        )
      })}
    </svg>
  )
}
