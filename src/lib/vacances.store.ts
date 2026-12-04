// État des séjours Vacances, lu et écrit dans Supabase (tables vac_*, bucket privé « vacances »).
// Chacun écrit avec SON compte (user_id = session) : Honorine écrit sous son propre user_id, la base
// (RLS + fonction sejour_accessible) décide de ce qui est partagé — comme pour les listes.
// Les modifications s'affichent tout de suite (optimiste) ; en cas d'échec on recharge et on affiche l'erreur.
import { create } from 'zustand'
import { supabase } from './supabase'
import { useHorizon } from './store'
import { CATEGORIES_PAR_DEFAUT, estTransport } from './vacances'
import type { CategorieVac, DepenseVac, Sejour } from './vacances'

export interface OperationBanque { id: string; date: string; libelle: string; montant: number; paye_par: import('./vacances').Payeur }

const BUCKET = 'vacances'
const uid = () => crypto.randomUUID()
const moi = () => useHorizon.getState().session?.user.id ?? null
const estDonnees = (v: string | null | undefined): v is string => !!v && v.startsWith('data:')

const versSejour = (r: Record<string, unknown>): Sejour => ({
  id: r.id as string, nom: r.nom as string, debut: r.debut as string, fin: r.fin as string,
  budget: r.budget == null ? null : Number(r.budget), icone: (r.icone as string | null) ?? null, image: (r.image_path as string | null) ?? null,
})
const versCategorie = (r: Record<string, unknown>): CategorieVac => ({
  id: r.id as string, sejour_id: r.sejour_id as string, nom: r.nom as string, budget: r.budget == null ? null : Number(r.budget), ordre: Number(r.ordre),
})
const versDepense = (r: Record<string, unknown>): DepenseVac => ({
  id: r.id as string, sejour_id: r.sejour_id as string, categorie_id: r.categorie_id as string, libelle: r.libelle as string,
  montant: Number(r.montant), date: r.date as string, pour: r.pour as DepenseVac['pour'], paye_par: r.paye_par as DepenseVac['paye_par'],
  devise: r.devise as string, montant_origine: Number(r.montant_origine), taux: Number(r.taux),
  operation_id: (r.operation_id as string | null) ?? null, aller_retour: r.aller_retour === true, ordre: Number(r.ordre),
})
const ligneSejour = (s: Partial<Sejour>) => ({
  ...(s.nom !== undefined && { nom: s.nom }), ...(s.debut !== undefined && { debut: s.debut }), ...(s.fin !== undefined && { fin: s.fin }),
  ...(s.budget !== undefined && { budget: s.budget }), ...(s.icone !== undefined && { icone: s.icone }), ...(s.image !== undefined && { image_path: s.image }),
})

interface VacancesState {
  sejours: Sejour[]
  categories: CategorieVac[]
  depenses: DepenseVac[]
  charge: boolean
  erreur: string | null
  charger: (force?: boolean) => Promise<void>
  ajouterSejour: (s: Omit<Sejour, 'id'>) => string
  modifierSejour: (id: string, patch: Partial<Omit<Sejour, 'id'>>) => void
  supprimerSejour: (id: string) => void
  ajouterCategorie: (sejourId: string, nom: string, budget?: number | null) => string
  modifierCategorie: (id: string, patch: Partial<Pick<CategorieVac, 'nom' | 'budget'>>) => void
  supprimerCategorie: (id: string) => void
  ajouterDepense: (d: Omit<DepenseVac, 'id' | 'ordre'>) => string
  ajouterDepenses: (d: Omit<DepenseVac, 'id' | 'ordre'>[], idUnique?: string) => void
  modifierDepense: (id: string, patch: Partial<Omit<DepenseVac, 'id'>>) => void
  supprimerDepense: (id: string) => void
  deplacerDepense: (id: string, categorieId: string) => void
}

