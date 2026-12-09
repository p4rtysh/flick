import { describe, expect, it } from 'vitest'
import { detect, extractDeadline, type MailInput } from './detector'
import { DEFAULT_SETTINGS } from '../types'

const recv = new Date(2026, 11, 5, 14, 0) // sáb 05/12/2026 14h00
const mail = (p: Partial<MailInput>): MailInput => ({
  id: 'x', messageId: '<x@y>', account: 'exemplo.dois@gmail.com', from: 'talentos@empresa.com.br', fromName: 'Empresa',
  subject: '', body: '', date: recv, ...p,
})
const fmt = (d: Date | null) => d && `${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`

describe('extractDeadline', () => {
  it('relativo em horas', () => expect(fmt(extractDeadline('O teste expira em 72 horas a partir do recebimento.', recv))).toBe('8/12 14:00'))
  it('relativo em dias', () => expect(fmt(extractDeadline('Você tem 5 dias para concluir o desafio', recv))).toBe('10/12 14:00'))
  it('nas próximas 48h', () => expect(fmt(extractDeadline('Responda nas próximas 48h', recv))).toBe('7/12 14:00'))
  it('data com hora', () => expect(fmt(extractDeadline('Prazo: até 12/12 às 23h59.', recv))).toBe('12/12 23:59'))
  it('data sem hora vira 23h59', () => expect(fmt(extractDeadline('Entregar até 10/12', recv))).toBe('10/12 23:59'))
  it('data por extenso', () => expect(fmt(extractDeadline('disponível até 9 de dezembro às 18h', recv))).toBe('9/12 18:00'))
  it('virada de ano', () => expect(fmt(extractDeadline('até 05/01', recv))?.startsWith('5/1')).toBe(true))
  it('até sexta-feira', () => expect(fmt(extractDeadline('Pode enviar até sexta-feira', recv))).toBe('11/12 23:59'))
  it('até amanhã às 10h', () => expect(fmt(extractDeadline('responda até amanhã às 10h', recv))).toBe('6/12 10:00'))
  it('ignora datas no passado distante', () => expect(extractDeadline('Enviado em 01/03/2026', recv)).toBeNull())
  it('prefere a data perto de "prazo"', () => expect(fmt(extractDeadline('Recebemos sua candidatura em 04/12. O prazo é 15/12.', recv))).toBe('15/12 23:59'))
  it('inglês', () => expect(fmt(extractDeadline('Please complete it within 3 days.', recv))).toBe('8/12 14:00'))
  it('sem prazo', () => expect(extractDeadline('Olá, tudo bem?', recv)).toBeNull())
})

