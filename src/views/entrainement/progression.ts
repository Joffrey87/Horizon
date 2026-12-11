// ================================================================
// Entraînement — section « Progression » : par mois, la charge la plus haute tenue
// avec au moins 4 parts (séries 1 et 2 de chaque séance), et le max en dessous.
// Règles pures (testées dans progression.test.ts).
// ================================================================
import { parseISO } from 'date-fns'
import { EXERCICES, type ExerciceId } from './programme'
import type { SeanceFaite } from './stockage'

/** Les gros exercices suivis (ordre d'affichage). */
export const GROS_EXERCICES: ExerciceId[] = ['couche', 'tractions', 'sdt', 'militaire', 'rowing', 'incline', 'fentes']

/** Nombre de parts de l'anneau. */
export const PARTS = 6

/** Couleurs des paliers : 3 reps (parts) et moins, 4, 5, 6. */
export const PALIERS = ['#f3d98a', '#f2a600', '#e8742c', '#b8431a'] as const

/** Couleurs des mêmes paliers pour le passé (bleu-gris, pour le distinguer du récent). */
export const PALIERS_PASSE = ['#b9c7d6', '#8ba7c4', '#5d86b3', '#3a649a'] as const

/** Récent = ces derniers mois (couleurs chaudes) ; avant, bleu-gris. */
export const MOIS_RECENT = 3
/** Le graphique couvre au plus ces derniers mois (sans défilement). */
export const MOIS_MAX = 30

export interface PointProgression {
  seanceId: string
  /** Date ISO de début de séance. */
  date: string
  /** Charge (ou lest) de la série ; fentes : une seule haltère. */
  kg: number
  /** Répétitions entières (4,5 → 4). */
  reps: number
  /** Parts remplies sur 6 (proportionnel à l'objectif haut de la fourchette). */
  parts: number
}

export interface RecordProgression {
  exerciceId: ExerciceId
  nom: string
  kg: number
  reps: number
  date: string
  seanceId: string
}

/** Haut de la fourchette de la 1re série de travail (4-6 → 6, 8-12 → 12). */
export function repsObjectif(id: ExerciceId): number {
  const ex = EXERCICES[id] as { series: { echauffement?: boolean; max?: number }[] }
  return ex.series.find((s) => !s.echauffement)?.max ?? PARTS
}

/** Les fentes se font avec deux haltères : on montre la charge d'une seule. */
const chargeAffichee = (id: ExerciceId, kg: number) => (id === 'fentes' ? Math.round((kg / 2) * 10) / 10 : kg)

/** Parts remplies : reps / objectif × 6, plafonné à 6. */
export const partsRemplies = (reps: number, objectif: number) =>
  Math.max(0, Math.min(PARTS, (reps / objectif) * PARTS))

/** Indice de palier (0 à 3) : 3 parts et moins = même couleur, puis 4, 5, 6. */
export const palier = (parts: number) => Math.min(Math.max(Math.round(parts), 3), PARTS) - 3

/** Séries comptées : la 1re et la 2e de chaque séance. */
const SERIES_COMPTEES = 2

/** Séries retenues d'un exercice (1re et 2e de chaque séance), du plus ancien au plus récent. */
export function pointsProgression(historique: SeanceFaite[], id: ExerciceId): PointProgression[] {
  const objectif = repsObjectif(id)
  const points: PointProgression[] = []
  for (const s of historique) {
    for (const x of s.series) {
      if (x.exerciceId !== id || x.numero > SERIES_COMPTEES || x.cote != null) continue
      const reps = Math.floor((x.reps ?? 0) + 1e-9)
      if (reps < 1) continue
      points.push({ seanceId: s.id, date: s.debut, kg: chargeAffichee(id, x.kg ?? 0), reps, parts: partsRemplies(reps, objectif) })
    }
  }
  return points.sort((a, b) => a.date.localeCompare(b.date))
}

/** Parts minimales pour qu'une série compte comme record (4 reps sur 6, soit 8 sur 12). */
export const PARTS_RECORD = 4

/**
 * Reps minimales pour qu'une série compte : 4 sur 6 (8 sur 12, proportionnel) ;
 * tractions lestées : 4 reps tout court, quelle que soit la fourchette visée.
 */
export const repsMiniRecord = (id: ExerciceId) =>
  id === 'tractions' ? 4 : Math.ceil((PARTS_RECORD / PARTS) * repsObjectif(id) - 1e-9)

/** Meilleure des séries : charge la plus haute, puis reps, puis la plus récente. */
const meilleure = (liste: PointProgression[]) =>
  liste.reduce((x, y) => (y.kg > x.kg || (y.kg === x.kg && y.reps >= x.reps) ? y : x))

/**
 * Record d'un exercice : la charge la plus haute tenue avec au moins 4 reps sur 6
 * (proportionnel pour 8-12), sur les séries 1 et 2. À charge égale, plus de reps,
 * puis la séance la plus récente.
 */
export function recordProgression(historique: SeanceFaite[], id: ExerciceId): RecordProgression | undefined {
  const mini = repsMiniRecord(id)
  const bons = pointsProgression(historique, id).filter((p) => p.kg > 0 && p.reps >= mini)
  if (bons.length === 0) return undefined
  const m = meilleure(bons)
  return { exerciceId: id, nom: EXERCICES[id].nom, kg: m.kg, reps: m.reps, date: m.date, seanceId: m.seanceId }
}

export const recordsProgression = (historique: SeanceFaite[]): RecordProgression[] =>
  GROS_EXERCICES.flatMap((id) => recordProgression(historique, id) ?? [])

export interface MoisProgression {
  /** Mois sur une échelle continue (année × 12 + mois). */
  mois: number
  /** Charge la plus haute du mois avec au moins 4 parts (à défaut, la plus haute tout court). */
  haut: PointProgression
  /** Charge maximale du mois faite avec moins de 4 parts, si elle dépasse `haut` (le trait au-dessus). */
  plus?: PointProgression
}

export const cleMois = (d: Date) => d.getFullYear() * 12 + d.getMonth()

/** Un résumé par mois (les mois sans séance sont absents), sur les MOIS_MAX derniers mois. */
export function moisProgression(historique: SeanceFaite[], id: ExerciceId, maintenant: Date = new Date()): MoisProgression[] {
  const premier = cleMois(maintenant) - MOIS_MAX + 1
  const parMois = new Map<number, PointProgression[]>()
  for (const p of pointsProgression(historique, id)) {
    const cle = cleMois(parseISO(p.date))
    if (cle < premier) continue
    parMois.set(cle, [...(parMois.get(cle) ?? []), p])
  }
  return [...parMois.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([mois, liste]) => {
      const bons = liste.filter((p) => p.reps >= repsMiniRecord(id))
      const haut = meilleure(bons.length ? bons : liste)
      const max = meilleure(liste)
      return { mois, haut, plus: bons.length && max.kg > haut.kg ? max : undefined }
    })
}
