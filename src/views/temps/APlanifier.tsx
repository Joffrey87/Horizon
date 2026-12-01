import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { useHorizon } from '../../lib/store'
import {
  PROJECTION_APLANIFIER, avecListe, encoderGlisse, decoderGlisse, lireListe, modeleDeTache, renvoyableEnListe,
  type ElementListe, type SourceListe,
} from '../../lib/aPlanifier'
import { readDrag } from './partage'

/** Colonne « À planifier » des vues Semaine et Mois (ordinateur), en deux parties : en haut la liste COMMUNE
 *  (la même dans les deux vues), en bas la liste de la semaine ou du mois affiché.
 *  Un élément se glisse sur un jour de l'Agenda (fenêtre de création pré-remplie, puis il quitte la liste) ;
 *  un évènement de l'Agenda se glisse dans la liste (il quitte l'Agenda, la liste garde ses infos). */

// ---- Écritures : une seule file pour le panneau et l'Agenda (dépôt d'un élément) ----
let file: Promise<void> = Promise.resolve()
let enCours = 0
/** Panneaux affichés, prévenus quand toutes les écritures sont faites (ils se recalent sur la base). */
const auRepos = new Set<() => void>()

/** Modifie une liste dans le layout, à la suite des autres écritures. */
export function majListe(source: SourceListe, fn: (liste: ElementListe[]) => ElementListe[]): Promise<void> {
  enCours++
  file = file.then(async () => {
    const s = useHorizon.getState()
    const cur = s.layouts.find((l) => l.projection === PROJECTION_APLANIFIER)
    const data = avecListe(cur?.data, source, fn(lireListe(cur?.data, source)))
    if (cur) await s.update('layouts', cur.id, { data, updated_at: new Date().toISOString() })
    else await s.insert('layouts', { name: 'À planifier', projection: PROJECTION_APLANIFIER, is_default: false, data })
  }).finally(() => { enCours--; if (!enCours) auRepos.forEach((f) => f()) })
  return file
}

/** L'élément d'une liste (pour un dépôt sur l'Agenda). */
export function elementListe(source: SourceListe, id: string): ElementListe | null {
  const cur = useHorizon.getState().layouts.find((l) => l.projection === PROJECTION_APLANIFIER)
  return lireListe(cur?.data, source).find((e) => e.id === id) ?? null
}

// ---- Largeur réglable (mémorisée sur l'appareil) ----
const CLE_LARGEUR = 'horizon.aplanifier.largeur'
const LARGEUR_DEFAUT = 150
const borne = (n: number) => Math.min(420, Math.max(90, Math.round(n)))
export function useLargeurAPlanifier(): [number, (n: number) => void] {
  const [l, setL] = useState(() => {
    const v = Number(localStorage.getItem(CLE_LARGEUR))
    return Number.isFinite(v) && v > 0 ? borne(v) : LARGEUR_DEFAUT
  })
  const regler = (n: number) => { const b = borne(n); setL(b); localStorage.setItem(CLE_LARGEUR, String(b)) }
  return [l, regler]
}

