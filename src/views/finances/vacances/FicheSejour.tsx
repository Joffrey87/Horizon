import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Landmark, Pencil, Plus } from 'lucide-react'
import { useVacances } from '../../../lib/vacances.store'
import { anneauJourDepasse, aujourdhuiLocal, avancement, depensesDuJour, eur, lettreJour, libellePayeur, libellePour, ratioAnneauJour, reglement, restantParJour, texteAnneauJour, totalSejour, totauxParCategorie, totauxParJour, totauxParPersonne, trierDepenses, POURS } from '../../../lib/vacances'
import type { DepenseVac } from '../../../lib/vacances'
import { PastilleSejour } from './icones'
import { useGlisserDepense } from './useGlisserDepense'
import { CategorieForm, DepenseForm, ImportOperation, SejourForm } from './Formulaires'

const court = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
export const periode = (a: string, b: string) => {
  const y = (d: string) => new Date(d).getFullYear()
  const l = (d: string, an: boolean) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(an ? { year: 'numeric' } : {}) })
  return `${l(a, y(a) !== y(b))} – ${l(b, true)}`
}

/** Barre fine réel / budget : neutre, rouge doux au dépassement. */
function BarreBudget({ reel, budget }: { reel: number; budget: number | null }) {
  const a = avancement(reel, budget)
  if (!a) return null
  return (
    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line" role="img" aria-label={`Budget consommé à ${Math.round(a.part * 100)} %`}>
      <span className={`block h-full rounded-full ${a.depasse ? 'bg-bad' : 'bg-ink-3'}`} style={{ width: `${a.part * 100}%` }} />
    </div>
  )
}


/** Anneau « dépensé du jour / enveloppe du jour ». Ambre seulement en cas de dépassement. */
function AnneauJour({ depense, enveloppe, onClick, titre }: {
  depense: number; enveloppe: number; onClick?: () => void; titre?: string
}) {
  const taille = 104, trait = 6
  const r = taille / 2 - trait / 2
  const circ = 2 * Math.PI * r
  const ratio = ratioAnneauJour(depense, enveloppe)
  const depasse = anneauJourDepasse(depense, enveloppe)
  const trace = ratio * circ
  const libelle = titre ?? `Dépensé aujourd’hui ${eur(depense)} sur ${eur(Math.max(0, enveloppe))}${depasse ? ', budget dépassé' : ''}`
  return (
    <div className={`mx-auto flex shrink-0 justify-center sm:mx-0 ${onClick ? 'cursor-pointer rounded-full' : ''}`}
      role={onClick ? 'button' : 'img'} aria-label={libelle}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } } : undefined}>
      <span className="relative inline-flex items-center justify-center" style={{ width: taille, height: taille }}>
        <svg width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} className="absolute inset-0" aria-hidden>
          <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="var(--color-line-2)" strokeWidth={trait} />
          <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={depasse ? 'var(--color-sun)' : 'var(--color-ink-3)'}
            strokeWidth={trait} strokeLinecap={trace > 0 ? 'round' : 'butt'}
            strokeDasharray={`${trace.toFixed(2)} ${circ.toFixed(2)}`}
            transform={`rotate(-90 ${taille / 2} ${taille / 2})`} />
        </svg>
        <span className={`relative max-w-[4.75rem] text-center text-[12px] font-medium leading-tight tabular-nums ${depasse ? 'text-sun-soft' : 'text-ink'}`}>
          {texteAnneauJour(depense, enveloppe)}
        </span>
      </span>
    </div>
  )
}

