import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Trash2, RotateCcw, Repeat, ListPlus, GripVertical, Users, Euro, Check, StickyNote, ExternalLink } from 'lucide-react'
import { useHorizon, vueCourante } from '../lib/store'
import type { ShoppingItem, ShoppingList, ShoppingSection } from '../lib/types'
import { Card, Modal, EmptyState } from '../components/ui'
import { lienPropre, trouverListeCourses } from '../lib/courses'
import { useGlisserLateral } from '../lib/useGlisserLateral'
import { confortDe, confortTropGrand, essentielDe, fourchette, montantLigne, niveauLigne, partConfortAmbre, partsBarre, texteColonne, textePartConfort, totauxListe } from '../lib/listes'
import type { Fourchette } from '../lib/listes'

const SECTIONS: { key: ShoppingSection; label: string }[] = [
  { key: 'alimentaire', label: 'Alimentaire' },
  { key: 'bio', label: 'Bio' },
  { key: 'non_alimentaire', label: 'Non-alimentaire' },
  { key: 'boucherie', label: 'Boucherie' },
]

/** Grille budget : 1re colonne = prix total de la ligne, barre, part confort à droite.
 *  L'Essentiel s'affiche dans la fenêtre d'édition. Mobile : libellé puis total à gauche
 *  et le bloc barre + part confort ancré à droite. Bureau : poignées, total, libellé, barre, part confort. */
const GRILLE = 'grid min-w-0 grid-cols-[6.25rem_minmax(0,1fr)_4.5rem_6.25rem] gap-x-1.5 md:grid-cols-[3.5rem_7.5rem_minmax(0,1fr)_minmax(8rem,1fr)_7.5rem] md:gap-x-2'
const COL_TOTAL = 'col-start-1 text-right text-[11px] tabular-nums md:col-start-2 md:text-xs'
const COL_BAR = 'col-start-3 self-center md:col-start-4'
const COL_CONF = 'col-start-4 text-right text-[11px] tabular-nums md:col-start-5 md:text-xs'

/** Barre proportionnelle Essentiel (neutre) / Confort (ambre). Largeur = 100 % du prix de la ligne. */
function BarreParts({ essentiel, confort, epaisse, estompee }: {
  essentiel: Fourchette | null; confort: Fourchette | null; epaisse?: boolean; estompee?: boolean
}) {
  const p = partsBarre(essentiel, confort)
  return (
    <div
      role="img"
      aria-label={`Essentiel ${texteColonne(essentiel)}, confort ${texteColonne(confort)}`}
      className={`flex w-full overflow-hidden rounded-full bg-line ${epaisse ? 'h-2' : 'h-1.5'} ${estompee ? 'opacity-50' : ''}`}>
      {p.essentiel > 0 && <span className="h-full shrink-0 bg-ink-3" style={{ width: `${p.essentiel * 100}%` }} />}
      {p.confort > 0 && <span className="h-full shrink-0 bg-sun" style={{ width: `${p.confort * 100}%` }} />}
    </div>
  )
}

const LIBELLES: Record<string, string> = Object.fromEntries(SECTIONS.map((x) => [x.key, x.label]))
/** Nom affiché d'une sous-liste : rayon connu, sinon le nom saisi ; '' = articles sans sous-liste. */
const libelleSection = (cle: string) => cle === '' ? 'Général' : LIBELLES[cle] ?? cle

/** Sous-listes d'une liste : celles choisies, sinon les 4 rayons d'une liste récurrente, sinon aucune ; « Général » si des articles n'en ont pas. */
function sectionsDe(list: ShoppingList, items: ShoppingItem[]): string[] {
  const base = list.sections?.length ? list.sections : list.recurrent ? SECTIONS.map((x) => x.key) : []
  if (!base.length) return []
  const orphelines = [...new Set(items.map((it) => it.section).filter((x): x is string => !!x && !base.includes(x)))]
  return [...(items.some((it) => !it.section) ? [''] : []), ...base, ...orphelines]
}