export const useVacances = create<VacancesState>((set, get) => {
  /** Lance une écriture ; en cas d'échec : message, puis relecture pour retrouver l'état réel. */
  // Écritures en cours : tant qu'il y en a, on ne relit pas (la relecture écraserait l'affichage optimiste).
  let enCours = 0
  const ecrire = (quoi: string, op: () => PromiseLike<{ error: { message: string } | null }>) => {
    enCours++
    void Promise.resolve(op()).then((r) => {
      enCours--
      if (r.error) { set({ erreur: `${quoi} : ${r.error.message}` }); void get().charger(true) }
    }, (e: unknown) => { enCours--; set({ erreur: `${quoi} : ${e instanceof Error ? e.message : String(e)}` }); void get().charger(true) })
  }
  /** Envoie une image choisie (URL de données) dans le bucket ; renvoie son chemin. */
  const televerser = async (sejourId: string, donnees: string): Promise<string> => {
    const blob = await (await fetch(donnees)).blob()
    const chemin = `${sejourId}/${Date.now()}.jpg`
    const r = await supabase.storage.from(BUCKET).upload(chemin, blob, { contentType: 'image/jpeg' })
    if (r.error) throw new Error(r.error.message)
    return chemin
  }
  const retirerImage = (chemin: string | null | undefined) => { if (chemin && !estDonnees(chemin)) void supabase.storage.from(BUCKET).remove([chemin]) }

  return {
    sejours: [], categories: [], depenses: [], charge: false, erreur: null,
    charger: async (force = false) => {
      if (enCours > 0 && !force) return
      const [s, c, d] = await Promise.all([
        supabase.from('vac_sejours').select('*'), supabase.from('vac_categories').select('*'), supabase.from('vac_depenses').select('*'),
      ])
      const err = s.error ?? c.error ?? d.error
      if (err) { set({ erreur: `Vacances : ${err.message}`, charge: true }); return }
      set({
        sejours: (s.data ?? []).map(versSejour), categories: (c.data ?? []).map(versCategorie), depenses: (d.data ?? []).map(versDepense),
        charge: true,
      })
    },

    ajouterSejour: (s) => {
      const id = uid(), user = moi()
      const cats = CATEGORIES_PAR_DEFAUT.map((nom, i) => ({ id: uid(), sejour_id: id, nom, budget: null, ordre: i }))
      set((st) => ({ sejours: [...st.sejours, { ...s, id }], categories: [...st.categories, ...cats] }))
      if (!user) return id
      enCours++
      void (async () => {
        try {
          let image = s.image
          if (estDonnees(image)) { image = await televerser(id, image); set((st) => ({ sejours: st.sejours.map((x) => (x.id === id ? { ...x, image } : x)) })) }
          const r1 = await supabase.from('vac_sejours').insert({ id, user_id: user, ...ligneSejour({ ...s, image }) })
          if (r1.error) throw new Error(r1.error.message)
          const r2 = await supabase.from('vac_categories').insert(cats.map((c) => ({ id: c.id, sejour_id: id, user_id: user, nom: c.nom, ordre: c.ordre })))
          if (r2.error) throw new Error(r2.error.message)
        } catch (e) { set({ erreur: `Création du séjour : ${e instanceof Error ? e.message : String(e)}` }); void get().charger(true) }
        finally { enCours-- }
      })()
      return id
    },
    modifierSejour: (id, patch) => {
      const avant = get().sejours.find((x) => x.id === id)
      set((st) => ({ sejours: st.sejours.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
      enCours++
      void (async () => {
        try {
          const p = { ...patch }
          if (estDonnees(p.image)) { p.image = await televerser(id, p.image); set((st) => ({ sejours: st.sejours.map((x) => (x.id === id ? { ...x, image: p.image! } : x)) })) }
          const r = await supabase.from('vac_sejours').update(ligneSejour(p)).eq('id', id)
          if (r.error) throw new Error(r.error.message)
          if (patch.image !== undefined && avant?.image !== p.image) retirerImage(avant?.image)
        } catch (e) { set({ erreur: `Modification du séjour : ${e instanceof Error ? e.message : String(e)}` }); void get().charger(true) }
        finally { enCours-- }
      })()
    },
    supprimerSejour: (id) => {
      const avant = get().sejours.find((x) => x.id === id)
      set((st) => ({
        sejours: st.sejours.filter((s) => s.id !== id),
        categories: st.categories.filter((c) => c.sejour_id !== id),
        depenses: st.depenses.filter((d) => d.sejour_id !== id),
      }))
      ecrire('Suppression du séjour', () => supabase.from('vac_sejours').delete().eq('id', id))
      retirerImage(avant?.image)
    },

    ajouterCategorie: (sejourId, nom, budget = null) => {
      const id = uid(), user = moi()
      const ordre = get().categories.filter((c) => c.sejour_id === sejourId).length
      set((st) => ({ categories: [...st.categories, { id, sejour_id: sejourId, nom, budget, ordre }] }))
      if (user) ecrire('Ajout de la catégorie', () => supabase.from('vac_categories').insert({ id, sejour_id: sejourId, user_id: user, nom, budget, ordre }))
      return id
    },
    modifierCategorie: (id, patch) => {
      set((st) => ({ categories: st.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) }))
      ecrire('Modification de la catégorie', () => supabase.from('vac_categories').update(patch).eq('id', id))
    },
    // L'écran ne propose la suppression que d'une catégorie vide.
    supprimerCategorie: (id) => {
      set((st) => ({ categories: st.categories.filter((c) => c.id !== id), depenses: st.depenses.filter((d) => d.categorie_id !== id) }))
      ecrire('Suppression de la catégorie', () => supabase.from('vac_categories').delete().eq('id', id))
    },

    ajouterDepense: (d) => { const id = uid(); get().ajouterDepenses([{ ...d }], id); return id },
    ajouterDepenses: (ds, idUnique?: string) => {
      const user = moi()
      let ordre = get().depenses.length
      const lignes = ds.map((d) => ({ ...d, id: idUnique ?? uid(), ordre: ordre++ }))
      set((st) => ({ depenses: [...st.depenses, ...lignes] }))
      if (!user) return
      ecrire('Ajout de la dépense', () => supabase.from('vac_depenses').insert(lignes.map((l) => ({ ...l, user_id: user }))))
    },
    modifierDepense: (id, patch) => {
      set((st) => ({ depenses: st.depenses.map((d) => (d.id === id ? { ...d, ...patch } : d)) }))
      ecrire('Modification de la dépense', () => supabase.from('vac_depenses').update(patch).eq('id', id))
    },
    supprimerDepense: (id) => {
      set((st) => ({ depenses: st.depenses.filter((d) => d.id !== id) }))
      ecrire('Suppression de la dépense', () => supabase.from('vac_depenses').delete().eq('id', id))
    },
    // Aller/Retour n'a de sens que dans Transport : hors de cette catégorie, la case est décochée.
    deplacerDepense: (id, categorieId) => {
      const dest = get().categories.find((c) => c.id === categorieId)
      const patch: Partial<DepenseVac> = { categorie_id: categorieId }
      if (!estTransport(dest)) patch.aller_retour = false
      get().modifierDepense(id, patch)
    },
  }
})
