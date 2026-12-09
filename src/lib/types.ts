export type BuiltinSource = 'gmail' | 'gcal' | 'notion' | 'manual'
/** origem do prazo: uma das prontas ou o id de uma conexão personalizada (conector) */
export type Source = BuiltinSource | (string & {})
export const isBuiltinSource = (s: string): s is BuiltinSource => s === 'gmail' || s === 'gcal' || s === 'notion' || s === 'manual'
export type ItemType = 'prova' | 'atividade' | 'assessment' | 'evento' | 'entrevista' | 'aula' | 'aniversario' | 'outro'
/** perdido = "não consegui" (com motivo e justificativa) */
export type Status = 'pendente' | 'feito' | 'perdido' | 'ignorado'
export type Priority = 1 | 2 | 3 // 1 alta, 2 média, 3 baixa
export type ThemeName = 'claro' | 'escuro' | 'laranja'

export type Item = {
  id: string
  source: Source
  external_id: string | null
  title: string
  subtitle: string | null
  type: ItemType
  due_at: string // ISO
  duration_min: number
  status: Status
  priority: Priority
  link: string | null
  notes: string | null
  needs_confirmation: boolean
  completed_at: string | null
  created_at: string
  /** e-mail da conta de onde veio (Gmail/Agenda) */
  account: string | null
  /** quando status = perdido */
  missed_reason: MissedReason | null
  justification: string | null
  /** curso (aba Estudos); vazio = o Flick descobre sozinho (ver lib/courses.ts) */
  course?: string | null
  /** horário que você marcou para fazer (coluna "fazendo" do quadro) */
  planned_at?: string | null
}

/** um bloco de foco do cronômetro (pomodoro) */
export type StudySession = {
  id: string
  item_id: string | null
  course: string | null
  started_at: string
  minutes: number
}

export type NewItem = Pick<Item, 'title' | 'type' | 'due_at' | 'duration_min' | 'priority'> &
  Partial<Pick<Item, 'link' | 'notes' | 'source' | 'subtitle' | 'course'>>

/** Item vindo de uma integração (Gmail, Agenda, Notion) — identificado por external_id. */
export type ExternalItem = NewItem & Pick<Item, 'source' | 'external_id' | 'account'> &
  Partial<Pick<Item, 'needs_confirmation' | 'status' | 'completed_at'>>

export type CustomRule = {
  id: string
  name: string
  field: 'from' | 'subject'
  contains: string
  type: ItemType
  priority: Priority
  on: boolean
  /** só vale para esta conta (e-mail); vazio = todas */
  account?: string | null
}

export type Settings = {
  theme: ThemeName
  dailySummary: { on: boolean; time: string }
  quiet: { on: boolean; from: string; to: string }
  desktopNotify: boolean
  /** nome na saudação do Início ("bom dia, ___!") */
  displayName?: string
  /** sons fofinhos (concluir flick, fim do foco e da pausa); ausente = ligado */
  sounds?: boolean
  /** som de clique nos botões; ausente = ligado */
  clickSound?: boolean
  autostart: boolean
  heavyWeekHours: number
  /** maior sequência de dias em dia já alcançada */
  recordStreak: number
  /** minutos antes do prazo; 0 = assim que chegar */
  leadTimes: Record<ItemType, number[]>
  detector: { on: boolean; keywords: string[]; platforms: string[]; ignore: string[] }
  rules: CustomRule[]
  /** de quantos em quantos minutos o PC busca Gmail, Agenda e Notion */
  syncMinutes?: number
  /** Spotify (Web API, celular): client id + refresh token */
  spotify?: import('./spotify').SpotifyCfg | null
  /** cursos da aba Estudos */
  courses?: import('./courses').Course[]
  /** trilhas de estudo (aba Estudos) */
  trails?: import('./trails').Trail[]
  /** metas de páginas (laboratório de leituras) */
  readingGoals?: import('./books').ReadingGoals
  /** chave grátis do Google Books (para não depender da cota compartilhada) */
  googleBooksKey?: string | null
  /** edições em série (aula toda terça etc.), ver lib/series.ts */
  seriesRules?: import('./series').SeriesRule[]
  /** "termina em" de séries da Agenda sem fim: chave da série → último dia AAAA-MM-DD (ver lib/series.ts) */
  seriesEnds?: Record<string, string>
  /** atividades em andamento no quadro de Estudos: id → quando foi colocada lá */
  inProgress?: Record<string, string>
  /** "minha nota" de cada flick (id → texto); separada das anotações que vêm da origem */
  itemNotes?: Record<string, string>
}

