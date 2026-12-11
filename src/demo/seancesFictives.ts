// ================================================================
// Démo : séances fictives, uniquement si l'adresse porte `?seances=30`
// (pour juger le rendu de « Progression » sur un historique fourni).
// Sans ce paramètre la démo reste vierge. Rien n'est réel ni envoyé.
// ================================================================
import { subDays } from 'date-fns'
import type { SeanceFaite, SerieFaite } from '../views/entrainement/stockage'

const serie = (exerciceId: string, exerciceNom: string, kg: number, reps: number): SerieFaite =>
  ({ exerciceId, exerciceNom, numero: 1, cible: '', kg, reps })

/** `n` séances A/B en alternance, une tous les 3 jours, la plus récente hier. */
export function seancesFictives(n: number, aujourdhui = new Date()): SeanceFaite[] {
  const arrondi = (kg: number) => Math.round(kg / 2.5) * 2.5
  return Array.from({ length: n }, (_, k) => {
    const i = n - 1 - k // 0 = la plus ancienne
    const debut = subDays(aujourdhui, (k + 1) * 3)
    debut.setHours(18, 0, 0, 0)
    const bruit = ((i * 7) % 5) - 2
    const reps = (a: number, b: number) => a + ((i * 3 + b) % 4) // 4 à 7 / 8 à 11 selon a
    const series = i % 2 === 0
      ? [
          serie('couche', 'Développé couché', arrondi(60 + i * 0.7 + bruit * 1.4), 3 + ((i * 5) % 4)),
          serie('tractions', 'Tractions lestées', arrondi(5 + i * 0.35 + bruit * 0.6), reps(8, 1)),
          serie('sdt', 'Soulevé de terre', arrondi(90 + i * 1.1 + bruit * 1.8), 3 + ((i * 3) % 4)),
        ]
      : [
          serie('militaire', 'Développé militaire', arrondi(35 + i * 0.5 + bruit), 3 + ((i * 7) % 4)),
          serie('rowing', 'Rowing barre', arrondi(55 + i * 0.7 + bruit * 1.2), reps(8, 2)),
          serie('incline', 'Développé incliné', arrondi(45 + i * 0.6 + bruit), reps(8, 0)),
          serie('fentes', 'Fentes haltères (par côté)', arrondi(14 + i * 0.2 + bruit), reps(9, 1)),
        ]
    const fin = new Date(debut.getTime() + 4500_000)
    return { id: `demo-${i}`, seance: i % 2 === 0 ? 'A' : 'B', debut: debut.toISOString(), fin: fin.toISOString(), dureeSec: 4500, notes: '', series }
  })
}
