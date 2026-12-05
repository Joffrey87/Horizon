import { describe, it, expect } from 'vitest'
import { anneauJourDepasse, avancement, aujourdhuiLocal, dateDepenseParDefaut, horsBudgetJour, joursDuSejour, lettreJour, ratioAnneauJour, restantParJour, texteAnneauJour, totauxParJour, trierDepenses, depensesDuJour, ecartDecoupe, enEuros, erreurDecoupe, partsEgales, payeParDepuisCompte, reglement, tauxVersEuro, totauxParCategorie, totauxParPersonne, totalSejour, trierSejours } from './vacances'
import type { CategorieVac, DepenseVac, Sejour } from './vacances'

const d = (montant: number, pour: DepenseVac['pour'], paye_par: DepenseVac['paye_par'], categorie_id = 'c1'): DepenseVac => ({
  id: Math.random().toString(), sejour_id: 's', categorie_id, libelle: 'x', montant, date: '2026-07-01', pour, paye_par,
  devise: 'EUR', montant_origine: montant, taux: 1, operation_id: null, aller_retour: false, ordre: 0,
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

describe('jours du séjour et budget par jour', () => {
  const cats: CategorieVac[] = [
    { id: 'tr', sejour_id: 's', nom: 'Transport', budget: null, ordre: 0 },
    { id: 'he', sejour_id: 's', nom: 'Hébergement', budget: null, ordre: 1 },
    { id: 're', sejour_id: 's', nom: 'Restauration', budget: null, ordre: 2 },
  ]
  const dd = (montant: number, date: string, categorie_id: string, aller_retour = false): DepenseVac =>
    ({ ...d(montant, 'couple', 'joffrey', categorie_id), date, aller_retour })
  const sej = { debut: '2026-12-02', fin: '2026-12-06', budget: 1000 as number | null }

  it('jours de début à fin inclus, et lettre du jour', () => {
    expect(joursDuSejour('2026-12-02', '2026-12-04')).toEqual(['2026-12-02', '2026-12-03', '2026-12-04'])
    expect(joursDuSejour('2026-12-04', '2026-12-02')).toEqual([])
    expect(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map(lettreJour).join('')).toBe('LMMJVSD')
  })
  it('traverse un changement d’heure sans sauter ni doubler un jour', () => {
    expect(joursDuSejour('2026-10-24', '2026-10-27')).toEqual(['2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'])
  })
  it('date locale', () => expect(aujourdhuiLocal(new Date(2026, 11, 4, 23, 59))).toBe('2026-12-04'))

  it('hors budget par jour : Hébergement, et Transport seulement s’il est Aller/Retour', () => {
    expect(horsBudgetJour(dd(10, '2026-12-02', 'he'), cats)).toBe(true)
    expect(horsBudgetJour(dd(10, '2026-12-02', 'tr', true), cats)).toBe(true)
    expect(horsBudgetJour(dd(10, '2026-12-02', 'tr'), cats)).toBe(false)
    expect(horsBudgetJour(dd(10, '2026-12-02', 're', true), cats)).toBe(false) // la case ne compte que dans Transport
  })
  it('total par jour : sans Hébergement ni Transport A/R, jours vides à 0', () => {
    const t = totauxParJour(sej, [
      dd(40, '2026-12-02', 're'), dd(25.5, '2026-12-02', 'tr'), dd(300, '2026-12-02', 'he'), dd(80, '2026-12-03', 'tr', true),
      dd(12, '2026-12-04', 're'), dd(99, '2026-04-01', 're'), // hors séjour : dans aucun jour
    ], cats)
    expect(t.map((x) => x.total)).toEqual([65.5, 0, 12, 0, 0])
    expect(t.map((x) => x.date)[0]).toBe('2026-12-02')
  })

  it('pas de budget → masqué ; séjour fini → masqué', () => {
    expect(restantParJour({ ...sej, budget: null }, [], cats, '2026-12-03')).toBeNull()
    expect(restantParJour(sej, [], cats, '2026-12-07')).toBeNull()
  })
  it('avant le séjour : budget ÷ tous les jours, rien pour « aujourd’hui »', () => {
    expect(restantParJour(sej, [], cats, '2026-11-20')).toEqual({ parJour: 200, depenseAujourdhui: 0, restantAujourdhui: null, joursRestants: 5 })
  })
  it('avant le séjour : Hébergement et A/R retirés du budget', () => {
    const r = restantParJour(sej, [dd(300, '2026-10-01', 'he'), dd(100, '2026-10-02', 'tr', true)], cats, '2026-11-20')!
    expect(r.parJour).toBe(120) // (1000 − 300 − 100) / 5
  })
  it('avant le séjour : une dépense déjà faite (non exclue) réduit l’enveloppe', () => {
    expect(restantParJour(sej, [dd(50, '2026-11-10', 're')], cats, '2026-11-20')!.parJour).toBe(190)
  })
  it('le premier jour : tous les jours restent, dépensé du jour retranché du restant', () => {
    const r = restantParJour(sej, [dd(30, '2026-12-02', 're')], cats, '2026-12-02')!
    expect(r).toEqual({ parJour: 200, depenseAujourdhui: 30, restantAujourdhui: 170, joursRestants: 5 })
  })
  it('en cours de séjour : le dépensé des jours passés répartit le reste sur les jours restants', () => {
    // budget 1000, hébergement 400 + A/R 100 retirés → 500 ; dépensé avant aujourd’hui (12-04) : 60 + 40 = 100 ; reste 400 / 3 jours (4, 5, 6)
    const dep = [dd(400, '2026-12-02', 'he'), dd(100, '2026-12-02', 'tr', true), dd(60, '2026-12-02', 're'), dd(40, '2026-12-03', 're'), dd(20, '2026-12-04', 're')]
    const r = restantParJour(sej, dep, cats, '2026-12-04')!
    expect(r.joursRestants).toBe(3)
    expect(r.parJour).toBe(133.33)
    expect(r.depenseAujourdhui).toBe(20)
    expect(r.restantAujourdhui).toBe(113.33) // 133,33 − 20 dépensés aujourd’hui
  })
  it('dépassement : enveloppe négative', () => {
    const r = restantParJour(sej, [dd(1100, '2026-12-02', 're')], cats, '2026-12-03')!
    expect(r.parJour).toBe(-25) // (1000 − 1100) / 4 jours : 03, 04, 05, 06
    expect(r.restantAujourdhui).toBe(-25)
  })
  it('dernier jour : tout le reste est pour aujourd’hui', () => {
    const r = restantParJour(sej, [dd(900, '2026-12-02', 're'), dd(10, '2026-12-06', 're')], cats, '2026-12-06')!
    expect(r).toEqual({ parJour: 100, depenseAujourdhui: 10, restantAujourdhui: 90, joursRestants: 1 })
  })
})

describe('anneau du jour', () => {
  it('vide sans dépense', () => {
    expect(ratioAnneauJour(0, 45)).toBe(0)
    expect(anneauJourDepasse(0, 45)).toBe(false)
    expect(texteAnneauJour(0, 45)).toBe('0 / 45 €')
  })
  it('remplissage proportionnel', () => {
    expect(ratioAnneauJour(32, 45)).toBeCloseTo(32 / 45)
    expect(anneauJourDepasse(32, 45)).toBe(false)
    expect(texteAnneauJour(32, 45)).toBe('32 / 45 €')
  })
  it('pile à 100 % : anneau plein, ambre', () => {
    expect(ratioAnneauJour(45, 45)).toBe(1)
    expect(anneauJourDepasse(45, 45)).toBe(true)
  })
  it('dépassement : anneau plein, ambre, le montant dépassé reste affiché', () => {
    expect(ratioAnneauJour(60, 45)).toBe(1)
    expect(anneauJourDepasse(60, 45)).toBe(true)
    expect(texteAnneauJour(60, 45)).toBe('60 / 45 €')
  })
  it('enveloppe nulle ou négative, sans dépense : anneau vide', () => {
    expect(ratioAnneauJour(0, 0)).toBe(0)
    expect(ratioAnneauJour(0, -25)).toBe(0)
    expect(anneauJourDepasse(0, 0)).toBe(false)
    expect(anneauJourDepasse(0, -25)).toBe(false)
    expect(texteAnneauJour(0, -25)).toBe('0 / 0 €')
  })
  it('enveloppe nulle ou négative, avec dépense : anneau plein ambre, budget affiché 0', () => {
    expect(ratioAnneauJour(20, 0)).toBe(1)
    expect(ratioAnneauJour(20, -25)).toBe(1)
    expect(anneauJourDepasse(20, 0)).toBe(true)
    expect(texteAnneauJour(20, -25)).toBe('20 / 0 €')
  })
  it('libellé avec décimales', () => {
    expect(texteAnneauJour(20, 133.33)).toBe('20 / 133,33 €')
  })
})

describe('tri des dépenses d’une catégorie', () => {
  const x = (id: string, date: string, ordre: number): DepenseVac =>
    ({ ...d(1, 'couple', 'joffrey'), id, date, ordre })
  it('du plus récent au plus ancien, et à date égale la plus récemment créée en premier', () => {
    const l = trierDepenses([x('a', '2026-12-03', 2), x('b', '2026-12-05', 0), x('c', '2026-12-03', 5), x('d', '2026-12-04', 1)])
    expect(l.map((i) => i.id)).toEqual(['b', 'd', 'c', 'a'])
  })
  it('ne mute pas la liste d’origine', () => {
    const src = [x('a', '2026-12-03', 0), x('b', '2026-12-04', 1)]
    trierDepenses(src)
    expect(src.map((i) => i.id)).toEqual(['a', 'b'])
  })
})

describe('filtre par jour', () => {
  const cats: CategorieVac[] = [
    { id: 'tr', sejour_id: 's', nom: 'Transport', budget: null, ordre: 0 },
    { id: 'he', sejour_id: 's', nom: 'Hébergement', budget: null, ordre: 1 },
    { id: 're', sejour_id: 's', nom: 'Restauration', budget: null, ordre: 2 },
  ]
  const dd = (montant: number, date: string, categorie_id: string, aller_retour = false): DepenseVac =>
    ({ ...d(montant, 'couple', 'joffrey', categorie_id), date, aller_retour })
  const sej = { debut: '2026-12-02', fin: '2026-12-06', budget: 1000 as number | null }

  it('sans filtre : toutes les dépenses ; avec un jour : seulement celles de ce jour', () => {
    const l = [dd(10, '2026-12-02', 're'), dd(20, '2026-12-03', 're'), dd(5, '2026-12-03', 'tr')]
    expect(depensesDuJour(l, null)).toHaveLength(3)
    expect(depensesDuJour(l, '2026-12-03').map((x) => x.montant)).toEqual([20, 5])
    expect(depensesDuJour(l, '2026-12-05')).toEqual([])
  })
  it('anneau d’un jour passé : même formule qu’à cette date (enveloppe historique)', () => {
    // le 3 déc., il restait 4 jours ; dépensé avant : 60 ; hébergement 400 + A/R 100 retirés
    // enveloppe = (1000 − 400 − 100 − 60) / 4 = 110 ; dépensé ce jour 40 → restant 70
    const dep = [dd(400, '2026-12-02', 'he'), dd(100, '2026-12-02', 'tr', true), dd(60, '2026-12-02', 're'), dd(40, '2026-12-03', 're')]
    const r = restantParJour(sej, dep, cats, '2026-12-03')!
    expect(r).toEqual({ parJour: 110, depenseAujourdhui: 40, restantAujourdhui: 70, joursRestants: 4 })
  })
})

describe('date par défaut d’une nouvelle dépense', () => {
  const sej = { debut: '2026-12-03', fin: '2026-12-06' }

  it('pendant le séjour : aujourd’hui, pas le premier jour (bug : tout au 3/12)', () => {
    // L’ancien repli `depense?.date ?? sejour.debut` aurait renvoyé 2026-12-03.
    expect(dateDepenseParDefaut(sej, '2026-12-05')).toBe('2026-12-05')
    expect(dateDepenseParDefaut(sej, '2026-12-03')).toBe('2026-12-03')
    expect(dateDepenseParDefaut(sej, '2026-12-06')).toBe('2026-12-06')
  })
  it('avant le séjour : le début ; après : la fin', () => {
    expect(dateDepenseParDefaut(sej, '2026-12-01')).toBe('2026-12-03')
    expect(dateDepenseParDefaut(sej, '2026-12-08')).toBe('2026-12-06')
  })
  it('un jour filtré prime sur aujourd’hui', () => {
    expect(dateDepenseParDefaut(sej, '2026-12-05', '2026-12-04')).toBe('2026-12-04')
  })
})