export function FicheSejour() {
  const { id } = useParams()
  const navigate = useNavigate()
  const sejour = useVacances((s) => s.sejours.find((x) => x.id === id))
  const toutesCats = useVacances((s) => s.categories)
  const toutesDeps = useVacances((s) => s.depenses)
  const deplacer = useVacances((s) => s.deplacerDepense)
  const charge = useVacances((s) => s.charge)
  const erreur = useVacances((s) => s.erreur)
  useEffect(() => { void useVacances.getState().charger() }, [])
  const categories = useMemo(() => toutesCats.filter((c) => c.sejour_id === id).sort((a, b) => a.ordre - b.ordre), [toutesCats, id])
  const depenses = useMemo(() => toutesDeps.filter((d) => d.sejour_id === id), [toutesDeps, id])
  const [modif, setModif] = useState<null | 'sejour' | 'categorie' | 'import'>(null)
  const [depense, setDepense] = useState<{ d?: DepenseVac; cat?: string } | null>(null)
  const [catEditee, setCatEditee] = useState<string | null>(null)
  const [jourFiltre, setJourFiltre] = useState<string | null>(null)
  const { glisse, debut, vientDeGlisser } = useGlisserDepense(deplacer)
  useEffect(() => {
    if (!jourFiltre) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setJourFiltre(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [jourFiltre])

  if (!sejour && !charge) return <p className="py-10 text-center text-sm text-ink-3">Chargement…</p>
  if (!sejour) return (
    <div className="space-y-3 py-6 text-center text-sm text-ink-3">
      <p>Séjour introuvable.</p><Link to="/finances/vacances" className="text-sun-soft">Retour aux séjours</Link>
    </div>
  )

  const total = totalSejour(depenses)
  const parPers = totauxParPersonne(depenses)
  const rg = reglement(depenses)
  const aujourdhui = aujourdhuiLocal()
  const jours = totauxParJour(sejour, depenses, categories)
  const vue = depensesDuJour(depenses, jourFiltre)
  const parCat = totauxParCategorie(categories, vue)
  const jourAnneau = jourFiltre ?? aujourdhui
  const restant = restantParJour(sejour, depenses, categories, jourAnneau)
  // Une semaine par ligne (alignée sur le lundi) dès qu'il y a plus de 7 jours ; sinon une seule ligne.
  const colonnes = Math.min(7, Math.max(1, jours.length))
  const decalage = jours.length > 7 && jours[0] ? (new Date(jours[0].date + 'T00:00:00Z').getUTCDay() + 6) % 7 : 0
  const av = avancement(total, sejour.budget)
  const catEdit = categories.find((c) => c.id === catEditee)

  return (
    <div className="min-w-0 max-w-full space-y-4">
      {erreur && <p className="text-sm text-bad">{erreur}</p>}
      <Link to="/finances/vacances" className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"><ArrowLeft size={15} /> Séjours</Link>

      <section className="card space-y-4 p-4">
        <header className="flex items-center gap-3">
          <PastilleSejour sejour={sejour} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">{sejour.nom}</h2>
            <p className="text-sm text-ink-3">{periode(sejour.debut, sejour.fin)}</p>
          </div>
          <button onClick={() => setModif('sejour')} className="btn-ghost p-2" aria-label="Modifier le séjour"><Pencil size={15} /></button>
        </header>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums">{eur(total)}</span>
            {sejour.budget != null && <span className="text-sm text-ink-3 tabular-nums">sur {eur(sejour.budget)}</span>}
          </div>
          <BarreBudget reel={total} budget={sejour.budget} />
          {av && <p className={`mt-1 text-xs tabular-nums ${av.depasse ? 'text-bad' : 'text-ink-3'}`}>{av.depasse ? `Dépassement de ${eur(-av.reste)}` : `Reste ${eur(av.reste)}`}</p>}
        </div>

        <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3">
          {POURS.map((p) => (
            <div key={p.cle} className="min-w-0">
              <dt className="text-xs text-ink-3">{p.label}</dt>
              <dd className="truncate text-sm font-medium tabular-nums">{eur(parPers[p.cle])}</dd>
            </div>
          ))}
        </dl>

        <div className="min-w-0 space-y-3 border-t border-line pt-3">
          <div className={restant && restant.restantAujourdhui != null ? 'flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between' : 'min-w-0'}>
            <ul aria-label="Dépensé chaque jour" className="grid min-w-0 w-full max-w-full gap-y-2"
              style={{ gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` }}>
              {Array.from({ length: decalage }, (_, i) => <li key={`v${i}`} aria-hidden />)}
              {jours.map((j) => {
                const auj = j.date === aujourdhui
                const sel = j.date === jourFiltre
                return (
                  <li key={j.date} className="min-w-0">
                    <button type="button" aria-pressed={sel}
                      aria-label={`${court(j.date)}${j.total > 0 ? `, ${eur(Math.round(j.total))}` : ''}${sel ? ', filtre actif' : ''}`}
                      onClick={() => setJourFiltre(sel ? null : j.date)}
                      className={`flex w-full min-w-0 flex-col items-center gap-1 rounded-lg px-0.5 py-1 ${sel ? 'bg-panel-3 ring-1 ring-sun/40' : ''}`}>
                      <span className={`text-xs font-medium ${sel || auj ? 'text-sun-soft' : 'text-ink-3'}`}>{lettreJour(j.date)}</span>
                      <span className={`max-w-full truncate rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${j.total > 0 ? 'bg-panel-2 text-ink' : 'text-ink-3/60'}`}>
                        {j.total > 0 ? Math.round(j.total).toLocaleString('fr-FR') : '—'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {restant && restant.restantAujourdhui != null && (
              <AnneauJour depense={restant.depenseAujourdhui} enveloppe={restant.parJour}
                onClick={jourFiltre ? () => setJourFiltre(null) : undefined}
                titre={jourFiltre
                  ? `Dépensé le ${court(jourFiltre)} : ${eur(restant.depenseAujourdhui)} sur ${eur(Math.max(0, restant.parJour))}${anneauJourDepasse(restant.depenseAujourdhui, restant.parJour) ? ', budget dépassé' : ''}. Toucher pour enlever le filtre.`
                  : undefined} />
            )}
          </div>
          {restant && restant.restantAujourdhui == null && (
            <p className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-ink-3">Par jour</span>
              <span className={`font-medium tabular-nums ${restant.parJour < 0 ? 'text-bad' : 'text-sun-soft'}`}>{eur(restant.parJour)}</span>
            </p>
          )}
        </div>

        <p className="border-t border-line pt-3 text-sm">
          {rg.debiteur
            ? <><span className="font-medium">{libellePayeur(rg.debiteur)}</span> doit <span className="font-medium tabular-nums text-sun-soft">{eur(rg.montant)}</span> à <span className="font-medium">{libellePayeur(rg.creancier!)}</span></>
            : <span className="text-ink-3">Les comptes sont équilibrés.</span>}
        </p>
      </section>

      <div className="flex min-w-0 max-w-full flex-wrap gap-2">
        <button onClick={() => setDepense({})} className="btn-sun flex items-center gap-1.5 px-3.5 py-2 text-sm"><Plus size={15} /> Dépense</button>
        <button onClick={() => setModif('import')} className="btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-sm"><Landmark size={15} /> Importer une opération</button>
        <button onClick={() => setModif('categorie')} className="btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-sm"><Plus size={15} /> Catégorie</button>
      </div>

      <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
        {categories.map((c) => {
          const lignes = trierDepenses(vue.filter((d) => d.categorie_id === c.id))
          if (jourFiltre && lignes.length === 0) return null
          const cible = glisse?.cible === c.id
          return (
            <section key={c.id} data-cat={c.id}
              className={`card min-w-0 max-w-full p-3 transition-colors ${cible ? '!border-sun' : ''}`}>
              <header className="flex min-w-0 items-start gap-2">
                <button onClick={() => setCatEditee(c.id)} className="min-w-0 flex-1 text-left" aria-label={`Modifier la catégorie ${c.nom}`}>
                  <div className="flex min-w-0 items-baseline justify-between gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{c.nom}</h3>
                    <span className="shrink-0 whitespace-nowrap text-sm tabular-nums">{eur(parCat[c.id] ?? 0)}{c.budget != null && <span className="text-ink-3"> / {eur(c.budget)}</span>}</span>
                  </div>
                  <BarreBudget reel={parCat[c.id] ?? 0} budget={c.budget} />
                </button>
                <button onClick={() => setDepense({ cat: c.id })} className="btn-ghost -mt-0.5 shrink-0 p-1.5" aria-label={`Ajouter une dépense à ${c.nom}`}><Plus size={14} /></button>
              </header>
              <ul className="mt-2 min-h-8 min-w-0">
                {lignes.map((d, i) => (
                  <li key={d.id} data-ligne={d.id}
                    onPointerDown={(e) => debut(e, d.id, `${d.libelle} · ${eur(d.montant)}`)}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => { if (!vientDeGlisser.current) setDepense({ d }) }}
                    style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                    className={`flex min-w-0 cursor-pointer items-center gap-3 py-2 ${i > 0 && lignes[i - 1]!.date !== d.date ? 'border-t border-sun/25' : ''} ${glisse?.id === d.id ? 'opacity-30' : ''}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{d.libelle}</span>
                      <span className="block truncate text-xs text-ink-3">
                        {court(d.date)} · {libellePour(d.pour)} · payé par {libellePayeur(d.paye_par)}{d.devise !== 'EUR' && ` · ${d.montant_origine} ${d.devise}`}
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-sm tabular-nums">{eur(d.montant)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>

      {glisse && (
        <div className="pointer-events-none fixed z-[60] max-w-[16rem] truncate rounded-xl border border-sun bg-panel-3 px-3 py-2 text-sm shadow-lg"
          style={{ left: glisse.x, top: glisse.y, transform: 'translate(-50%, -120%)' }}>{glisse.texte}</div>
      )}

      {modif === 'sejour' && <SejourForm sejour={sejour} onClose={() => setModif(null)} onSupprime={() => navigate('/finances/vacances')} />}
      {modif === 'categorie' && <CategorieForm sejourId={sejour.id} onClose={() => setModif(null)} />}
      {modif === 'import' && <ImportOperation sejour={sejour} categories={categories} onClose={() => setModif(null)} />}
      {catEdit && <CategorieForm sejourId={sejour.id} categorie={catEdit} vide={!depenses.some((d) => d.categorie_id === catEdit.id)} onClose={() => setCatEditee(null)} />}
      {depense && <DepenseForm sejour={sejour} categories={categories} depense={depense.d} categorieId={depense.cat} dateInitiale={jourFiltre ?? undefined} onClose={() => setDepense(null)} />}
    </div>
  )
}
