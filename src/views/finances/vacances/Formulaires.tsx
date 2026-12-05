import { useMemo, useRef, useState } from 'react'
import { ImagePlus, Landmark, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { Modal } from '../../../components/ui'
import { useHorizon } from '../../../lib/store'
import { useVacances } from '../../../lib/vacances.store'
import type { OperationBanque } from '../../../lib/vacances.store'
import {
  DEVISES, POURS, PAYEURS, aujourdhuiLocal, dateDepenseParDefaut, ecartDecoupe, enEuros, erreurDecoupe, eur, nombre, estTransport, operationsDejaPrises, payeParDepuisCompte, tauxVersEuro,
} from '../../../lib/vacances'
import type { CategorieVac, DepenseVac, PartDecoupe, Payeur, Pour, Sejour } from '../../../lib/vacances'
import { ICONES_SEJOUR, PastilleSejour, reduireImage } from './icones'

export function Seg<T extends string>({ valeur, options, onChange, label }: {
  valeur: T; options: { cle: T; label: string }[]; onChange: (v: T) => void; label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl border border-line-2 bg-panel-2 p-0.5">
      {options.map((o) => (
        <button key={o.cle} type="button" role="radio" aria-checked={valeur === o.cle} onClick={() => onChange(o.cle)}
          className={`min-w-0 flex-1 rounded-[0.55rem] px-2 py-1.5 text-sm transition-colors ${
            valeur === o.cle ? 'bg-panel-3 text-sun-soft' : 'text-ink-3 hover:text-ink'}`}>{o.label}</button>
      ))}
    </div>
  )
}
const Champ = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block min-w-0 space-y-1"><span className="text-xs text-ink-3">{label}</span>{children}</label>
)
const CaseAR = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => (
  <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="size-4 accent-[var(--color-sun)]" />
    Aller/Retour
  </label>
)
const BoutonCorbeille = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} className="btn-ghost p-2 text-ink-3 hover:text-bad"><Trash2 size={16} /></button>
)

