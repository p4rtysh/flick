import { useMemo } from 'react'
import { CAT_FULL, CAT_HEAD, type CatArt } from './catData'

const idx = (ch: string) => { const c = ch.charCodeAt(0); return c < 58 ? c - 48 : c - 97 + 10 }

/** O gatinho do Flick em pixel art. variant "head" = só o rostinho (logo), "full" = com flores e raio. */
export function Cat({ variant = 'full', cell = 3, className, style, title }: { variant?: 'full' | 'head'; cell?: number; className?: string; style?: React.CSSProperties; title?: string }) {
  const art: CatArt = variant === 'head' ? CAT_HEAD : CAT_FULL
  const runs = useMemo(() => {
    const out: { x: number; y: number; w: number; c: string }[] = []
    art.rows.forEach((row, y) => {
      let x = 0
      while (x < row.length) {
        const ch = row[x]
        if (ch === '.') { x++; continue }
        let w = 1
        while (row[x + w] === ch) w++
        out.push({ x, y, w, c: art.palette[idx(ch)] })
        x += w
      }
    })
    return out
  }, [art])
  const w = art.rows[0].length, h = art.rows.length
  return (
    <svg width={w * cell} height={h * cell} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" className={className}
      style={{ display: 'block', flex: 'none', ...style }} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {runs.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={`#${r.c}`} />)}
    </svg>
  )
}
