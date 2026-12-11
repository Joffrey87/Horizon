import { describe, expect, it } from 'vitest'
import { moisProgression, palier, partsRemplies, pointsProgression, recordProgression, repsObjectif } from './progression'
import type { SeanceFaite, SerieFaite } from './stockage'

const serie = (exerciceId: string, numero: number, kg: number, reps: number): SerieFaite =>
  ({ exerciceId, exerciceNom: exerciceId, numero, cible: '', kg, reps })
const seance = (id: string, debut: string, series: SerieFaite[]): SeanceFaite =>
  ({ id, seance: 'A', debut, fin: debut, dureeSec: 3600, notes: '', series })

describe('progression', () => {
  it('prend l’objectif haut de la 1re série de travail', () => {
    expect(repsObjectif('couche')).toBe(6)
    expect(repsObjectif('rowing')).toBe(12)
  })

  it('remplit les parts proportionnellement à l’objectif, plafonné à 6', () => {
    expect(partsRemplies(4, 6)).toBe(4)
    expect(partsRemplies(9, 12)).toBe(4.5)
    expect(partsRemplies(15, 12)).toBe(6)
  })

  it('donne la même couleur à 3 parts et moins, puis un palier par part', () => {
    expect([1, 2, 3, 4, 5, 6].map(palier)).toEqual([0, 0, 0, 1, 2, 3])
  })

  it('garde les séries 1 et 2, du plus ancien au plus récent', () => {
    const h = [
      seance('b', '2026-11-10T10:00:00Z', [serie('couche', 1, 75, 4), serie('couche', 2, 70, 8), serie('couche', 3, 60, 9)]),
      seance('a', '2026-11-01T10:00:00Z', [serie('couche', 1, 72.5, 5), serie('sdt', 1, 100, 5)]),
    ]
    const p = pointsProgression(h, 'couche')
    expect(p.map((x) => x.seanceId)).toEqual(['a', 'b', 'b'])
    expect(p.map((x) => x.kg)).toEqual([72.5, 75, 70])
  })

  it('n’affiche que les reps entières (4,5 → 4)', () => {
    const h = [seance('a', '2026-11-01T10:00:00Z', [serie('couche', 1, 90, 4.5)])]
    expect(pointsProgression(h, 'couche')[0]?.reps).toBe(4)
  })

  it('saute la séance sans l’exercice', () => {
    const h = [seance('a', '2026-11-01T10:00:00Z', [serie('sdt', 1, 100, 5)])]
    expect(pointsProgression(h, 'couche')).toEqual([])
  })

  it('montre une seule haltère pour les fentes', () => {
    const h = [seance('a', '2026-11-01T10:00:00Z', [serie('fentes', 1, 32, 10)])]
    expect(pointsProgression(h, 'fentes')[0]?.kg).toBe(16)
  })

  it('prend la charge la plus haute avec au moins 4 reps sur 6 (séries 1 et 2)', () => {
    const h = [
      seance('a', '2026-11-01T10:00:00Z', [serie('couche', 1, 70, 5), serie('couche', 2, 90, 6), serie('couche', 3, 95, 6)]),
      seance('b', '2026-11-10T10:00:00Z', [serie('couche', 1, 100, 1), serie('couche', 2, 85, 4)]),
      seance('c', '2026-11-20T10:00:00Z', [serie('couche', 1, 80, 3)]),
    ]
    const r = recordProgression(h, 'couche')
    expect(r?.kg).toBe(90)
    expect(r?.reps).toBe(6)
    expect(r?.seanceId).toBe('a')
  })

  it('applique le seuil proportionnellement pour 8-12 (8 reps sur 12)', () => {
    const h = [
      seance('a', '2026-11-01T10:00:00Z', [serie('rowing', 1, 70, 8)]),
      seance('b', '2026-11-10T10:00:00Z', [serie('rowing', 1, 80, 7)]),
    ]
    expect(recordProgression(h, 'rowing')?.kg).toBe(70)
  })

  it('tractions lestées : 4 reps minimum, même si la fourchette visée est plus haute', () => {
    const h = [
      seance('a', '2026-11-01T10:00:00Z', [serie('tractions', 1, 15, 10), serie('tractions', 2, 25, 4)]),
      seance('b', '2026-11-10T10:00:00Z', [serie('tractions', 1, 30, 3)]),
    ]
    expect(recordProgression(h, 'tractions')?.kg).toBe(25)
  })

  it('départage à charge égale par les reps', () => {
    const h = [
      seance('a', '2026-11-01T10:00:00Z', [serie('couche', 1, 75, 6)]),
      seance('b', '2026-11-10T10:00:00Z', [serie('couche', 1, 75, 4)]),
    ]
    expect(recordProgression(h, 'couche')?.reps).toBe(6)
  })

  describe('moisProgression', () => {
    const maintenant = new Date('2026-12-10T12:00:00')

    it('donne la charge haute à 4 reps mini, et le trait vers le max en dessous', () => {
      const h = [
        seance('a', '2026-02-06T10:00:00', [serie('couche', 1, 100, 1), serie('couche', 2, 90, 4.5), serie('couche', 3, 92.5, 5)]),
        seance('b', '2026-02-20T10:00:00', [serie('couche', 1, 85, 6)]),
      ]
      const [m] = moisProgression(h, 'couche', maintenant)
      expect([m?.haut.kg, m?.haut.reps, m?.plus?.kg, m?.plus?.reps]).toEqual([90, 4, 100, 1])
    })

    it('sans série à 4 reps, prend la plus haute et pas de trait', () => {
      const h = [seance('a', '2026-03-01T10:00:00', [serie('couche', 1, 80, 2), serie('couche', 2, 75, 3)])]
      const [m] = moisProgression(h, 'couche', maintenant)
      expect([m?.haut.kg, m?.plus]).toEqual([80, undefined])
    })

    it('saute les mois sans séance et ne remonte pas au-delà de 30 mois', () => {
      const h = [
        seance('a', '2024-01-05T10:00:00', [serie('couche', 1, 60, 5)]),
        seance('b', '2026-06-05T10:00:00', [serie('couche', 1, 80, 5)]),
        seance('c', '2026-08-05T10:00:00', [serie('couche', 1, 82.5, 5)]),
      ]
      expect(moisProgression(h, 'couche', maintenant).map((m) => m.haut.kg)).toEqual([80, 82.5])
    })
  })
})
