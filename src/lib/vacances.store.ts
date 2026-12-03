// État des séjours Vacances. Pour l'instant en mémoire (les tables arrivent avec la migration
// supabase/migrations/…_vacances.sql, non appliquée) : la forme des objets est celle des tables,
// brancher la base ne change que ce fichier.
import { create } from 'zustand'
import { CATEGORIES_PAR_DEFAUT } from './vacances'
import type { CategorieVac, DepenseVac, Sejour } from './vacances'

export interface OperationBanque { id: string; date: string; libelle: string; montant: number }

const uid = () => crypto.randomUUID()

interface VacancesState {
  sejours: Sejour[]
  categories: CategorieVac[]
  depenses: DepenseVac[]
  /** Opérations d'exemple (démo) : remplacent les opérations réelles de Finances quand elles sont renseignées. */
  operationsDemo: OperationBanque[] | null
  charger: (d: { sejours: Sejour[]; categories: CategorieVac[]; depenses: DepenseVac[]; operations?: OperationBanque[] }) => void
  ajouterSejour: (s: Omit<Sejour, 'id'>) => string
  modifierSejour: (id: string, patch: Partial<Omit<Sejour, 'id'>>) => void
  supprimerSejour: (id: string) => void
  ajouterCategorie: (sejourId: string, nom: string, budget?: number | null) => string
  modifierCategorie: (id: string, patch: Partial<Pick<CategorieVac, 'nom' | 'budget'>>) => void
  supprimerCategorie: (id: string) => void
  ajouterDepense: (d: Omit<DepenseVac, 'id' | 'ordre'>) => string
  ajouterDepenses: (d: Omit<DepenseVac, 'id' | 'ordre'>[]) => void
  modifierDepense: (id: string, patch: Partial<Omit<DepenseVac, 'id'>>) => void
  supprimerDepense: (id: string) => void
  deplacerDepense: (id: string, categorieId: string) => void
}

export const useVacances = create<VacancesState>((set, get) => ({
  sejours: [], categories: [], depenses: [], operationsDemo: null,
  charger: (d) => set({ sejours: d.sejours, categories: d.categories, depenses: d.depenses, operationsDemo: d.operations ?? null }),
  ajouterSejour: (s) => {
    const id = uid()
    set((st) => ({
      sejours: [...st.sejours, { ...s, id }],
      categories: [...st.categories, ...CATEGORIES_PAR_DEFAUT.map((nom, i) => ({ id: uid(), sejour_id: id, nom, budget: null, ordre: i }))],
    }))
    return id
  },
  modifierSejour: (id, patch) => set((st) => ({ sejours: st.sejours.map((s) => (s.id === id ? { ...s, ...patch } : s)) })),
  supprimerSejour: (id) => set((st) => ({
    sejours: st.sejours.filter((s) => s.id !== id),
    categories: st.categories.filter((c) => c.sejour_id !== id),
    depenses: st.depenses.filter((d) => d.sejour_id !== id),
  })),
  ajouterCategorie: (sejourId, nom, budget = null) => {
    const id = uid()
    const ordre = get().categories.filter((c) => c.sejour_id === sejourId).length
    set((st) => ({ categories: [...st.categories, { id, sejour_id: sejourId, nom, budget, ordre }] }))
    return id
  },
  modifierCategorie: (id, patch) => set((st) => ({ categories: st.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
  // Une catégorie supprimée emporte ses dépenses : l'écran ne propose la suppression que si elle est vide.
  supprimerCategorie: (id) => set((st) => ({ categories: st.categories.filter((c) => c.id !== id), depenses: st.depenses.filter((d) => d.categorie_id !== id) })),
  ajouterDepense: (d) => { const id = uid(); get().ajouterDepenses([{ ...d }]); return id },
  ajouterDepenses: (ds) => set((st) => {
    let ordre = st.depenses.length
    return { depenses: [...st.depenses, ...ds.map((d) => ({ ...d, id: uid(), ordre: ordre++ }))] }
  }),
  modifierDepense: (id, patch) => set((st) => ({ depenses: st.depenses.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),
  supprimerDepense: (id) => set((st) => ({ depenses: st.depenses.filter((d) => d.id !== id) })),
  deplacerDepense: (id, categorieId) => set((st) => ({ depenses: st.depenses.map((d) => (d.id === id ? { ...d, categorie_id: categorieId } : d)) })),
}))
