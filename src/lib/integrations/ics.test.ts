import { describe, expect, it } from 'vitest'
import { normalizeIcsUrl } from './ics'
import { orphanItems } from '../connections'

describe('agenda por link', () => {
  it('webcal vira https', () => expect(normalizeIcsUrl(' webcal://p01-caldav.icloud.com/published/2/abc ')).toBe('https://p01-caldav.icloud.com/published/2/abc'))
  it('link https fica como está', () => expect(normalizeIcsUrl('https://outlook.office365.com/owa/calendar/x/calendar.ics')).toBe('https://outlook.office365.com/owa/calendar/x/calendar.ics'))
  it('recusa o que não é link', () => { expect(normalizeIcsUrl('minha agenda')).toBeNull(); expect(normalizeIcsUrl('file:///c:/a.ics')).toBeNull() })
  it('eventos de agenda por link não contam como sobra de conta de e-mail', () => {
    const items = [{ source: 'gcal', account: 'ics:ab12' }, { source: 'gcal', account: 'exemplo.um@gmail.com' }]
    expect(orphanItems(items, [])).toEqual([{ source: 'gcal', account: 'exemplo.um@gmail.com' }])
  })
})
