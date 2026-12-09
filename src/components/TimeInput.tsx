import { useEffect, useState } from 'react'

/** Normaliza o que foi digitado para "HH:MM" (24h). Devolve null se ainda não é um horário válido. */
export function parseTime(raw: string): string | null {
  const d = raw.replace(/\D/g, '')
  if (!d) return null
  let h: number, m: number
  if (raw.includes(':') || raw.includes('h')) {
    const [a, b = ''] = raw.split(/[:h]/)
    h = Number(a.replace(/\D/g, '')); m = Number(b.replace(/\D/g, '') || 0)
  } else if (d.length <= 2) { h = Number(d); m = 0 }
  else if (d.length === 3) { h = Number(d.slice(0, 1)); m = Number(d.slice(1)) }
  else { h = Number(d.slice(0, 2)); m = Number(d.slice(2, 4)) }
  if (!(h >= 0 && h <= 23 && m >= 0 && m <= 59)) return null
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Campo de horário sempre em 24h (o <input type="time"> segue o formato do Windows, que pode ser AM/PM). */
export function TimeInput({ value, onChange, className, style, ...rest }: {
  value: string; onChange: (v: string) => void; className?: string; style?: React.CSSProperties; 'aria-label'?: string
}) {
  const [text, setText] = useState(value)
  useEffect(() => { setText(value) }, [value])
  const type = (raw: string) => {
    // máscara: 1330 → 13:30
    let t = raw.replace(/[^\d:h]/g, '').replace('h', ':')
    if (/^\d{3,4}$/.test(t)) t = t.length === 3 ? `${t[0]}${t[1]}:${t[2]}` : `${t.slice(0, 2)}:${t.slice(2)}`
    t = t.slice(0, 5)
    setText(t)
    if (/^\d{1,2}:\d{2}$/.test(t)) { const v = parseTime(t); if (v) onChange(v) }
  }
  const blur = () => { const v = parseTime(text); if (v) { setText(v); if (v !== value) onChange(v) } else setText(value) }
  return (
    <input type="text" inputMode="numeric" placeholder="00:00" maxLength={5} autoComplete="off" value={text}
      onChange={(e) => type(e.target.value)} onBlur={blur} onFocus={(e) => e.target.select()}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      className={className} style={{ fontVariantNumeric: 'tabular-nums', ...style }} aria-label={rest['aria-label'] ?? 'horário'} />
  )
}