export function APlanifier({ periode, titrePeriode, largeur, onLargeur, style }: {
  /** Liste du bas : `semaine:<lundi>` ou `mois:<AAAA-MM>`. */
  periode: SourceListe
  titrePeriode: string
  largeur: number
  onLargeur: (n: number) => void
  style?: React.CSSProperties
}) {
  const layout = useHorizon((s) => s.layouts.find((l) => l.projection === PROJECTION_APLANIFIER))
  const [commun, setCommun] = useState(() => lireListe(layout?.data, 'commun'))
  const [items, setItems] = useState(() => lireListe(layout?.data, periode))
  // Données enregistrées (ou changement de période) : on s'y recale dès qu'aucune écriture n'attend.
  useEffect(() => {
    const recaler = () => {
      const data = useHorizon.getState().layouts.find((l) => l.projection === PROJECTION_APLANIFIER)?.data
      setCommun(lireListe(data, 'commun')); setItems(lireListe(data, periode))
    }
    if (!enCours) recaler()
    auRepos.add(recaler)
    return () => { auRepos.delete(recaler) }
  }, [layout, periode])

  const maj = (source: SourceListe) => (fn: (l: ElementListe[]) => ElementListe[]) => {
    if (source === 'commun') setCommun(fn); else setItems(fn)
    void majListe(source, fn)
  }

  // Poignée du bord droit : glisser pour régler la largeur.
  const redimensionner = (e: React.PointerEvent) => {
    e.preventDefault()
    const x0 = e.clientX, l0 = largeur
    const bouge = (ev: PointerEvent) => onLargeur(l0 + ev.clientX - x0)
    const fin = () => { window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin) }
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', fin)
  }

  return (
    <section aria-label="À planifier" data-testid="a-planifier" style={style}
      className="relative flex min-h-0 min-w-0 flex-col gap-1.5 rounded-xl bg-white/[0.03] px-1 pb-1.5">
      <ListeLibre titre="Toujours" source="commun" items={commun} onChange={maj('commun')} />
      <div className="border-t border-line-2/50" />
      <ListeLibre titre={titrePeriode} source={periode} items={items} onChange={maj(periode)} />
      <div role="separator" aria-orientation="vertical" aria-label="Largeur de la liste" title="Glisser pour régler la largeur"
        onPointerDown={redimensionner} onDoubleClick={() => onLargeur(LARGEUR_DEFAUT)}
        className="absolute inset-y-2 -right-1.5 z-10 w-2 cursor-col-resize rounded-full transition-colors hover:bg-sun/30" />
    </section>
  )
}