// ---------------------------------------------------------------- Séjour
export function SejourForm({ sejour, onClose, onCree, onSupprime }: { sejour?: Sejour; onClose: () => void; onCree?: (id: string) => void; onSupprime?: () => void }) {
  const { ajouterSejour, modifierSejour, supprimerSejour } = useVacances()
  const [nom, setNom] = useState(sejour?.nom ?? '')
  const [debut, setDebut] = useState(sejour?.debut ?? '')
  const [fin, setFin] = useState(sejour?.fin ?? '')
  const [budget, setBudget] = useState(sejour?.budget != null ? String(sejour.budget) : '')
  const [icone, setIcone] = useState<string | null>(sejour?.icone ?? 'plage')
  const [image, setImage] = useState<string | null>(sejour?.image ?? null)
  const fichier = useRef<HTMLInputElement>(null)
  const valide = nom.trim() && debut && fin && fin >= debut

  const enregistrer = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valide) return
    const b = budget.trim() ? nombre(budget) : null
    const donnees = { nom: nom.trim(), debut, fin, budget: b, icone, image }
    if (sejour) modifierSejour(sejour.id, donnees)
    else onCree?.(ajouterSejour(donnees))
    onClose()
  }
  const choisirImage = async (f?: File) => {
    if (!f) return
    try { setImage(await reduireImage(f)) } catch { /* image illisible : on garde l'icône */ }
  }

  return (
    <Modal open onClose={onClose} title={sejour ? 'Modifier le séjour' : 'Nouveau séjour'}>
      <form onSubmit={enregistrer} className="space-y-3">
        <Champ label="Nom (lieu)"><input className="field" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Crète" autoFocus required /></Champ>
        <div className="grid grid-cols-2 gap-2">
          <Champ label="Début"><input type="date" className="field" value={debut} onChange={(e) => setDebut(e.target.value)} required /></Champ>
          <Champ label="Fin"><input type="date" className="field" min={debut} value={fin} onChange={(e) => setFin(e.target.value)} required /></Champ>
        </div>
        <Champ label="Budget du séjour (€)"><input inputMode="decimal" className="field" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Facultatif" /></Champ>
        <div className="space-y-1.5">
          <span className="text-xs text-ink-3">Icône ou image</span>
          <div className="grid grid-cols-6 gap-1.5">
            {ICONES_SEJOUR.map((i) => (
              <button key={i.cle} type="button" aria-label={i.label} title={i.label} aria-pressed={!image && icone === i.cle}
                onClick={() => { setIcone(i.cle); setImage(null) }}
                className={`flex aspect-square items-center justify-center rounded-xl border transition-colors ${
                  !image && icone === i.cle ? 'border-sun bg-panel-3 text-sun-soft' : 'border-line-2 text-ink-3 hover:text-ink'}`}>
                <i.icon size={18} strokeWidth={1.6} />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input ref={fichier} type="file" accept="image/*" hidden onChange={(e) => void choisirImage(e.target.files?.[0])} />
            <button type="button" onClick={() => fichier.current?.click()} className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-sm">
              <ImagePlus size={15} /> Choisir une image
            </button>
            {image && <>
              <PastilleSejour sejour={{ icone, image }} taille={36} />
              <button type="button" onClick={() => setImage(null)} className="btn-ghost p-1.5" aria-label="Retirer l’image"><X size={14} /></button>
            </>}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          {sejour ? <BoutonCorbeille label="Supprimer le séjour"
            onClick={() => { if (confirm(`Supprimer le séjour « ${sejour.nom} » et toutes ses dépenses ?`)) { supprimerSejour(sejour.id); onClose(); onSupprime?.() } }} /> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Annuler</button>
            <button type="submit" disabled={!valide} className="btn-sun px-4 py-2 text-sm disabled:opacity-40">{sejour ? 'Enregistrer' : 'Créer'}</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------- Catégorie
export function CategorieForm({ sejourId, categorie, vide, onClose }: { sejourId: string; categorie?: CategorieVac; vide?: boolean; onClose: () => void }) {
  const { ajouterCategorie, modifierCategorie, supprimerCategorie } = useVacances()
  const [nom, setNom] = useState(categorie?.nom ?? '')
  const [budget, setBudget] = useState(categorie?.budget != null ? String(categorie.budget) : '')
  const enregistrer = (e: React.FormEvent) => {
    e.preventDefault()
    if (!nom.trim()) return
    const b = budget.trim() ? nombre(budget) : null
    if (categorie) modifierCategorie(categorie.id, { nom: nom.trim(), budget: b })
    else ajouterCategorie(sejourId, nom.trim(), b)
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={categorie ? 'Modifier la catégorie' : 'Nouvelle catégorie'}>
      <form onSubmit={enregistrer} className="space-y-3">
        <Champ label="Nom"><input className="field" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Activités" autoFocus required /></Champ>
        <Champ label="Budget (€)"><input inputMode="decimal" className="field" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Facultatif" /></Champ>
        <div className="flex items-center justify-between gap-2 pt-1">
          {categorie && vide ? <BoutonCorbeille label="Supprimer la catégorie"
            onClick={() => { if (confirm(`Supprimer la catégorie « ${categorie.nom} » ?`)) { supprimerCategorie(categorie.id); onClose() } }} /> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Annuler</button>
            <button type="submit" className="btn-sun px-4 py-2 text-sm">{categorie ? 'Enregistrer' : 'Ajouter'}</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------- Dépense
export function DepenseForm({ sejour, categories, depense, categorieId, dateInitiale, onClose }: {
  sejour: Sejour; categories: CategorieVac[]; depense?: DepenseVac; categorieId?: string; dateInitiale?: string; onClose: () => void
}) {
  const { ajouterDepense, modifierDepense, supprimerDepense } = useVacances()
  const [libelle, setLibelle] = useState(depense?.libelle ?? '')
  const [montant, setMontant] = useState(depense ? String(depense.montant_origine).replace('.', ',') : '')
  const [devise, setDevise] = useState(depense?.devise ?? 'EUR')
  const [taux, setTaux] = useState(depense && depense.devise !== 'EUR' ? String(depense.taux).replace('.', ',') : '')
  const [date, setDate] = useState(depense?.date ?? dateDepenseParDefaut(sejour, aujourdhuiLocal(), dateInitiale))
  const [pour, setPour] = useState<Pour>(depense?.pour ?? 'couple')
  const [payePar, setPayePar] = useState<Payeur>(depense?.paye_par ?? 'joffrey')
  const [cat, setCat] = useState(depense?.categorie_id ?? categorieId ?? categories[0]?.id ?? '')
  const [allerRetour, setAllerRetour] = useState(depense?.aller_retour ?? false)
  const [tauxIndispo, setTauxIndispo] = useState(false)

  const chargerTaux = async (d: string) => {
    setTauxIndispo(false)
    const t = await tauxVersEuro(d)
    if (t == null) { setTauxIndispo(true); return }
    setTaux(String(Math.round(t * 1e6) / 1e6).replace('.', ','))
  }
  const changerDevise = (d: string) => { setDevise(d); if (d === 'EUR') setTaux(''); else { setTaux(''); void chargerTaux(d) } }

  const m = nombre(montant), t = devise === 'EUR' ? 1 : nombre(taux)
  const valide = libelle.trim() && m != null && m > 0 && t != null && t > 0 && cat
  const apercu = m != null && t != null && devise !== 'EUR' ? enEuros(m, t) : null

  const enregistrer = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valide || m == null || t == null) return
    const donnees = {
      libelle: libelle.trim(), montant: enEuros(m, t), date, pour, paye_par: payePar, categorie_id: cat,
      devise, montant_origine: m, taux: t,
      aller_retour: estTransport(categories.find((c) => c.id === cat)) && allerRetour,
    }
    if (depense) modifierDepense(depense.id, donnees)
    else ajouterDepense({ ...donnees, sejour_id: sejour.id, operation_id: null })
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={depense ? 'Modifier la dépense' : 'Nouvelle dépense'}>
      <form onSubmit={enregistrer} className="space-y-3">
        <Champ label="Libellé"><input className="field" value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Péage A6" autoFocus={!depense} required /></Champ>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Champ label="Montant"><input inputMode="decimal" className="field" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0" required /></Champ>
          <Champ label="Devise">
            <select className="field" value={devise} onChange={(e) => changerDevise(e.target.value)}>
              {DEVISES.map((d) => <option key={d} value={d}>{d === 'EUR' ? '€ EUR' : d}</option>)}
            </select>
          </Champ>
        </div>
        {devise !== 'EUR' && (
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Champ label={`Taux : 1 ${devise} = … €`}>
              <input inputMode="decimal" className="field" value={taux} onChange={(e) => setTaux(e.target.value)} placeholder={tauxIndispo ? 'À saisir' : '…'} />
            </Champ>
            <button type="button" onClick={() => void chargerTaux(devise)} className="btn-ghost p-2.5" aria-label="Actualiser le taux" title="Actualiser le taux"><RefreshCw size={16} /></button>
            <p className="col-span-2 text-xs text-ink-3">{tauxIndispo ? 'Taux du jour indisponible : saisissez-le.' : apercu != null ? `= ${eur(apercu)}` : ''}</p>
          </div>
        )}
        <Champ label="Date"><input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} required /></Champ>
        <Champ label="Pour qui"><Seg label="Pour qui" valeur={pour} options={POURS} onChange={setPour} /></Champ>
        <Champ label="Payé par"><Seg label="Payé par" valeur={payePar} options={PAYEURS} onChange={setPayePar} /></Champ>
        <Champ label="Catégorie">
          <select className="field" value={cat} onChange={(e) => setCat(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </Champ>
        {estTransport(categories.find((c) => c.id === cat)) && <CaseAR on={allerRetour} set={setAllerRetour} />}
        <div className="flex items-center justify-between gap-2 pt-1">
          {depense ? <BoutonCorbeille label="Supprimer la dépense"
            onClick={() => { if (confirm(`Supprimer « ${depense.libelle} » ?`)) { supprimerDepense(depense.id); onClose() } }} /> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Annuler</button>
            <button type="submit" disabled={!valide} className="btn-sun px-4 py-2 text-sm disabled:opacity-40">Enregistrer</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------- Import d'une opération bancaire
/** Opérations de Finances (sorties, hors virements internes et écartées) ; en démo, des opérations d'exemple. */
function useOperations(): OperationBanque[] {
  const reelles = useHorizon((s) => s.finTransactions)
  const comptes = useHorizon((s) => s.finAccounts)
  return useMemo(() => {
    const owners = new Map(comptes.map((a) => [a.id, a.owner]))
    return reelles
      .filter((t) => t.amount < 0 && !t.internal && !t.excluded && !t.surprise_cachee)
      .map((t) => ({ id: t.id, date: t.date, libelle: t.label_local || t.label, montant: t.amount, paye_par: payeParDepuisCompte(owners.get(t.account_id)) }))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [reelles, comptes])
}

interface PartForm { cle: number; libelle: string; montant: string; categorie_id: string; pour: Pour; paye_par: Payeur; aller_retour: boolean }

export function ImportOperation({ sejour, categories, onClose }: {
  sejour: Sejour; categories: CategorieVac[]; onClose: () => void
}) {
  const operations = useOperations()
  const { ajouterDepenses } = useVacances()
  const toutes = useVacances((s) => s.depenses)
  const prises = useMemo(() => operationsDejaPrises(toutes), [toutes])
  const [op, setOp] = useState<OperationBanque | null>(null)
  const [parts, setParts] = useState<PartForm[]>([])
  const cleSuivante = useRef(1)

  const choisir = (o: OperationBanque) => {
    setOp(o)
    setParts([{ cle: 0, libelle: o.libelle, montant: String(Math.abs(o.montant)).replace('.', ','), categorie_id: categories[0]?.id ?? '', pour: 'couple', paye_par: o.paye_par, aller_retour: false }])
  }
  const maj = (cle: number, p: Partial<PartForm>) => setParts((l) => l.map((x) => (x.cle === cle ? { ...x, ...p } : x)))
  const converties: PartDecoupe[] = parts.map((p) => ({ libelle: p.libelle, montant: nombre(p.montant) ?? 0, categorie_id: p.categorie_id, pour: p.pour, paye_par: p.paye_par, aller_retour: estTransport(categories.find((c) => c.id === p.categorie_id)) && p.aller_retour }))
  const erreur = op ? erreurDecoupe(op.montant, converties) : null
  const ecart = op ? ecartDecoupe(op.montant, converties) : 0

  const ajouterPart = () => {
    const reste = Math.max(0, ecart)
    setParts((l) => [...l, { cle: cleSuivante.current++, libelle: '', montant: reste ? String(reste).replace('.', ',') : '', categorie_id: categories[0]?.id ?? '', pour: 'couple', paye_par: op?.paye_par ?? 'joffrey', aller_retour: false }])
  }
  const valider = () => {
    if (!op || erreur) return
    ajouterDepenses(converties.map((p) => ({
      sejour_id: sejour.id, categorie_id: p.categorie_id, libelle: p.libelle.trim(), montant: p.montant, date: op.date,
      pour: p.pour, paye_par: p.paye_par, devise: 'EUR', montant_origine: p.montant, taux: 1, operation_id: op.id, aller_retour: !!p.aller_retour,
    })))
    onClose()
  }

  if (!op) {
    const dispo = operations.filter((o) => !prises.has(o.id))
    return (
      <Modal open onClose={onClose} title="Importer une opération">
        {dispo.length === 0 ? <p className="py-6 text-center text-sm text-ink-3">Aucune opération disponible.</p> : (
          <ul className="-mx-1 max-h-[60vh] divide-y divide-line overflow-y-auto">
            {dispo.map((o) => (
              <li key={o.id}>
                <button onClick={() => choisir(o)} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-panel-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{o.libelle}</span>
                    <span className="block text-xs text-ink-3">{new Date(o.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">{eur(Math.abs(o.montant))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} title="Importer une opération" wide>
      <div className="mb-3 flex items-center gap-3 rounded-xl border border-line bg-panel-2 px-3 py-2">
        <Landmark size={16} className="shrink-0 text-ink-3" />
        <span className="min-w-0 flex-1 truncate text-sm">{op.libelle}</span>
        <span className="shrink-0 text-sm font-medium tabular-nums">{eur(Math.abs(op.montant))}</span>
      </div>
      <div className="space-y-2">
        {parts.map((p) => {
          const retirer = (cl: string) => parts.length > 1 ? (
            <button type="button" aria-label="Retirer la ligne" onClick={() => setParts((l) => l.filter((x) => x.cle !== p.cle))} className={`btn-ghost shrink-0 p-1.5 text-ink-3 ${cl}`}><X size={14} /></button>
          ) : null
          return (
            <div key={p.cle} className="grid grid-cols-2 gap-1.5 rounded-xl border border-line p-2">
              <div className="col-span-2 flex min-w-0 gap-1.5">
                <input aria-label="Libellé" className="field min-w-0 !py-1.5 text-sm" placeholder="Libellé" value={p.libelle} onChange={(e) => maj(p.cle, { libelle: e.target.value })} />
                {retirer('')}
              </div>
              <input aria-label="Montant" inputMode="decimal" className="field !py-1.5 text-right text-sm tabular-nums" value={p.montant} onChange={(e) => maj(p.cle, { montant: e.target.value })} />
              <select aria-label="Catégorie" className="field !py-1.5 text-sm" value={p.categorie_id} onChange={(e) => maj(p.cle, { categorie_id: e.target.value })}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
              </select>
              <select aria-label="Pour qui" className="field !py-1.5 text-sm" value={p.pour} onChange={(e) => maj(p.cle, { pour: e.target.value as Pour })}>
                {POURS.map((x) => <option key={x.cle} value={x.cle}>{x.label}</option>)}
              </select>
              <select aria-label="Payé par" className="field !py-1.5 text-sm" value={p.paye_par} onChange={(e) => maj(p.cle, { paye_par: e.target.value as Payeur })}>
                {PAYEURS.map((x) => <option key={x.cle} value={x.cle}>{x.label}</option>)}
              </select>
              {estTransport(categories.find((c) => c.id === p.categorie_id)) && (
                <div className="col-span-2"><CaseAR on={p.aller_retour} set={(v) => maj(p.cle, { aller_retour: v })} /></div>
              )}
            </div>
          )
        })}
      </div>
      <button type="button" onClick={ajouterPart} className="mt-2 flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink"><Plus size={15} /> Ajouter une ligne</button>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className={`min-w-0 text-sm ${erreur ? 'text-ink-3' : 'text-good'}`}>{erreur ?? 'Le compte est bon.'}</p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => setOp(null)} className="btn-ghost px-4 py-2 text-sm">Retour</button>
          <button type="button" onClick={valider} disabled={!!erreur} className="btn-sun px-4 py-2 text-sm disabled:opacity-40">Importer</button>
        </div>
      </div>
    </Modal>
  )
}

