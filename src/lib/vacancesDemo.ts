// Données d'exemple pour la démo (demo.html) et les captures — jamais importé par l'app réelle.
import { useVacances } from './vacances.store'
import type { CategorieVac, DepenseVac, Pour, Payeur, Sejour } from './vacances'

const cat = (sejour: string, i: number, nom: string, budget: number | null): CategorieVac => ({ id: `${sejour}-c${i}`, sejour_id: sejour, nom, budget, ordre: i })
let n = 0
const dep = (s: string, c: number, libelle: string, montant: number, date: string, pour: Pour, paye_par: Payeur, extra: Partial<DepenseVac> = {}): DepenseVac => ({
  id: `d${++n}`, sejour_id: s, categorie_id: `${s}-c${c}`, libelle, montant, date, pour, paye_par,
  devise: 'EUR', montant_origine: montant, taux: 1, operation_id: null, ordre: n, ...extra,
})

export function chargerDemoVacances() {
  const sejours: Sejour[] = [
    { id: 'crete', nom: 'Crète', debut: '2026-07-18', fin: '2026-08-01', budget: 3200, icone: 'plage', image: null },
    { id: 'alpes', nom: 'Les Arcs', debut: '2026-02-14', fin: '2026-02-21', budget: 1800, icone: 'montagne', image: null },
    { id: 'lisbonne', nom: 'Lisbonne', debut: '2025-05-08', fin: '2025-05-12', budget: null, icone: 'ville', image: null },
  ]
  const categories = [
    cat('crete', 0, 'Transport', 900), cat('crete', 1, 'Hébergement', 1400), cat('crete', 2, 'Restauration', 600), cat('crete', 3, 'Achats', 200), cat('crete', 4, 'Activités', 150),
    cat('alpes', 0, 'Transport', 400), cat('alpes', 1, 'Hébergement', 900), cat('alpes', 2, 'Restauration', 300), cat('alpes', 3, 'Achats', null),
    cat('lisbonne', 0, 'Transport', null), cat('lisbonne', 1, 'Hébergement', null), cat('lisbonne', 2, 'Restauration', null), cat('lisbonne', 3, 'Achats', null),
  ]
  const depenses = [
    dep('crete', 0, 'Vols Paris – Héraklion', 642, '2026-04-02', 'couple', 'joffrey', { operation_id: 'op1' }),
    dep('crete', 0, 'Location de voiture', 318.4, '2026-07-18', 'couple', 'honorine'),
    dep('crete', 0, 'Carburant', 74.2, '2026-07-24', 'couple', 'joffrey'),
    dep('crete', 1, 'Villa à Élounda', 1260, '2026-03-11', 'couple', 'joffrey', { operation_id: 'op2' }),
    dep('crete', 1, 'Taxe de séjour', 32, '2026-07-25', 'couple', 'honorine'),
    dep('crete', 2, 'Taverne de Plaka', 58.5, '2026-07-20', 'couple', 'joffrey'),
    dep('crete', 2, 'Marché de Chania', 31.8, '2026-07-22', 'couple', 'honorine'),
    dep('crete', 2, 'Glaces', 19, '2026-07-23', 'honorine', 'honorine'),
    dep('crete', 2, 'Bières', 42, '2026-07-27', 'joffrey', 'joffrey'),
    dep('crete', 3, 'Robe en lin', 89, '2026-07-21', 'honorine', 'joffrey'),
    dep('crete', 3, 'Lunettes de soleil', 64, '2026-07-19', 'joffrey', 'honorine'),
    dep('crete', 3, 'Souvenirs', 36.5, '2026-07-30', 'couple', 'joffrey', { devise: 'USD', montant_origine: 40, taux: 0.9125 }),
    dep('crete', 4, 'Gorges de Samaria', 44, '2026-07-26', 'couple', 'honorine'),
    dep('alpes', 0, 'Train Paris – Bourg-St-Maurice', 238, '2026-01-20', 'couple', 'joffrey'),
    dep('alpes', 1, 'Appartement', 880, '2026-01-10', 'couple', 'honorine'),
    dep('alpes', 2, 'Raclette', 74, '2026-02-16', 'couple', 'joffrey'),
  ]
  const operations = [
    { id: 'op3', date: '2026-07-19', libelle: 'CARREFOUR HERAKLION', montant: -84.2 },
    { id: 'op4', date: '2026-07-21', libelle: 'SUPERMARKET CHANIA', montant: -127.9 },
    { id: 'op5', date: '2026-07-22', libelle: 'PHARMACIE PLATANIAS', montant: -23.4 },
    { id: 'op6', date: '2026-07-25', libelle: 'ESSO ELOUNDA', montant: -61 },
    { id: 'op1', date: '2026-04-02', libelle: 'AEGEAN AIRLINES', montant: -642 },
    { id: 'op2', date: '2026-03-11', libelle: 'VILLA ELOUNDA', montant: -1260 },
  ]
  useVacances.getState().charger({ sejours, categories, depenses, operations })
}