function ListeLibre({ titre, source, items, onChange }: {
  titre: string; source: SourceListe; items: ElementListe[]; onChange: (fn: (l: ElementListe[]) => ElementListe[]) => void
}) {
  const [texte, setTexte] = useState('')
  // Glisser-déposer : réordonner (élément saisi ici), ou recevoir un évènement de l'Agenda / un élément de l'autre liste.
  const [saisi, setSaisi] = useState<string | null>(null)
  const [visee, setVisee] = useState<{ id: string | null; apres: boolean } | null>(null)
  const [accueil, setAccueil] = useState(false)

  const ajouter = (e: React.FormEvent) => {
    e.preventDefault()
    const t = texte.trim()
    if (!t) return
    setTexte('')
    onChange((l) => [...l, { id: crypto.randomUUID(), texte: t, fait: false }])
  }

  /** Position d'insertion visée dans `liste`. */
  const position = (liste: ElementListe[]) => {
    const v = visee
    const cible = v?.id ? liste.findIndex((x) => x.id === v.id) : -1
    return cible < 0 ? liste.length : cible + (v?.apres ? 1 : 0)
  }
  const inserer = (el: ElementListe) => onChange((l) => { const r = l.filter((x) => x.id !== el.id); const i = position(r); return [...r.slice(0, i), el, ...r.slice(i)] })

  const deposer = (e: React.DragEvent) => {
    e.preventDefault()
    setAccueil(false)
    const mobile = saisi ? items.find((x) => x.id === saisi) : null
    setSaisi(null)
    if (mobile) { if (visee) inserer(mobile); setVisee(null); return }
    const d = readDrag(e)
    setVisee(null)
    if (!d) return
    const s = useHorizon.getState()
    if (d.kind === 'task') {
      // Évènement de l'Agenda → la liste (avec ses infos) ; il quitte l'Agenda.
      const t = s.tasks.find((x) => x.id === d.id)
      if (!t) return
      if (!renvoyableEnListe(t)) { useHorizon.setState({ error: 'Cet évènement vient d’un agenda synchronisé ou se répète : il reste dans l’Agenda.' }); return }
      inserer({ id: crypto.randomUUID(), texte: t.title, fait: false, tache: modeleDeTache(t) })
      void s.remove('tasks', t.id)
    } else if (d.kind === 'liste') {
      // Élément de l'autre liste (commune ↔ période) : il change de liste.
      const g = decoderGlisse(d.id)
      if (!g || g.source === source) return
      const el = elementListe(g.source, g.id)
      if (!el) return
      inserer(el)
      void majListe(g.source, (l) => l.filter((x) => x.id !== g.id))
    }
  }

  const restants = items.filter((i) => !i.fait).length
  return (
    <div aria-label={titre} className={`flex min-h-0 flex-1 flex-col rounded-lg ${accueil ? 'bg-sun/10 ring-1 ring-sun/60' : ''}`}
      onDragOver={(e) => {
        if (!saisi && !e.dataTransfer.types.includes('application/horizon')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (!saisi) setAccueil(true)
        setVisee((v) => v ?? { id: null, apres: true })
      }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { setAccueil(false); if (!saisi) setVisee(null) } }}
      onDrop={deposer}>
      <div className="mb-1 w-full py-0.5 text-center">
        <small className="block text-[10px] uppercase tracking-[0.08em] text-ink-3">{titre}</small>
        <span className="inline-block px-1 text-[13px] font-semibold text-ink">{items.length ? `${restants}/${items.length}` : '—'}</span>
      </div>
      <ul className="flex flex-col gap-0.5 overflow-y-auto [scrollbar-width:thin]">
        {items.map((i) => (
          <li key={i.id} draggable data-testid="aplanifier-element"
            title={i.tache ? `${i.texte}\nGarde ses infos (domaine, durée, lieu, notes…) : glisser sur un jour pour le reposer` : 'Glisser sur un jour pour en faire un évènement'}
            onDragStart={(e) => {
              e.dataTransfer.setData('application/horizon', JSON.stringify({ kind: 'liste', id: encoderGlisse({ source, id: i.id }) }))
              e.dataTransfer.effectAllowed = 'move'
              setSaisi(i.id)
            }}
            onDragEnd={() => { setSaisi(null); setVisee(null) }}
            onDragOver={(e) => {
              if (!saisi && !e.dataTransfer.types.includes('application/horizon')) return
              if (saisi === i.id) return
              e.preventDefault(); e.stopPropagation()
              if (!saisi) setAccueil(true)
              const r = e.currentTarget.getBoundingClientRect()
              setVisee({ id: i.id, apres: e.clientY > r.top + r.height / 2 })
            }}
            className={`group relative flex cursor-grab items-start gap-1 rounded-md border border-dashed px-1 py-0.5 ${
              i.tache ? 'border-sun/40' : 'border-line-2/70'} ${saisi === i.id ? 'opacity-40' : ''} ${
              visee?.id === i.id ? (visee.apres ? 'border-b-2 border-b-sun' : 'border-t-2 border-t-sun') : ''}`}>
            <button type="button" onClick={() => onChange((l) => l.map((x) => (x.id === i.id ? { ...x, fait: !x.fait } : x)))}
              aria-label={i.fait ? 'Remettre à planifier' : 'Marquer planifié'} aria-pressed={i.fait}
              className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${i.fait ? 'border-[#4cc79a] bg-[#4cc79a] text-[#0f0d0a]' : 'border-ink-3 hover:border-sun'}`}>
              {i.fait && <Check size={10} strokeWidth={3} />}
            </button>
            <span className={`min-w-0 flex-1 break-words text-[12px] leading-snug ${i.fait ? 'text-ink-3 line-through' : 'text-ink'}`}>{i.texte}</span>
            {/* Retirer : par-dessus le texte au survol, sans lui prendre de place. */}
            <button type="button" onClick={() => onChange((l) => l.filter((x) => x.id !== i.id))} aria-label="Retirer"
              className="absolute right-0.5 top-0.5 hidden rounded bg-panel/90 p-px text-ink-3 hover:text-ink group-hover:block"><X size={12} /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={ajouter} className="mt-1">
        <input value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="À planifier…" aria-label={`Ajouter — ${titre}`}
          className="field w-full !px-1.5 !py-1 text-[12px]" />
      </form>
    </div>
  )
}
