import { beforeEach, describe, expect, it, vi } from 'vitest'

const appels: { table: string; op: string; payload?: unknown }[] = []
vi.mock('./supabase', () => {
  const table = (t: string) => ({
    select: async () => ({ data: [], error: null }),
    insert: async (p: unknown) => { appels.push({ table: t, op: 'insert', payload: p }); return { error: null } },
    update: (p: unknown) => ({ eq: async () => { appels.push({ table: t, op: 'update', payload: p }); return { error: null } } }),
    delete: () => ({ eq: async () => { appels.push({ table: t, op: 'delete' }); return { error: null } } }),
  })
  return { supabase: { from: table, storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}) }) } } }
})
import { useHorizon } from './store'
import { useVacances } from './vacances.store'

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('store Vacances', () => {
  beforeEach(() => {
    appels.length = 0
    useVacances.setState({ sejours: [], categories: [], depenses: [], charge: true, erreur: null })
    useHorizon.setState({ session: { user: { id: 'honorine' } } as never })
  })
  it('un séjour créé reçoit les 4 catégories et s’écrit au nom du compte connecté', async () => {
    const id = useVacances.getState().ajouterSejour({ nom: 'Crète', debut: '2026-07-01', fin: '2026-07-10', budget: null, icone: 'plage', image: null })
    await flush(); await flush()
    expect(useVacances.getState().categories.filter((c) => c.sejour_id === id).map((c) => c.nom)).toEqual(['Transport', 'Hébergement', 'Restauration', 'Achats'])
    const s = appels.find((a) => a.table === 'vac_sejours')!.payload as { user_id: string }
    expect(s.user_id).toBe('honorine')
    expect((appels.find((a) => a.table === 'vac_categories')!.payload as { user_id: string }[]).every((c) => c.user_id === 'honorine')).toBe(true)
  })
  it('une dépense déplacée met à jour sa catégorie', async () => {
    useVacances.getState().ajouterDepense({ sejour_id: 's', categorie_id: 'a', libelle: 'x', montant: 5, date: '2026-07-01', pour: 'couple', paye_par: 'joffrey', devise: 'EUR', montant_origine: 5, taux: 1, operation_id: null, aller_retour: false })
    const id = useVacances.getState().depenses[0]!.id
    useVacances.getState().deplacerDepense(id, 'b')
    await flush()
    expect(useVacances.getState().depenses[0]!.categorie_id).toBe('b')
    expect(appels.some((a) => a.op === 'update' && (a.payload as { categorie_id: string }).categorie_id === 'b')).toBe(true)
  })
})
