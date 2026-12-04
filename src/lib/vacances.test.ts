import { describe, it, expect } from 'vitest'
import { avancement, ecartDecoupe, enEuros, erreurDecoupe, partsEgales, payeParDepuisCompte, reglement, tauxVersEuro, totauxParCategorie, totauxParPersonne, totalSejour, trierSejours } from './vacances'
import type { CategorieVac, DepenseVac, Sejour } from './vacances'

const d = (montant: number, pour: DepenseVac['pour'], paye_par: DepenseVac['paye_par'], categorie_id = 'c1'): DepenseVac => ({
  id: Math.random().toString(), sejour_id: 's', categorie_id, libelle: 'x', montant, date: '2026-07-01', pour, paye_par,
  devise: 'EUR', montant_origine: montant, taux: 1, operation_id: null, ordre: 0,
})
const cats: CategorieVac[] = [{ id: 'c1', sejour_id: 's', nom: 'A', budget: null, ordre: 0 }, { id: 'c2', sejour_id: 's', nom: 'B', budget: null, ordre: 1 }]

describe('totaux', () => {
  it('total séjour sans erreur de flottant', () => expect(totalSejour([d(0.1, 'couple', 'joffrey'), d(0.2, 'couple', 'joffrey')])).toBe(0.3))
  it('par catégorie, y compris vide', () => {
    expect(totauxParCategorie(cats, [d(10, 'couple', 'joffrey'), d(5, 'joffrey', 'joffrey', 'c2'), d(2.5, 'joffrey', 'joffrey')])).toEqual({ c1: 12.5, c2: 5 })
  })
  it('par personne', () => {
    expect(totauxParPersonne([d(10, 'couple', 'joffrey'), d(4, 'honorine', 'honorine'), d(6, 'joffrey', 'honorine')])).toEqual({ couple: 10, honorine: 4, joffrey: 6 })
  })
})

describe('règlement', () => {
  it('couple payé par Joffrey : Honorine doit la moitié', () => {
    expect(reglement([d(100, 'couple', 'joffrey')])).toEqual({ debiteur: 'honorine', creancier: 'joffrey', montant: 50 })
  })
  it('« pour Honorine » payé par Joffrey : Honorine doit tout', () => {
    expect(reglement([d(30, 'honorine', 'joffrey')])).toEqual({ debiteur: 'honorine', creancier: 'joffrey', montant: 30 })
  })
  it('« pour Joffrey » payé par Joffrey : rien à régler', () => {
    expect(reglement([d(30, 'joffrey', 'joffrey')]).montant).toBe(0)
  })
  it('« pour Joffrey » payé par Honorine : Joffrey doit tout', () => {
    expect(reglement([d(20, 'joffrey', 'honorine')])).toEqual({ debiteur: 'joffrey', creancier: 'honorine', montant: 20 })
  })
  it('compensation entre dépenses', () => {
    const r = reglement([d(100, 'couple', 'joffrey'), d(60, 'couple', 'honorine')]) // J avance 100, H 60 ; chacun doit 80
    expect(r).toEqual({ debiteur: 'honorine', creancier: 'joffrey', montant: 20 })
  })

  it('payé par Commun : aucune dette, quel que soit « pour qui »', () => {
    expect(reglement([d(200, 'couple', 'commun')])).toEqual({ debiteur: null, creancier: null, montant: 0 })
    expect(reglement([d(80, 'honorine', 'commun')]).montant).toBe(0)
    expect(reglement([d(50, 'joffrey', 'commun')]).montant).toBe(0)
  })
  it('payé par Commun exclu du règlement, les autres lignes inchangées', () => {
    // 200 couple Commun (ignoré) + 40 pour Honorine payé par Joffrey → Honorine doit 40
    expect(reglement([d(200, 'couple', 'commun'), d(40, 'honorine', 'joffrey')])).toEqual({ debiteur: 'honorine', creancier: 'joffrey', montant: 40 })
  })
  it('équilibré', () => expect(reglement([d(100, 'couple', 'joffrey'), d(100, 'couple', 'honorine')])).toEqual({ debiteur: null, creancier: null, montant: 0 }))
  it('centime impair : jamais perdu', () => {
    // 0,01 € couple payé par Honorine : part Joffrey = 1 c (arrondi haut) → Joffrey doit 0,01
    expect(reglement([d(0.01, 'couple', 'honorine')]).montant).toBe(0.01)
    expect(reglement([d(10.01, 'couple', 'joffrey')]).montant).toBe(5)
  })
})

describe('budget', () => {
  it('reste et dépassement', () => {
    expect(avancement(80, 100)).toEqual({ reste: 20, part: 0.8, depasse: false })
    expect(avancement(120, 100)).toEqual({ reste: -20, part: 1, depasse: true })
    expect(avancement(10, null)).toBeNull()
  })
})

describe('devises', () => {
  it('conversion arrondie au centime', () => expect(enEuros(12, 0.92)).toBe(11.04))
  it('EUR : taux 1', async () => expect(await tauxVersEuro('EUR')).toBe(1))
  it('taux lu depuis la source', async () => {
    const f = (async () => ({ ok: true, json: async () => ({ rates: { EUR: 0.93 } }) })) as unknown as typeof fetch
    expect(await tauxVersEuro('USD', f)).toBe(0.93)
  })
  it('source indisponible → null', async () => {
    expect(await tauxVersEuro('USD', (async () => { throw new Error('x') }) as unknown as typeof fetch)).toBeNull()
  })
})

describe('découpage d’une opération', () => {
  const p = (montant: number, libelle = 'a') => ({ libelle, montant, categorie_id: 'c1', pour: 'couple' as const, paye_par: 'joffrey' as const })
  it('écart', () => expect(ecartDecoupe(-84.2, [p(50), p(30)])).toBe(4.2))
  it('valide quand la somme tombe juste (montant bancaire négatif)', () => expect(erreurDecoupe(-84.2, [p(50), p(34.2)])).toBeNull())
  it('reste à répartir', () => expect(erreurDecoupe(84.2, [p(50)])).toBe('Il reste 34,20 € à répartir.'))
  it('dépassement', () => expect(erreurDecoupe(10, [p(6), p(6)])).toBe('Les lignes dépassent l’opération de 2,00 €.'))
  it('libellé requis', () => expect(erreurDecoupe(10, [p(10, ' ')])).toMatch(/libellé/))
  it('parts égales avec reste', () => {
    expect(partsEgales(-10, 3)).toEqual([3.34, 3.33, 3.33])
    expect(partsEgales(10, 3).reduce((s, x) => s + Math.round(x * 100), 0)).toBe(1000)
  })
})

it('séjours du plus récent au plus ancien', () => {
  const s = (id: string, debut: string) => ({ id, nom: id, debut, fin: debut, budget: null, icone: null, image: null }) as Sejour
  expect(trierSejours([s('a', '2025-07-01'), s('b', '2026-02-01')]).map((x) => x.id)).toEqual(['b', 'a'])
})

describe('payé par depuis le compte', () => {
  it('compte joint → Commun', () => expect(payeParDepuisCompte('commun')).toBe('commun'))
  it('compte d’Honorine → Honorine', () => expect(payeParDepuisCompte('honorine')).toBe('honorine'))
  it('compte de Joffrey, ou inconnu → Joffrey', () => {
    expect(payeParDepuisCompte('joffrey')).toBe('joffrey')
    expect(payeParDepuisCompte(undefined)).toBe('joffrey')
    expect(payeParDepuisCompte(null)).toBe('joffrey')
  })
})
