import { useEffect, useRef, useState } from 'react'
import { Icon } from './PixelIcon'

const pad = (n: number) => String(n).padStart(2, '0')

/** "AAAA-MM-DD" → "DD/MM/AAAA" ('' se vazio ou inválido). */
export function fmtDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** Máscara enquanto digita: 08122026 → 08/12/2026. */
export function maskDate(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8)
  if (raw.includes('/')) {
    // quem digita com barra (8/12/26) fica com o que digitou, só sem lixo
    return raw.replace(/[^\d/]/g, '').replace(/\/{2,}/g, '/').slice(0, 10)
  }
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** Lê o que foi digitado (dia/mês/ano) e devolve "AAAA-MM-DD", ou null se não é uma data de verdade.
 *  Aceita 8/12, 08/12/26, 08/12/2026 e 08122026. Ano com 2 dígitos = 20xx.
 *  Sem ano: o ano de hoje; com `future`, se esse dia já passou, o do ano que vem (prazo "8/1" em dezembro = janeiro que vem). */
export function parseDate(raw: string, today = new Date(), future = false): string | null {
  const t = raw.trim()
  if (!t) return null
  let parts: string[]
  if (t.includes('/')) parts = t.split('/').filter(Boolean)
  else {
    const d = t.replace(/\D/g, '')
    if (d.length === 4) parts = [d.slice(0, 2), d.slice(2)]
    else if (d.length === 6 || d.length === 8) parts = [d.slice(0, 2), d.slice(2, 4), d.slice(4)]
    else return null
  }
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null
  const day = Number(parts[0]), month = Number(parts[1])
  let year = parts[2] === undefined ? today.getFullYear() : Number(parts[2])
  if (parts[2] !== undefined && parts[2].length <= 2) year += 2000
  if (parts[2] !== undefined && parts[2].length === 3) return null
  if (month < 1 || month > 12 || day < 1 || year < 1900 || year > 2999) return null
  const dt = new Date(year, month - 1, day)
  if (dt.getMonth() !== month - 1) return null // 31/02 etc.
  if (future && parts[2] === undefined && dt < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
    const next = new Date(year + 1, month - 1, day)
    if (next.getMonth() === month - 1) year += 1 // 29/02 sem ano bissexto seguinte: fica como está
  }
  return `${year}-${pad(month)}-${pad(day)}`
}

/** Campo de data sempre em dia/mês/ano (o <input type="date"> segue o formato do Windows).
 *  O calendarinho abre o seletor do sistema para quem prefere escolher clicando.
 *  value/onChange em "AAAA-MM-DD"; com `optional`, apagar tudo manda ''. */
export function DateInput({ value, onChange, min, max, optional, className, style, ...rest }: {
  value: string; onChange: (v: string) => void; min?: string; max?: string; optional?: boolean
  className?: string; style?: React.CSSProperties; 'aria-label'?: string
}) {
  const [text, setText] = useState(fmtDate(value))
  const pick = useRef<HTMLInputElement>(null)
  useEffect(() => { setText(fmtDate(value)) }, [value])

  const accept = (raw: string): string | null => {
    let v = parseDate(raw, new Date(), !max) // campo com limite máximo (ex.: "comecei em") olha pra trás
    if (!v) return null
    if (min && v < min) v = min // ISO compara certinho como texto
    if (max && v > max) v = max
    return v
  }
  const type = (raw: string) => {
    const t = maskDate(raw)
    setText(t)
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(t)) { const v = accept(t); if (v && v !== value) onChange(v) }
  }
  const blur = () => {
    if (!text.trim() && optional) { if (value) onChange(''); return }
    const v = accept(text)
    if (v) { setText(fmtDate(v)); if (v !== value) onChange(v) } else setText(fmtDate(value))
  }
  const openPicker = () => {
    const el = pick.current
    if (!el) return
    try { el.showPicker() } catch { el.focus(); el.click() }
  }

  return (
    <>
      <button type="button" className="date-pick" onClick={openPicker} title="escolher no calendário" aria-label="escolher no calendário">
        <Icon name="calendar" />
        <input ref={pick} type="date" tabIndex={-1} aria-hidden="true" value={value} min={min} max={max}
          onChange={(e) => { if (e.target.value) onChange(e.target.value) }} />
      </button>
      <input type="text" inputMode="numeric" placeholder="dd/mm/aaaa" maxLength={10} autoComplete="off" value={text}
        onChange={(e) => type(e.target.value)} onBlur={blur} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        className={className} style={{ fontVariantNumeric: 'tabular-nums', ...style }} aria-label={rest['aria-label'] ?? 'data'} />
    </>
  )
}
