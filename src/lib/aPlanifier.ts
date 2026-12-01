// Listes « À planifier » de l'Agenda (colonne de gauche des vues Semaine et Mois) : règles pures.
// Une liste COMMUNE (la même dans toutes les vues), une liste par semaine (vue Semaine) et une par mois (vue Mois).
// Tout vit dans un layout (projection `temps-aplanifier`) : retrouvé sur tous les appareils, jamais dans le dépôt.
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { Task } from './types'

export const PROJECTION_APLANIFIER = 'temps-aplanifier'
const GARDER_SEMAINES = 10
const GARDER_MOIS = 6

/** Ce qu'un évènement renvoyé de l'Agenda vers la liste garde pour être reposé tel quel (sauf la date). */
export interface ModeleTache {
  title: string
  domain_id: string | null
  project_id: string | null
  duration_min: number | null
  /** Nombre de jours après le premier (évènement sur plusieurs jours) ; 0 = un seul jour. */
  jours: number
  is_task: boolean
  importance: number | null
  urgence: number | null
  notable: boolean
  location: string | null
  notes: string | null
}

export interface ElementListe { id: string; texte: string; fait: boolean; tache?: ModeleTache }

/** Quelle liste : la commune, celle d'une semaine (lundi 'AAAA-MM-JJ') ou celle d'un mois ('AAAA-MM'). */
export type SourceListe = 'commun' | `semaine:${string}` | `mois:${string}`

export interface DonneesAPlanifier {
  commun?: ElementListe[]
  semaines?: Record<string, ElementListe[]>
  mois?: Record<string, ElementListe[]>
}

const tableau = (v: unknown): ElementListe[] => (Array.isArray(v) ? (v as ElementListe[]) : [])

export function lireListe(data: unknown, source: SourceListe): ElementListe[] {
  const d = (data ?? {}) as DonneesAPlanifier
  if (source === 'commun') return tableau(d.commun)
  const [type, cle] = source.split(':') as ['semaine' | 'mois', string]
  return tableau((type === 'semaine' ? d.semaines : d.mois)?.[cle])
}

/** Données avec la liste `source` remplacée ; les semaines (10) et mois (6) les plus anciens sont oubliés. */
export function avecListe(data: unknown, source: SourceListe, liste: ElementListe[]): DonneesAPlanifier {
  const d = { ...((data ?? {}) as DonneesAPlanifier) }
  if (source === 'commun') return { ...d, commun: liste }
  const [type, cle] = source.split(':') as ['semaine' | 'mois', string]
  const champ = type === 'semaine' ? 'semaines' : 'mois'
  const garder = type === 'semaine' ? GARDER_SEMAINES : GARDER_MOIS
  const table: Record<string, ElementListe[]> = { ...(d[champ] ?? {}), [cle]: liste }
  for (const k of Object.keys(table).sort().slice(0, -garder)) delete table[k]
  return { ...d, [champ]: table }
}

/** Un évènement de l'Agenda peut-il rejoindre la liste ? Pas une récurrence, ni ce qui vient d'un agenda synchronisé
 *  (Google, CAPS, Céleste : la synchro le recréerait). */
export const renvoyableEnListe = (t: Task) => !t.is_recurring && !/source:/.test(t.notes ?? '')

/** Ce que la liste garde d'un évènement renvoyé. */
export function modeleDeTache(t: Task): ModeleTache {
  return {
    title: t.title,
    domain_id: t.domain_id ?? null,
    project_id: t.project_id ?? null,
    duration_min: t.duration_min ?? null,
    jours: t.scheduled_date && t.end_date ? Math.max(0, differenceInCalendarDays(parseISO(t.end_date), parseISO(t.scheduled_date))) : 0,
    is_task: t.is_task,
    importance: t.importance ?? null,
    urgence: t.urgence ?? null,
    notable: t.notable ?? false,
    location: t.location ?? null,
    notes: t.notes ?? null,
  }
}

/** Élément déposé sur un jour → tâche « modèle » pour pré-remplir la fenêtre de création (date = jour visé). */
export function tacheDepuisElement(el: ElementListe, jour: string): Partial<Task> {
  const m = el.tache
  if (!m) return { title: el.texte, scheduled_date: jour }
  const { jours, ...reste } = m
  return { ...reste, title: m.title || el.texte, scheduled_date: jour, end_date: jours > 0 ? format(addDays(parseISO(jour), jours), 'yyyy-MM-dd') : null }
}

/** Charge utile d'un élément glissé hors de la liste (porté dans `id` du glisser-déposer de l'Agenda). */
export interface ElementGlisse { source: SourceListe; id: string }
export const encoderGlisse = (g: ElementGlisse) => JSON.stringify(g)
export function decoderGlisse(id: string): ElementGlisse | null {
  try {
    const g = JSON.parse(id) as ElementGlisse
    return g && typeof g.id === 'string' && typeof g.source === 'string' ? g : null
  } catch { return null }
}