describe('detect', () => {
  it('assessment de plataforma', () => {
    const d = detect(mail({ from: 'no-reply@gupy.io', fromName: 'Orbita via Gupy', subject: 'Você avançou! Etapa de assessment', body: 'O teste expira em 72 horas.' }), DEFAULT_SETTINGS)
    expect(d.match).toBe(true); expect(d.type).toBe('assessment'); expect(d.priority).toBe(1); expect(d.dueFound).toBe(true)
  })
  it('processo seletivo de domínio de empresa', () => {
    const d = detect(mail({ subject: 'Processo seletivo - Estágio em Dados', body: 'Gostaríamos de seguir com sua candidatura para a vaga.' }), DEFAULT_SETTINGS)
    expect(d.match).toBe(true)
  })
  it('newsletter de vagas é ignorada', () => {
    const d = detect(mail({ from: 'news@gupy.io', subject: 'Vagas recomendadas para você', body: '10 vagas de estágio' }), DEFAULT_SETTINGS)
    expect(d.match).toBe(false)
  })
  it('retorno negativo não vira prazo', () => {
    const d = detect(mail({ subject: 'Processo seletivo Acme', body: 'Infelizmente não seguiremos com sua candidatura.' }), DEFAULT_SETTINGS)
    expect(d.match).toBe(false)
  })
  it('e-mail comum de amigo não vira prazo', () => {
    const d = detect(mail({ from: 'amiga@gmail.com', subject: 'oi!', body: 'vamos sair sábado?' }), DEFAULT_SETTINGS)
    expect(d.match).toBe(false)
  })
  it('regra própria da faculdade (exemplo ligado)', () => {
    const s = { ...DEFAULT_SETTINGS, rules: DEFAULT_SETTINGS.rules.map((r) => (r.id === 'r1' ? { ...r, on: true } : r)) }
    const d = detect(mail({ from: 'avisos@suafaculdade.edu.br', subject: 'Nova atividade disponível', body: 'Entrega até 14/12' }), s)
    expect(d.match).toBe(true); expect(d.type).toBe('atividade'); expect(fmt(d.due)).toBe('14/12 23:59')
  })
  it('regra restrita a outra conta não vale', () => {
    const s = { ...DEFAULT_SETTINGS, detector: { ...DEFAULT_SETTINGS.detector, on: false }, rules: DEFAULT_SETTINGS.rules.map((r) => ({ ...r, on: true, account: 'exemplo.tres@gmail.com' })) }
    const d = detect(mail({ from: 'avisos@suafaculdade.edu.br', subject: 'Nova atividade' }), s)
    expect(d.match).toBe(false)
  })
  it('sem prazo escrito: 3 dias e pede confirmação', () => {
    const d = detect(mail({ from: 'x@hackerrank.com', subject: 'Teste técnico', body: 'Clique no link para começar' }), DEFAULT_SETTINGS)
    expect(d.match).toBe(true); expect(d.dueFound).toBe(false); expect(fmt(d.due)).toBe('8/12 23:59')
  })
  it('título sem "Re:/Fwd:"', () => {
    const d = detect(mail({ from: 'x@hackerrank.com', subject: 'RE: Fwd: Teste técnico' }), DEFAULT_SETTINGS)
    expect(d.title).toBe('Teste técnico')
  })
})

import { bucketOf } from '../logic'
import type { Item } from '../types'
describe('buckets', () => {
  const base = { id: '1', source: 'manual', external_id: null, subtitle: null, status: 'pendente', priority: 2, link: null, notes: null, needs_confirmation: false, completed_at: null, created_at: '', account: null } as const
  const now = new Date(2026, 11, 5, 4, 40)
  it('evento que já passou não fica em "hoje"', () => expect(bucketOf({ ...base, title: 'Palestra', type: 'evento', due_at: new Date(2026, 11, 1, 13).toISOString(), duration_min: 90 } as Item, now)).toBe('passado'))
  it('evento mais tarde hoje fica em "hoje"', () => expect(bucketOf({ ...base, title: 'Reunião', type: 'evento', due_at: new Date(2026, 11, 5, 14).toISOString(), duration_min: 60 } as Item, now)).toBe('hoje'))
  it('tarefa vencida vai para atrasados', () => expect(bucketOf({ ...base, title: 'Lista', type: 'atividade', due_at: new Date(2026, 11, 1, 23).toISOString(), duration_min: 60 } as Item, now)).toBe('atrasados'))
})

