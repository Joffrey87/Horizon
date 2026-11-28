import { describe, it, expect } from 'vitest'
import { confortTropGrand, essentielDe, fourchette, montantLigne, niveauLigne, partConfortAmbre, partsBarre, texteColonne, texteFourchette, textePartConfort, totauxListe } from './listes'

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
  it('le confort du pied est la somme des parts, l’essentiel le reste, le total inchangé', () => {
    // 180 (sans part) + 100–140 (part 90) + 24 (part 10, ligne pourtant Essentiel)
    const t = totauxListe([l(180, null), l(100, 140, 90, null), l(24, null, 10, null), l(null, null)])
    expect(t.total).toEqual({ min: 304, max: 344 })
    expect(t.confort).toEqual({ min: 100, max: 100 }) // 90 + 10, pas le prix des lignes « Confort »
    expect(t.essentiel).toEqual({ min: 204, max: 244 })
  })
  it('une ligne Essentiel avec une petite part confort la verse bien au total Confort', () => {
    const t = totauxListe([l(24, null, 5, null)])
    expect(t.total).toEqual({ min: 24, max: 24 })
    expect(t.confort).toEqual({ min: 5, max: 5 })
    expect(t.essentiel).toEqual({ min: 19, max: 19 })
  })
  it('une ligne sans prix ni confort ne compte pas ; la part confort seule tient lieu de prix', () => {
    expect(montantLigne(l(null, null))).toBeNull()
    const t = totauxListe([l(null, null, 30, 40)])
    expect(t.confort).toEqual({ min: 30, max: 40 })
    expect(t.total).toEqual({ min: 30, max: 40 })
    expect(t.essentiel).toEqual({ min: 0, max: 0 })
  })
})

describe('part essentiel d’une ligne', () => {
  it('égale le prix en l’absence de part confort', () => {
    expect(essentielDe(l(180, null))).toEqual({ min: 180, max: 180 })
  })
  it('soustrait la part confort, y compris en fourchette', () => {
    expect(essentielDe(l(24, null, 5, null))).toEqual({ min: 19, max: 19 })
    expect(essentielDe(l(200, 280, 140, 200))).toEqual({ min: 60, max: 80 })
  })
  it('vaut 0 si tout le montant est du confort (pas de prix, ou part égale au prix)', () => {
    expect(essentielDe(l(null, null, 30, 40))).toEqual({ min: 0, max: 0 })
    expect(essentielDe(l(100, null, 100, null))).toEqual({ min: 0, max: 0 })
  })
  it('reste nulle sans prix ni confort', () => expect(essentielDe(l(null, null))).toBeNull())
})

describe('parts de la barre', () => {
  it('une ligne sans confort est toute essentielle', () => {
    expect(partsBarre({ min: 180, max: 180 }, null)).toEqual({ essentiel: 1, confort: 0 })
  })
  it('répartit selon les milieux, pas les bornes', () => {
    const p = partsBarre({ min: 60, max: 80 }, { min: 140, max: 200 })
    expect(p.essentiel).toBeCloseTo(70 / 240)
    expect(p.confort).toBeCloseTo(170 / 240)
  })
  it('une part confort seule remplit la barre', () => {
    expect(partsBarre({ min: 0, max: 0 }, { min: 30, max: 40 })).toEqual({ essentiel: 0, confort: 1 })
  })
  it('sans montant : barre vide', () => {
    expect(partsBarre(null, null)).toEqual({ essentiel: 0, confort: 0 })
  })
})

describe('affichage et cohérence', () => {
  it('« 3 € » ou « 3–5 € », décimales à la française', () => {
    expect(texteFourchette({ min: 3, max: 3 })).toBe('3 €')
    expect(texteFourchette({ min: 3, max: 5.5 })).toBe('3–5,50 € '.trim())
    expect(texteFourchette(null)).toBe('')
    expect(texteFourchette({ min: 0, max: 0 })).toBe('')
    expect(texteColonne(null)).toBe('—')
    expect(texteColonne({ min: 0, max: 0 })).toBe('—')
    expect(texteColonne({ min: 19, max: 19 })).toBe('19 €')
    expect(textePartConfort({ min: 20, max: 20 })).toBe('(20 €)')
    expect(textePartConfort({ min: 20, max: 30 })).toBe('(20–30 €)')
    expect(textePartConfort(null)).toBe('—')
    expect(textePartConfort({ min: 0, max: 0 })).toBe('—')
  })
  it('montant Part confort en ambre dès 50 % (milieux), pas en dessous', () => {
    expect(partConfortAmbre({ min: 100, max: 100 }, { min: 49, max: 49 })).toBe(false)
    expect(partConfortAmbre({ min: 100, max: 100 }, { min: 50, max: 50 })).toBe(true)
    expect(partConfortAmbre({ min: 100, max: 100 }, { min: 51, max: 51 })).toBe(true)
    expect(partConfortAmbre({ min: 80, max: 120 }, { min: 40, max: 60 })).toBe(true) // 50 / 100
    expect(partConfortAmbre({ min: 100, max: 200 }, { min: 40, max: 100 })).toBe(false) // 70 / 150
    expect(partConfortAmbre({ min: 180, max: 180 }, null)).toBe(false)
    expect(partConfortAmbre(null, { min: 30, max: 40 })).toBe(true)
  })
  it('refuse une part confort supérieure au prix', () => {
    expect(confortTropGrand(fourchette(100, null), fourchette(120, null))).toBe(true)
    expect(confortTropGrand(fourchette(100, 150), fourchette(60, 150))).toBe(false)
    expect(confortTropGrand(null, fourchette(10, null))).toBe(false)
  })
})