export type MissedReason = 'sem_tempo' | 'esqueci' | 'imprevisto' | 'saude' | 'tecnico' | 'mudei' | 'outro'
export const MISSED_REASONS: Record<MissedReason, { label: string; tip: string }> = {
  sem_tempo: { label: 'sem tempo', tip: 'Começar mais cedo ajuda: o "comece até" existe para isso. Vale também estimar durações um pouco maiores.' },
  esqueci: { label: 'esqueci', tip: 'Que tal ligar mais avisos de antecedência em ajustes?' },
  imprevisto: { label: 'imprevisto', tip: 'Imprevistos acontecem. Tudo bem.' },
  saude: { label: 'saúde', tip: 'Cuidar de você vem antes de qualquer prazo. ♥' },
  tecnico: { label: 'problema técnico', tip: 'Testar o link ou o sistema com antecedência pode evitar sustos.' },
  mudei: { label: 'mudei de ideia', tip: 'Se não fazia mais sentido, tudo bem deixar ir.' },
  outro: { label: 'outro', tip: '' },
}
/** "não consegui" ou, para eventos, "não fui" */
/** evento e aula são compromissos: têm hora marcada, não são tarefas para "fazer" */
export const isEventType = (t: ItemType) => t === 'evento' || t === 'entrevista' || t === 'aula' || t === 'aniversario'
/** evento que começa com "entrevista" vira do tipo entrevista */
export function autoType(title: string, type: ItemType): ItemType {
  return type === 'evento' && /^entrevista\b/i.test(title.trim()) ? 'entrevista' : type
}
export const missedVerb = (t: ItemType) => (t === 'aniversario' ? 'não dei parabéns' : isEventType(t) ? 'não fui' : 'não consegui')
/** texto do check: feito / fui / dei parabéns */
export const doneVerb = (t: ItemType) => (t === 'aniversario' ? 'dei parabéns' : isEventType(t) ? 'fui' : 'feito')
/** nome do campo de data no formulário */
export const DUE_LABEL: Record<ItemType, string> = {
  prova: 'data da prova', atividade: 'entrega', assessment: 'entrega', evento: 'data do evento', entrevista: 'data da entrevista', aula: 'data da aula', aniversario: 'data do aniversário', outro: 'entrega',
}

export const TYPE_LABEL: Record<ItemType, string> = {
  prova: 'prova', atividade: 'atividade', assessment: 'assessment', evento: 'evento', entrevista: 'entrevista', aula: 'aula', aniversario: 'aniversário', outro: 'outro',
}
export const TYPE_ICON = {
  prova: 'book', atividade: 'pencil', assessment: 'briefcase', evento: 'clock', entrevista: 'chat', aula: 'board', aniversario: 'cake', outro: 'star',
} as const
export const PRIORITY_LABEL: Record<Priority, string> = { 1: 'alta', 2: 'média', 3: 'baixa' }
export const PRIORITY_COLOR: Record<Priority, string> = { 1: 'var(--late)', 2: 'var(--warn)', 3: 'var(--muted)' }
export const SOURCE_LABEL: Record<BuiltinSource, string> = { gmail: 'GMAIL', gcal: 'AGENDA', notion: 'NOTION', manual: 'MANUAL' }
export const sourceLabel = (s: Source) => (isBuiltinSource(s) ? SOURCE_LABEL[s] : s.toUpperCase())

export const DEFAULT_SETTINGS: Settings = {
  theme: 'claro',
  dailySummary: { on: true, time: '07:00' },
  quiet: { on: true, from: '23:00', to: '07:00' },
  desktopNotify: true,
  sounds: true,
  clickSound: true,
  autostart: true,
  heavyWeekHours: 10,
  recordStreak: 0,
  leadTimes: {
    prova: [7 * 1440, 2 * 1440, 1440],
    atividade: [2 * 1440, 1440],
    assessment: [0, 1440, 180],
    evento: [60],
    entrevista: [1440, 60],
    aula: [30],
    aniversario: [1440, -540], // véspera e no dia às 9h
    outro: [1440],
  },
  detector: {
    on: true,
    keywords: ['processo seletivo', 'assessment', 'estágio', 'vaga', 'teste técnico', 'entrevista', 'case', 'trainee'],
    platforms: ['Gupy', 'Kenoby', 'Solides', 'HackerRank', 'Greenhouse', 'Lever', 'Workday'],
    ignore: ['newsletter', 'vagas recomendadas', 'promoção'],
  },
  rules: [
    { id: 'r1', name: 'Faculdade (exemplo: troque pelo e-mail da sua)', field: 'from', contains: '@suafaculdade.edu.br', type: 'atividade', priority: 2, on: false },
    { id: 'r2', name: 'Eventos e palestras', field: 'subject', contains: 'palestra', type: 'evento', priority: 3, on: false },
  ],
}