import { hasTerm } from './detector'
import { itemsToHide } from './reapply'
describe('termos e reaplicação', () => {
  it('termo no começo da palavra', () => {
    expect(hasTerm('vagas abertas', 'vaga')).toBe(true)
    expect(hasTerm('um adjetivo bonito', 'dj')).toBe(false)
    expect(hasTerm('festa com dj hoje', 'dj')).toBe(true)
    expect(hasTerm('candidate-se ja', 'candidate-se')).toBe(true)
    expect(hasTerm('no-reply@gupy.io', 'Gupy')).toBe(true)
  })
  const base = { id: 'a', source: 'gmail', external_id: '<m1>', subtitle: 'Gupy', type: 'outro', due_at: new Date().toISOString(), duration_min: 60, status: 'pendente', priority: 2, link: null, needs_confirmation: true, completed_at: null, created_at: new Date().toISOString(), account: 'x@gmail.com' } as const
  it('esconde prazo que agora bate com "ignorar"', () => {
    const items = [{ ...base, title: 'Vagas que combinam com você', notes: '"Veja 10 vagas semelhantes"' }] as unknown as Item[]
    const s = { ...DEFAULT_SETTINGS, detector: { ...DEFAULT_SETTINGS.detector, ignore: [...DEFAULT_SETTINGS.detector.ignore, 'combinam'] } }
    expect(itemsToHide(items, s).length).toBe(1)
  })
  it('não esconde por falta de informação', () => {
    const items = [{ ...base, title: 'Etapa de assessment', notes: null, subtitle: null }] as unknown as Item[]
    expect(itemsToHide(items, DEFAULT_SETTINGS).length).toBe(0)
  })
  it('não mexe em prazos manuais', () => {
    const items = [{ ...base, source: 'manual', title: 'newsletter da faculdade', notes: null }] as unknown as Item[]
    expect(itemsToHide(items, DEFAULT_SETTINGS).length).toBe(0)
  })
})

import { itemStatus, streak } from '../logic'
describe('não consegui', () => {
  const now = new Date(2026, 11, 5, 12)
  const mk = (p: Partial<Item>) => ({ id: Math.random().toString(), source: 'manual', external_id: null, subtitle: null, type: 'assessment', duration_min: 60, priority: 1, link: null, notes: null, needs_confirmation: false, account: null, missed_reason: null, justification: null, created_at: new Date(2026, 10, 20).toISOString(), status: 'feito', completed_at: null, title: 't', due_at: now.toISOString(), ...p }) as Item
  it('mostra "não consegui · motivo"', () => expect(itemStatus(mk({ status: 'perdido', missed_reason: 'sem_tempo' }), now).text).toBe('não consegui'))
  it('evento vira "não fui"', () => expect(itemStatus(mk({ status: 'perdido', type: 'evento' }), now).text).toBe('não fui'))
  it('conta como prazo perdido na sequência', () => {
    const items = [mk({ due_at: new Date(2026, 10, 25).toISOString(), completed_at: new Date(2026, 10, 24).toISOString() }),
      mk({ status: 'perdido', due_at: new Date(2026, 11, 2, 18).toISOString(), completed_at: new Date(2026, 11, 3).toISOString() })]
    expect(streak(items, now)).toBe(3)
  })
  it('não aparece como atrasado', () => expect(streak([mk({ status: 'perdido', due_at: new Date(2026, 11, 4).toISOString(), completed_at: new Date(2026, 11, 4, 20).toISOString() })], now)).toBe(1))
})

import { bestStreak } from '../logic'
describe('recorde', () => {
  const now = new Date(2026, 11, 20, 12)
  const mk = (p: Partial<Item>) => ({ id: Math.random().toString(), source: 'manual', external_id: null, subtitle: null, type: 'atividade', duration_min: 60, priority: 2, link: null, notes: null, needs_confirmation: false, account: null, missed_reason: null, justification: null, created_at: new Date(2026, 10, 1).toISOString(), status: 'feito', completed_at: null, title: 't', due_at: now.toISOString(), ...p }) as Item
  it('maior sequência antes de um prazo perdido', () => {
    // começou 1/11, perdeu um em 25/11 (sequência de 23 dias), outro em 10/12 (14 dias), hoje 20/12 (10 dias)
    const items = [mk({}), mk({ status: 'perdido', due_at: new Date(2026, 10, 25, 18).toISOString(), completed_at: new Date(2026, 10, 26).toISOString() }),
      mk({ due_at: new Date(2026, 11, 10, 18).toISOString(), completed_at: new Date(2026, 11, 11).toISOString() })]
    expect(bestStreak(items, now)).toBe(23)
  })
  it('sem nenhum perdido, o recorde é a sequência atual', () => expect(bestStreak([mk({})], now)).toBe(49))
  it('sem prazos, recorde zero', () => expect(bestStreak([], now)).toBe(0))
})

