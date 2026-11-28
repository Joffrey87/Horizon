import { describe, it, expect } from 'vitest'
import { confortTropGrand, fourchette, montantLigne, niveauLigne, texteFourchette, totauxListe } from './listes'

const l = (price_min: number | null, price_max: number | null, confort_min: number | null = null, confort_max: number | null = null) =>
  ({ price_min, price_max, confort_min, confort_max })

describe('niveau d’une ligne (part confort / prix, milieux des fourchettes)', () => {
  it('Essentiel sans part confort', () => expect(niveauLigne(l(100, null))).toBe('essentiel'))
  it('Essentiel jusqu’à 50 % inclus', () => {
    expect(niveauLigne(l(100, null, 50, null))).toBe('essentiel')
    expect(niveauLigne(l(100, null, 20, 30))).toBe('essentiel')
  })
  it('Confort au-delà de 50 %', () => {
    expect(niveauLigne(l(100, null, 51, null))).toBe('confort')
    expect(niveauLigne(l(80, 120, 60, 100))).toBe('confort') // 80 / 100
  })
  it('compare les milieux, pas les bornes', () => {
    expect(niveauLigne(l(100, 200, 40, 100))).toBe('essentiel') // 70 / 150 = 47 %
    expect(niveauLigne(l(100, 200, 80, 100))).toBe('confort') // 90 / 150 = 60 %
  })
  it('part confort seule (sans prix) : tout est confort', () => expect(niveauLigne(l(null, null, 30, null))).toBe('confort'))
  it('une part confort à 0 reste Essentiel', () => expect(niveauLigne(l(100, null, 0, null))).toBe('essentiel'))
})

describe('totaux', () => {
  it('sépare les prix des lignes Essentiel et Confort, en fourchettes', () => {
    const t = totauxListe([l(180, null), l(100, 140, 90, null), l(24, null, 10, null), l(null, null)])
    expect(t.essentiel).toEqual({ min: 204, max: 204 })
    expect(t.confort).toEqual({ min: 100, max: 140 })
    expect(t.total).toEqual({ min: 304, max: 344 })
  })
  it('une ligne sans prix ni confort ne compte pas ; la part confort seule tient lieu de prix', () => {
    expect(montantLigne(l(null, null))).toBeNull()
    expect(totauxListe([l(null, null, 30, 40)]).confort).toEqual({ min: 30, max: 40 })
  })
})

describe('affichage et cohérence', () => {
  it('« 3 € » ou « 3–5 € », décimales à la française', () => {
    expect(texteFourchette({ min: 3, max: 3 })).toBe('3 €')
    expect(texteFourchette({ min: 3, max: 5.5 })).toBe('3–5,50 € '.trim())
    expect(texteFourchette(null)).toBe('')
    expect(texteFourchette({ min: 0, max: 0 })).toBe('')
  })
  it('refuse une part confort supérieure au prix', () => {
    expect(confortTropGrand(fourchette(100, null), fourchette(120, null))).toBe(true)
    expect(confortTropGrand(fourchette(100, 150), fourchette(60, 150))).toBe(false)
    expect(confortTropGrand(null, fourchette(10, null))).toBe(false)
  })
})