/** Regroupe des items par sous-catégorie, en respectant l'ordre d'apparition. */
function groupByCategory(items: ShoppingItem[]): { category: string | null; items: ShoppingItem[] }[] {
  const groups: { category: string | null; items: ShoppingItem[] }[] = []
  for (const it of items) {
    const cat = it.category ?? null
    let g = groups.find((x) => x.category === cat)
    if (!g) { g = { category: cat, items: [] }; groups.push(g) }
    g.items.push(it)
  }
  // les items sans catégorie en dernier
  return groups.sort((a, b) => (a.category === null ? 1 : 0) - (b.category === null ? 1 : 0))
}

const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} €`
/** « 3 € » ou « 3–5 € » ; '' sans prix. */
function textePrix(it: Pick<ShoppingItem, 'price_min' | 'price_max'>): string {
  const { price_min: a, price_max: b } = it
  if (a == null && b == null) return ''
  if (a == null || b == null || a === b) return eur((a ?? b)!)
  return `${eur(Math.min(a, b)).replace(' €', '')}–${eur(Math.max(a, b))}`
}
const nombre = (v: string): number | null => {
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Moi (en aperçu « Voir comme… », le compte regardé) et l'autre compte du foyer pour les listes, s'il existe (partage actif ouvrant « listes »). */
function useFoyer(): { moi: string | null; partenaire: string | null } {
  const s = useHorizon()
  const vue = vueCourante(s)
  const moi = vue && s.apercu ? vue.member_id : s.session?.user.id ?? null
  if (!vue) {
    // Propriétaire : le partenaire est le membre dont le partage actif ouvre « listes ».
    const p = s.partages.find((x) => x.owner_id === moi && x.actif && x.member_id && x.onglets.includes('listes'))
    return { moi, partenaire: p ? p.member_name || 'l’autre compte' : null }
  }
  return { moi, partenaire: vue.actif && vue.onglets.includes('listes') ? 'l’autre compte' : null }
}

export function ListesView() {
  const s = useHorizon()
  const { moi, partenaire } = useFoyer()
  const lists = useMemo(
    () => [...s.shoppingLists].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
    [s.shoppingLists])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<string>('alimentaire')
  const [creating, setCreating] = useState(false)

  // sélection par défaut = la liste « Courses » (raccourci du caddie), sinon la 1re liste
  useEffect(() => {
    if (selectedId && lists.some((l) => l.id === selectedId)) return
    setSelectedId((trouverListeCourses(lists, moi) ?? lists[0])?.id ?? null)
  }, [lists, selectedId, moi])

  const selected = lists.find((l) => l.id === selectedId) ?? null
  const items = useMemo(
    () => s.shoppingItems.filter((it) => it.list_id === selectedId).sort((a, b) => a.sort_order - b.sort_order),
    [s.shoppingItems, selectedId])

  return (
    <div className="rise space-y-2 pb-6 max-md:pb-[4.5rem]">
      {lists.length === 0 ? (
        <Card>
          <EmptyState hint="Crée une liste simple (ex. « Travaux ») ou une liste récurrente à 4 rayons.">
            Aucune liste pour l’instant.
          </EmptyState>
          <button onClick={() => setCreating(true)} className="btn-sun mx-auto mt-2 flex items-center gap-1.5 px-4 py-2 text-sm">
            <Plus size={15} /> Nouvelle liste
          </button>
        </Card>
      ) : (
        <div className="flex flex-col gap-2 lg:flex-row lg:gap-4">
          {/* Sélecteur de listes : une seule ligne défilante, « + » pour en créer une */}
          <div className="flex flex-row items-center gap-1.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:w-52 lg:flex-col lg:items-stretch lg:overflow-visible lg:overflow-y-visible">
            {lists.map((l) => (
              <button key={l.id} onClick={() => setSelectedId(l.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-sm transition-colors ${
                  selectedId === l.id ? 'border-sun/50 bg-sun/10 text-ink' : 'border-line text-ink-2 hover:bg-panel-2 hover:text-ink'
                }`}>
                {l.recurrent && <Repeat size={12} className="shrink-0 text-ink-3" />}
                <span className="truncate">{l.name}</span>
                {l.shared && <Users size={12} className="shrink-0 text-ink-3" aria-label="Partagée" />}
              </button>
            ))}
            <button onClick={() => setCreating(true)} title="Nouvelle liste" aria-label="Nouvelle liste"
              className="btn-ghost flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-line px-2.5 py-1 text-sm">
              <Plus size={14} /> <span className="max-lg:hidden">Nouvelle liste</span>
            </button>
          </div>

          {/* Contenu de la liste sélectionnée */}
          <div className="min-w-0 flex-1">
            {selected && <ListPanel list={selected} items={items} tab={tab} onTab={setTab} proprio={selected.user_id === moi} partenaire={partenaire} />}
          </div>
        </div>
      )}

      {creating && <ListForm onClose={() => setCreating(false)} onCreated={setSelectedId} count={lists.length} partenaire={partenaire} />}
    </div>
  )
}