import { weekLoad } from '../logic'
describe('semana com compromissos', () => {
  const now = new Date('2026-12-06T18:00:00-03:00')
  const mk = (p: Partial<Item>): Item => ({ id: Math.random().toString(), source: 'gcal', external_id: null, title: 'x', subtitle: null, type: 'evento', due_at: '2026-12-08T19:30:00-03:00', duration_min: 120, status: 'pendente', priority: 2, link: null, notes: null, needs_confirmation: false, completed_at: null, created_at: '2026-12-01T00:00:00Z', account: null, missed_reason: null, justification: null, ...p })
  it('eventos contam na semana, separados das tarefas', () => {
    const w = weekLoad([mk({}), mk({ type: 'atividade', due_at: '2026-12-09T23:59:00-03:00', duration_min: 60 })], now)
    expect(w.days[2].eventHours).toBe(2)
    expect(w.days[3].taskHours).toBe(1)
    expect(w.total).toBe(3)
    expect(w.events).toBe(1)
    expect(w.count).toBe(1)
  })
  it('evento que já acabou não conta', () => {
    const w = weekLoad([mk({ due_at: '2026-12-06T10:00:00-03:00', duration_min: 60 })], now)
    expect(w.total).toBe(0)
  })
})

import { nextBirthdays } from '../logic'
describe('hoje e aniversário', () => {
  const now = new Date(2026, 11, 6, 22, 0)
  const base = { id: 'x', source: 'manual', external_id: null, subtitle: null, status: 'pendente', priority: 2, link: null, notes: null, needs_confirmation: false, completed_at: null, created_at: '', account: null } as const
  it('evento de hoje que já acabou continua em "para hoje"', () =>
    expect(bucketOf({ ...base, title: 'Aula', type: 'aula', due_at: new Date(2026, 11, 6, 13, 30).toISOString(), duration_min: 60 } as Item, now)).toBe('hoje'))
  it('tarefa de hoje que passou da hora continua em "para hoje"', () =>
    expect(bucketOf({ ...base, title: 'Lista', type: 'atividade', due_at: new Date(2026, 11, 6, 12).toISOString(), duration_min: 60 } as Item, now)).toBe('hoje'))
  it('aniversário que passou ganha o do ano que vem', () => {
    const n = nextBirthdays([{ ...base, title: 'Aniversário da Ana', type: 'aniversario', due_at: new Date(2026, 10, 2).toISOString(), duration_min: 1440 } as Item], now)
    expect(n).toHaveLength(1)
    expect(new Date(n[0].due_at).getFullYear()).toBe(2027)
  })
  it('não cria se já existe o próximo', () => {
    const a = { ...base, title: 'Ana', type: 'aniversario', duration_min: 1440 } as const
    expect(nextBirthdays([{ ...a, id: '1', due_at: new Date(2026, 10, 2).toISOString() } as Item, { ...a, id: '2', due_at: new Date(2027, 10, 2).toISOString() } as Item], now)).toHaveLength(0)
  })
})

import { itemStatus as st2 } from '../logic'
describe('conexão personalizada: enviada / feedback', () => {
  const b = { id: 'c', source: 'portal-do-curso', external_id: 'portal-1', title: 'Herança', type: 'atividade', due_at: new Date().toISOString(), duration_min: 120, status: 'feito', priority: 2, link: null, notes: null, needs_confirmation: false, completed_at: new Date().toISOString(), created_at: '', account: null, missed_reason: null, justification: null } as const
  it('enviada', () => expect(st2({ ...b, subtitle: 'Curso · POO · enviada' } as Item).text).toBe('enviada · aguardando feedback'))
  it('com atraso', () => expect(st2({ ...b, subtitle: 'Curso · POO · enviada com atraso' } as Item).tone).toBe('warn'))
  it('feedback com nota', () => expect(st2({ ...b, subtitle: 'Curso · POO · feedback · nota 9.5' } as Item).text).toBe('feedback do professor ✦ · nota 9.5'))
})