function ListPanel({ list, items, tab, onTab, proprio, partenaire }: {
  list: ShoppingList; items: ShoppingItem[]; tab: string; onTab: (t: string) => void; proprio: boolean; partenaire: string | null
}) {
  const s = useHorizon()
  const sections = sectionsDe(list, items)
  const avecSous = sections.length > 0
  const courant = sections.includes(tab) ? tab : sections[0] ?? ''
  const shown = avecSous ? items.filter((it) => (it.section ?? '') === courant) : items
  const bought = shown.filter((it) => it.checked).length
  const reste = shown.filter((it) => !it.checked)
  const tMin = reste.reduce((n, it) => n + (it.price_min ?? it.price_max ?? 0), 0)
  const tMax = reste.reduce((n, it) => n + (it.price_max ?? it.price_min ?? 0), 0)
  const totalTexte = tMax > 0 ? textePrix({ price_min: tMin, price_max: tMax }) : ''
  const budget = !!list.avec_budget
  const totaux = budget ? totauxListe(shown) : null
  const volet = useRef<HTMLDivElement>(null)
  const [edition, setEdition] = useState<ShoppingItem | null>(null)
  // Glisser-déposer (doigt ou souris) par la poignée : avant/après un article (même liste, même sous-liste ou une autre),
  // ou sur l'onglet d'une sous-liste pour y déposer l'article en dernier.
  const [drag, setDrag] = useState<{ id: string; sur: { id: string; apres: boolean } | null; onglet: string | null } | null>(null)
  const debutDrag = (e: React.PointerEvent, it: ShoppingItem) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id: it.id, sur: null, onglet: null })
  }
  const bougeDrag = (e: React.PointerEvent) => {
    if (!drag) return
    const el = document.elementFromPoint(e.clientX, e.clientY)
    const ligne = el?.closest<HTMLElement>('[data-item-id]')
    const onglet = el?.closest<HTMLElement>('[data-onglet]')
    if (ligne && ligne.dataset.itemId !== drag.id) {
      const r = ligne.getBoundingClientRect()
      setDrag({ ...drag, sur: { id: ligne.dataset.itemId!, apres: e.clientY > r.top + r.height / 2 }, onglet: null })
    } else setDrag({ ...drag, sur: null, onglet: onglet ? onglet.dataset.onglet ?? null : null })
  }
  const finDrag = () => {
    const d = drag
    setDrag(null)
    const mobile = d && items.find((x) => x.id === d.id)
    if (!d || !mobile) return
    const reste = items.filter((x) => x.id !== d.id)
    let section = mobile.section ?? null
    let category = mobile.category
    let idx: number
    if (d.sur) {
      const cible = reste.find((x) => x.id === d.sur!.id)
      if (!cible) return
      idx = reste.indexOf(cible) + (d.sur.apres ? 1 : 0)
      section = cible.section ?? null
      category = cible.category
    } else if (d.onglet !== null) {
      section = d.onglet === '' ? null : d.onglet
      category = null
      idx = reste.length
    } else return
    const ordre = [...reste.slice(0, idx), { ...mobile, section, category }, ...reste.slice(idx)]
    ordre.forEach((x, i) => {
      const avant = items.find((y) => y.id === x.id)
      if (avant && (avant.sort_order !== i || (avant.section ?? null) !== (x.section ?? null) || avant.category !== x.category)) {
        void s.update('shopping_items', x.id, { sort_order: i, section: x.section ?? null, category: x.category })
      }
    })
  }
  const index = Math.max(0, sections.indexOf(courant))

  // Liste récurrente : un volet par rayon, on passe de l'un à l'autre en glissant le doigt (les onglets suivent, et inversement).
  const aller = (i: number, doux = true) => {
    const el = volet.current
    if (el && Math.round(el.scrollLeft / Math.max(1, el.clientWidth)) !== i) el.scrollTo({ left: i * el.clientWidth, behavior: doux ? 'smooth' : 'auto' })
  }
  useEffect(() => { if (avecSous) aller(index, false) }, [list.id, avecSous]) // eslint-disable-line react-hooks/exhaustive-deps
  // Molette sur la rangée des sous-listes : une cran = sous-liste suivante / précédente.
  const derniereMolette = useRef(0)
  const surMolette = (e: React.WheelEvent) => {
    if (sections.length < 2 || Date.now() - derniereMolette.current < 200) return
    const sens = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
    if (!sens) return
    const i = Math.min(sections.length - 1, Math.max(0, index + (sens > 0 ? 1 : -1)))
    const cible = sections[i]
    if (i === index || cible === undefined) return
    derniereMolette.current = Date.now()
    onTab(cible)
    aller(i)
  }
  // Glisser de côté hors des volets (en-tête, onglets, zone d'ajout, vide) : même effet que sur les articles.
  const voisine = (pas: number) => {
    const cible = avecSous ? sections[index + pas] : undefined
    return cible === undefined ? null : () => { onTab(cible); aller(index + pas) }
  }
  const glisser = useGlisserLateral(voisine(-1), voisine(1))
  const surDefilement = () => {
    const el = volet.current
    if (!el) return
    const sec = sections[Math.round(el.scrollLeft / Math.max(1, el.clientWidth))]
    if (sec !== undefined && sec !== courant) onTab(sec)
  }
  // Nouvelle sous-liste (comme les rayons de Courses) : le nom est gardé dans la liste, même vide.
  const ajouterSousListe = () => {
    const nom = window.prompt('Nom de la sous-liste')?.trim()
    if (!nom) return
    const existante = sections.find((x) => libelleSection(x).toLowerCase() === nom.toLowerCase())
    if (existante !== undefined) { onTab(existante); return }
    const base = list.sections?.length ? list.sections : list.recurrent ? SECTIONS.map((x) => x.key) : []
    void s.update('shopping_lists', list.id, { sections: [...base, nom] })
    onTab(nom)
  }

  // Clic sur un endroit vide de la liste : on passe à la saisie d'un nouvel article.
  const champAjout = useRef<HTMLInputElement>(null)
  const clicVide = (e: React.MouseEvent<HTMLDivElement>) => {
    const cible = e.target as HTMLElement
    // `contains` écarte les fenêtres et la barre d'ajout (portails : leurs clics remontent aussi ici).
    if (!e.currentTarget.contains(cible) || cible.closest('button, a, input, textarea, label, li')) return
    champAjout.current?.focus({ preventScroll: true })
  }

  const articles = (liste: ShoppingItem[]) => liste.length === 0 ? (
    <p className="py-3 text-sm text-ink-3">Aucun article ici. Ajoute-en un ci-dessous.</p>
  ) : (
    <div className="space-y-2">
      {budget && (
        <div className={`${GRILLE} mb-0.5`}>
          <span className={`${COL_BAR} col-span-2 text-right text-[11px] font-semibold uppercase tracking-wide text-sun-soft md:col-span-1 md:col-start-5`}>Part confort</span>
        </div>
      )}
      {groupByCategory(liste).map((g) => (
        <div key={g.category ?? '__'}>
          {g.category && <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-3">{g.category}</p>}
          <ul className="space-y-0.5">
            {g.items.map((it) => (
              <li key={it.id} data-item-id={it.id}
                onClick={() => setEdition(it)}
                className={`group cursor-pointer ${budget ? `${GRILLE} items-center` : 'flex min-w-0 flex-col'} ${
                  drag?.id === it.id ? 'opacity-40' : ''} ${
                  drag?.sur?.id === it.id ? (drag.sur.apres ? 'border-b-2 border-sun' : 'border-t-2 border-sun') : ''}`}>
                <div className={`flex min-w-0 items-center gap-1 ${budget ? 'col-span-4 md:contents' : ''}`}>
                  <div className="flex shrink-0 items-center gap-1 md:col-start-1 md:row-start-1">
                    <button type="button" aria-label="Déplacer" title="Glisser pour déplacer"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => debutDrag(e, it)} onPointerMove={bougeDrag} onPointerUp={finDrag} onPointerCancel={() => setDrag(null)}
                      className="shrink-0 cursor-grab touch-none p-1 text-ink-3 active:cursor-grabbing"><GripVertical size={14} /></button>
                    <button type="button" role="checkbox" aria-checked={it.checked}
                      aria-label={it.checked ? 'Décocher' : 'Cocher'}
                      onClick={(e) => { e.stopPropagation(); void s.update('shopping_items', it.id, { checked: !it.checked }) }}
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
                        it.checked ? 'border-ink-2 bg-ink-2 text-panel' : 'border-ink-3'}`}>
                      {it.checked && <Check size={11} strokeWidth={3} />}
                    </button>
                  </div>
                  <span className={`min-w-0 flex-1 py-1 ${budget ? 'md:col-start-3 md:row-start-1' : 'flex items-baseline justify-between gap-2'}`}>
                    <span className={`min-w-0 break-words text-sm ${it.checked ? 'text-ink-3 line-through' : budget && partConfortAmbre(montantLigne(it), confortDe(it)) ? 'text-sun-soft' : 'text-ink'}`}>{it.label}</span>
                    {(it.note || it.link) && (
                      <span className="ml-1.5 inline-flex shrink-0 items-center gap-1 align-middle text-ink-3">
                        {it.note && <StickyNote size={12} aria-label="Note" />}
                        {it.link && (
                          <a href={it.link} target="_blank" rel="noopener noreferrer" title={it.link} aria-label="Ouvrir le lien"
                            onClick={(e) => e.stopPropagation()} className="hover:text-sun"><ExternalLink size={12} /></a>
                        )}
                      </span>
                    )}
                    {!budget && textePrix(it) && <span className="shrink-0 text-xs tabular-nums text-ink-3">{textePrix(it)}</span>}
                  </span>
                </div>
                {budget && (
                  <>
                    <span className={`${COL_TOTAL} row-start-2 md:row-start-1 ${it.checked ? 'text-ink-3' : 'text-ink-2'}`}>{texteColonne(montantLigne(it))}</span>
                    <div className={`${COL_BAR} row-start-2 md:row-start-1`}>
                      <BarreParts essentiel={essentielDe(it)} confort={confortDe(it)} estompee={it.checked} />
                    </div>
                    <span className={`${COL_CONF} row-start-2 md:row-start-1 ${it.checked || !partConfortAmbre(montantLigne(it), confortDe(it)) ? 'text-ink-3' : 'text-sun-soft'}`}>{textePartConfort(confortDe(it))}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )

  return (
    <div onWheel={surMolette} onClick={clicVide} onTouchStart={glisser.onTouchStart} onTouchEnd={glisser.onTouchEnd}
      // La carte descend jusqu'à la barre d'ajout (le vide reste cliquable) sans jamais faire défiler la page.
      className="min-h-[calc(100dvh-16rem-env(safe-area-inset-bottom))] md:min-h-[calc(100dvh-9rem)] [&>*]:min-h-[inherit]">
    <Card className="!p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
          <h2 className="min-w-0 font-semibold">{list.name}</h2>
          {shown.length > 0 && <span className="text-xs text-ink-3">{bought}/{shown.length}</span>}
          {totalTexte && <span className="hidden text-xs text-ink-3 md:inline" title="Estimation des articles non cochés">· ≈ {totalTexte}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {proprio && partenaire && (
            <button onClick={() => void s.update('shopping_lists', list.id, { shared: !list.shared })}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition-colors hover:bg-panel-2 ${list.shared ? 'text-ink-2' : 'text-ink-3'}`}
              title={list.shared ? `Partagée avec ${partenaire} : ne plus partager` : `Partager avec ${partenaire}`}>
              <Users size={14} /> <span className="max-md:sr-only">{list.shared ? `Avec ${partenaire}` : 'Partager'}</span>
            </button>
          )}
          {!proprio && list.shared && (
            <span className="flex items-center gap-1.5 px-2 py-1 text-xs text-ink-3" title="Liste partagée : vous pouvez tous les deux la modifier">
              <Users size={14} /> <span className="max-md:sr-only">Partagée</span>
            </span>
          )}
          {proprio && (
            <button onClick={() => void s.update('shopping_lists', list.id, { avec_budget: !budget })}
              className={`btn-ghost p-1.5 ${budget ? '!border-sun/50 !text-sun-soft' : ''}`}
              title={budget ? 'Budget par article : activé' : 'Activer le budget par article (Essentiel / Confort)'} aria-label="Budget par article" aria-pressed={budget}>
              <Euro size={15} />
            </button>
          )}
          {!avecSous && (
            <button onClick={ajouterSousListe} className="btn-ghost p-1.5" title="Créer une sous-liste" aria-label="Créer une sous-liste">
              <ListPlus size={15} />
            </button>
          )}
          {bought > 0 && (
            <button onClick={() => void s.resetShopping(list.id)}
              className="btn-ghost flex items-center gap-1 px-2 py-1 text-xs" title="Tout décocher pour la prochaine fois">
              <RotateCcw size={13} /> Décocher
            </button>
          )}
          {proprio && (
            <button onClick={() => { if (confirm(`Supprimer la liste « ${list.name} » et tous ses articles ?`)) void s.remove('shopping_lists', list.id) }}
              className="btn-ghost p-1.5" title="Supprimer la liste" aria-label="Supprimer la liste">
              <Trash2 size={15} />
            </button>
          )}
        </div>
        {totalTexte && <p className="w-full text-xs text-ink-3 md:hidden" title="Estimation des articles non cochés">≈ {totalTexte}</p>}
      </div>

      {avecSous ? (
        <>
          <div className="mb-2 flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map((sec, i) => (
              <button key={sec || '__'} data-onglet={sec} onClick={() => { onTab(sec); aller(i) }}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-sm transition-colors ${
                  courant === sec ? 'bg-sun/15 text-sun-soft' : 'text-ink-2 hover:bg-panel-2 hover:text-ink'
                } ${drag?.onglet === sec ? 'ring-2 ring-sun' : ''}`}>
                {libelleSection(sec)}
              </button>
            ))}
            <button onClick={ajouterSousListe} title="Nouvelle sous-liste" aria-label="Nouvelle sous-liste"
              className="btn-ghost flex shrink-0 items-center rounded-lg border border-dashed border-line px-2 py-1"><Plus size={14} /></button>
          </div>
          <div ref={volet} onScroll={surDefilement} data-testid="volets-rayons"
            className="-mx-3 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map((sec) => (
              <div key={sec || '__'} className="w-full shrink-0 snap-center snap-always px-3">
                {articles(items.filter((it) => (it.section ?? '') === sec))}
              </div>
            ))}
          </div>
        </>
      ) : articles(shown)}

      {totaux && totaux.total.max > 0 && (
        <div className="mt-3 border-t border-line pt-2">
          <p className="mb-1 text-sm text-ink md:hidden">Total</p>
          <div className={`${GRILLE} items-center text-xs text-ink-3`}>
            <span className="hidden self-center text-sm text-ink md:col-start-1 md:row-start-1 md:block">Total</span>
            <span className={`${COL_TOTAL} row-start-2 font-semibold text-ink md:row-start-1`}>{texteColonne(totaux.total)}</span>
            <div className={`${COL_BAR} row-start-2 md:row-start-1`}>
              <BarreParts essentiel={totaux.essentiel} confort={totaux.confort} epaisse />
            </div>
            <span className={`${COL_CONF} row-start-2 md:row-start-1 ${partConfortAmbre(totaux.total, totaux.confort) ? 'text-sun-soft' : 'text-ink-3'}`}>{textePartConfort(totaux.confort)}</span>
          </div>
        </div>
      )}
      {edition && <EditItem item={edition} budget={budget} onClose={() => setEdition(null)} />}
      <AddItem champ={champAjout} list={list} section={avecSous && courant !== '' ? courant : null} count={items.length} />
    </Card>
    </div>
  )
}

function EditItem({ item, budget, onClose }: { item: ShoppingItem; budget: boolean; onClose: () => void }) {
  const s = useHorizon()
  const texte = (n: number | null | undefined) => n?.toString().replace('.', ',') ?? ''
  const [label, setLabel] = useState(item.label)
  const [min, setMin] = useState(texte(item.price_min))
  const [max, setMax] = useState(texte(item.price_max))
  const [cMin, setCMin] = useState(texte(item.confort_min))
  const [cMax, setCMax] = useState(texte(item.confort_max))
  const [note, setNote] = useState(item.note ?? '')
  const [lien, setLien] = useState(item.link ?? '')
  const lienValide = lienPropre(lien)
  const lienOk = !lien.trim() || lienValide !== null
  /** Deux bornes saisies → (bas, haut) ordonnés ; une seule → montant unique. */
  const bornes = (x: string, y: string): [number | null, number | null] => {
    let a = nombre(x), b = nombre(y)
    if (a === null && b !== null) { a = b; b = null }
    if (a !== null && b !== null && b < a) [a, b] = [b, a]
    return [a, b === a ? null : b]
  }
  const [pA, pB] = bornes(min, max)
  const [cA, cB] = bornes(cMin, cMax)
  const trop = budget && confortTropGrand(fourchette(pA, pB), fourchette(cA, cB))
  const apercuNiveau = budget && (cA !== null) ? niveauLigne({ price_min: pA, price_max: pB, confort_min: cA, confort_max: cB }) : null
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const v = label.trim()
    if (!v || trop || !lienOk) return
    await s.update('shopping_items', item.id, {
      label: v, price_min: pA, price_max: pB, note: note.trim() || null, link: lienValide,
      ...(budget ? { confort_min: cA, confort_max: cB } : {}),
    })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title="Modifier l’article">
      <form onSubmit={save} className="space-y-3">
        <input required value={label} onChange={(e) => setLabel(e.target.value)} autoFocus className="field w-full" />
        <div className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
          <input value={min} onChange={(e) => setMin(e.target.value)} inputMode="decimal" placeholder="Prix" className="field min-w-0 flex-1" />
          <span className="shrink-0">à</span>
          <input value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" placeholder="(fourchette)" className="field min-w-0 flex-1" />
          <span className="shrink-0">€</span>
        </div>
        {budget && (
          <div>
            <div className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
              <input value={cMin} onChange={(e) => setCMin(e.target.value)} inputMode="decimal" placeholder="Confort" aria-label="Part confort" className="field min-w-0 flex-1" />
              <span className="shrink-0">à</span>
              <input value={cMax} onChange={(e) => setCMax(e.target.value)} inputMode="decimal" placeholder="(fourchette)" aria-label="Part confort, haut" className="field min-w-0 flex-1" />
              <span className="shrink-0">€</span>
            </div>
            <p className={`mt-1 text-xs ${trop ? 'text-bad' : 'text-ink-3'}`}>
              {trop ? 'La part confort dépasse le prix.'
                : <>
                    Essentiel <span className="tabular-nums">{texteColonne(essentielDe({ price_min: pA, price_max: pB, confort_min: cA, confort_max: cB }))}</span>
                    {apercuNiveau === 'confort' && <> · ligne <span className="text-sun-soft">Confort</span></>}
                  </>}
            </p>
          </div>
        )}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" aria-label="Note" rows={2} className="field w-full text-sm" />
        <div>
          <div className="flex min-w-0 items-center gap-2">
            <input value={lien} onChange={(e) => setLien(e.target.value)} placeholder="Lien (https://…)" aria-label="Lien" inputMode="url"
              className={`field min-w-0 flex-1 text-sm ${lienOk ? '' : '!border-bad'}`} />
            {lienValide && (
              <a href={lienValide} target="_blank" rel="noopener noreferrer" className="btn-ghost shrink-0 p-2" title="Ouvrir le lien" aria-label="Ouvrir le lien">
                <ExternalLink size={15} />
              </a>
            )}
          </div>
          {!lienOk && <p className="mt-1 text-xs text-bad">Lien attendu : une adresse web (http ou https).</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" className="btn-ghost p-2" aria-label="Supprimer" title="Supprimer"
            onClick={() => {
              if (!confirm(`Supprimer « ${item.label} » ?`)) return
              void s.remove('shopping_items', item.id)
              onClose()
            }}>
            <Trash2 size={16} />
          </button>
          <button type="button" onClick={onClose} className="btn-ghost ml-auto px-4 py-2 text-sm">Annuler</button>
          <button type="submit" disabled={!!trop || !lienOk} className="btn-sun px-4 py-2 text-sm disabled:opacity-50">Enregistrer</button>
        </div>
      </form>
    </Modal>
  )
}

function AddItem({ champ, list, section, count }: { champ: React.RefObject<HTMLInputElement | null>; list: ShoppingList; section: string | null; count: number }) {
  const s = useHorizon()
  const [label, setLabel] = useState('')

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const v = label.trim()
    if (!v) return
    setLabel('')
    await s.insert('shopping_items', { list_id: list.id, label: v, section, category: null, sort_order: count })
  }

  // Barre d'ajout flottante : champ et bouton de validation toujours visibles en bas (au-dessus de la barre de raccourcis du téléphone).
  // Portail : dans la carte (fond flouté), `fixed` se calait sur la carte et la barre partait en bas de la liste.
  return createPortal(
    <form onSubmit={add}
      className="fixed inset-x-3 bottom-6 z-30 flex gap-2 rounded-2xl border border-line-2 bg-panel/95 p-2 shadow-lg shadow-black/40 backdrop-blur max-md:bottom-[calc(76px+env(safe-area-inset-bottom))] lg:left-56 lg:right-24">
      <input ref={champ} value={label} onChange={(e) => setLabel(e.target.value)}
        placeholder={section ? `Ajouter dans « ${libelleSection(section)} »…` : 'Ajouter un article…'}
        className="field flex-1" />
      <button type="submit" disabled={!label.trim()} aria-label="Ajouter" className="btn-sun px-3.5 py-2 text-sm disabled:opacity-50">
        <Plus size={16} />
      </button>
    </form>,
    document.body,
  )
}

const Case = ({ on, set, label, sous }: { on: boolean; set: (v: boolean) => void; label: string; sous?: string }) => (
  <label className="flex items-start gap-2 text-sm text-ink-2">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)}
      className="mt-0.5 accent-[color:var(--color-sun)]" />
    <span>{label}{sous && <span className="block text-xs text-ink-3">{sous}</span>}</span>
  </label>
)

function ListForm({ onClose, onCreated, count, partenaire }: { onClose: () => void; onCreated: (id: string) => void; count: number; partenaire: string | null }) {
  const s = useHorizon()
  const [name, setName] = useState('')
  const [recurrent, setRecurrent] = useState(false)
  const [shared, setShared] = useState(false)
  const [avecBudget, setAvecBudget] = useState(false)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const v = name.trim()
    if (!v) return
    const row = await s.insert<ShoppingList>('shopping_lists', {
      name: v, recurrent, sort_order: count,
      ...(partenaire && shared ? { shared: true } : {}), ...(avecBudget ? { avec_budget: true } : {}),
    })
    if (row) onCreated(row.id)
    onClose()
  }

  return (
    <Modal open onClose={onClose} title="Nouvelle liste">
      <form onSubmit={save} className="space-y-3">
        <input required value={name} onChange={(e) => setName(e.target.value)} autoFocus
          placeholder="Nom de la liste (ex. Travaux)" className="field w-full" />
        <Case on={recurrent} set={setRecurrent} label="Liste récurrente (4 rayons : alimentaire, bio, non-alimentaire)" />
        {partenaire && <Case on={shared} set={setShared} label={`Partager avec ${partenaire}`} sous="Vous la voyez et la modifiez tous les deux" />}
        <Case on={avecBudget} set={setAvecBudget} label="Budget par article" sous="Un prix, une part confort et Essentiel / Confort sur chaque ligne" />
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Annuler</button>
          <button type="submit" className="btn-sun px-4 py-2 text-sm">Créer</button>
        </div>
      </form>
    </Modal>
  )
}
