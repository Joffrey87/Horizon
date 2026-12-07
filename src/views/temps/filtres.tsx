// Filtres de l'Agenda (boutons de la barre du haut) : cacher un domaine, un projet,
// ou ce qui n'a ni l'un ni l'autre. Choix gardé sur l'appareil (localStorage).
// Ils ne s'appliquent QUE dans l'Agenda (FiltreAgendaCtx) : la case du jour de
// l'Accueil, qui réutilise DayCell, montre toujours tout.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { ChevronDown } from 'lucide-react'
import { useHorizon } from '../../lib/store'
import { etapeMasquee, SANS_DOMAINE, tacheMasquee } from '../../lib/filtreAgenda'
import { couleurProjet } from '../../lib/projectIcons'
import type { Step, Task } from '../../lib/types'

const CLE = 'horizon.agenda.filtres'

function lire(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLE) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}

export const useMasquesAgenda = create<{ masques: string[]; basculer: (cle: string) => void; toutAfficher: () => void }>((set, get) => {
  const ecrire = (masques: string[]) => {
    try { localStorage.setItem(CLE, JSON.stringify(masques)) } catch { /* stockage indisponible : choix non gardé */ }
    set({ masques })
  }
  return {
    masques: lire(),
    basculer: (cle) => { const m = get().masques; ecrire(m.includes(cle) ? m.filter((x) => x !== cle) : [...m, cle]) },
    toutAfficher: () => ecrire([]),
  }
})

/** Vrai dans l'Agenda : les filtres s'appliquent. */
export const FiltreAgendaCtx = createContext(false)

/** Tâches et étapes à AFFICHER (filtrées dans l'Agenda, toutes ailleurs). */
export function useAgendaVisible(): { tasks: Task[]; steps: Step[] } {
  const actif = useContext(FiltreAgendaCtx)
  const tasks = useHorizon((s) => s.tasks)
  const steps = useHorizon((s) => s.steps)
  const projets = useHorizon((s) => s.projects)
  const masques = useMasquesAgenda((m) => m.masques)
  return useMemo(() => {
    if (!actif || masques.length === 0) return { tasks, steps }
    const m = new Set(masques)
    return {
      tasks: tasks.filter((t) => !tacheMasquee(t, m, projets)),
      steps: steps.filter((st) => !etapeMasquee(st, m, projets)),
    }
  }, [actif, masques, tasks, steps, projets])
}

/** Une tâche tombe-t-elle dans la période [debut, fin] (dates ISO) ? */
function dansPeriode(t: { scheduled_date?: string | null; end_date?: string | null; due_date?: string | null }, debut: string, fin: string): boolean {
  const d = t.scheduled_date ?? t.due_date
  if (!d) return false
  return d <= fin && (t.end_date ?? d) >= debut
}

/** Boutons filtres : un par domaine (▾ = ses projets actifs), plus « Sans domaine ».
 *  Éteint = barré, avec le nombre d'évènements cachés sur la période affichée. */
export function FiltresAgenda({ debut, fin, compact = false }: { debut: string; fin: string; compact?: boolean }) {
  const s = useHorizon()
  const { masques, basculer, toutAfficher } = useMasquesAgenda()
  const [ouvert, setOuvert] = useState<string | null>(null)
  const boite = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: PointerEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(null) }
    document.addEventListener('pointerdown', fermer)
    return () => document.removeEventListener('pointerdown', fermer)
  }, [ouvert])

  const periode = useMemo(() => s.tasks.filter((t) => dansPeriode(t, debut, fin)), [s.tasks, debut, fin])
  const caches = (cle: string) => {
    const m = new Set([cle])
    return periode.filter((t) => tacheMasquee(t, m, s.projects)).length
      + (cle.startsWith('p:') ? s.steps.filter((st) => dansPeriode(st, debut, fin) && etapeMasquee(st, m, s.projects)).length : 0)
  }
  const sansDomaine = periode.some((t) => !t.domain_id && !t.project_id)
  const domaines = [...s.domains].sort((a, b) => a.sort_order - b.sort_order)
  if (domaines.length === 0 && !sansDomaine) return null

  const pastille = (cle: string, nom: string, couleur: string | undefined, projets?: number) => {
    const eteint = masques.includes(cle)
    const n = eteint ? caches(cle) : 0
    const projetsCaches = !eteint && masques.some((k) => k.startsWith('p:') && s.projects.find((p) => `p:${p.id}` === k)?.domain_id === cle.slice(2))
    return (
      <div key={cle} className="relative flex shrink-0 items-center">
        <button type="button" aria-pressed={!eteint} onClick={() => basculer(cle)}
          title={eteint ? `${nom} : caché${n ? ` (${n} sur la période)` : ''} — cliquer pour afficher` : `Cacher ${nom}`}
          className={`flex items-center gap-1 border py-0.5 pl-1.5 text-[11px] leading-tight transition-colors ${projets ? 'rounded-l-full border-r-0 pr-1' : 'rounded-full pr-2'} ${
            eteint ? 'border-line text-ink-3 hover:text-ink-2' : 'border-line-2 bg-white/[0.06] text-ink hover:bg-white/10'}`}>
          <span className={`h-2 w-2 shrink-0 rounded-full ${eteint ? 'opacity-40' : ''}`} style={{ background: couleur ?? 'var(--color-ink-3, #888)' }} />
          <span className={`${compact ? 'max-w-[5.5rem]' : 'max-w-[8rem]'} truncate ${eteint ? 'line-through' : ''}`}>{nom}</span>
          {eteint && n > 0 && <span className="rounded-full bg-white/10 px-1 text-[10px] tabular-nums text-ink-2">{n}</span>}
          {projetsCaches && <span className="h-1 w-1 rounded-full bg-sun" title="Des projets de ce domaine sont cachés" />}
        </button>
        {!!projets && (
          <button type="button" aria-label={`Projets de ${nom}`} aria-expanded={ouvert === cle} onClick={() => setOuvert(ouvert === cle ? null : cle)}
            className={`flex items-center self-stretch rounded-r-full border px-0.5 transition-colors ${eteint ? 'border-line text-ink-3' : 'border-line-2 bg-white/[0.06] text-ink-2 hover:bg-white/10'}`}>
            <ChevronDown size={11} />
          </button>
        )}
      </div>
    )
  }

  const projetsOuverts = ouvert ? s.projects.filter((p) => p.domain_id === ouvert.slice(2) && p.status === 'actif') : []
  return (
    // Trop étroit : la rangée défile de côté (sans barre) plutôt que de chevaucher la période.
    <div ref={boite} className="relative min-w-0 shrink">
      <div role="group" aria-label="Filtres de l’agenda" className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
      {domaines.map((d) => pastille(`d:${d.id}`, d.name, d.color, s.projects.filter((p) => p.domain_id === d.id && p.status === 'actif').length))}
      {sansDomaine && pastille(SANS_DOMAINE, 'Sans domaine', undefined)}
      {masques.length > 1 && (
        <button type="button" onClick={toutAfficher} className="shrink-0 px-1 text-[11px] text-ink-3 underline-offset-2 hover:text-ink-2 hover:underline">Tout afficher</button>
      )}
      </div>
      {ouvert && projetsOuverts.length > 0 && (
        <div className="card absolute right-0 top-full z-40 mt-1 max-h-[60vh] min-w-[12rem] overflow-y-auto p-1.5 text-[12px] shadow-xl">
          {masques.includes(ouvert) && <p className="px-1.5 pb-1 text-[11px] text-ink-3">Le domaine entier est caché.</p>}
          {projetsOuverts.map((p) => {
            const cle = `p:${p.id}`
            const eteint = masques.includes(cle)
            const n = eteint ? caches(cle) : 0
            return (
              <button key={p.id} type="button" aria-pressed={!eteint} onClick={() => basculer(cle)}
                className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white/[0.06]">
                <span className={`h-2 w-2 shrink-0 rounded-full ${eteint ? 'opacity-40' : ''}`} style={{ background: couleurProjet(p, s.domains) }} />
                <span className={`min-w-0 flex-1 truncate ${eteint ? 'text-ink-3 line-through' : ''}`}>{p.title}</span>
                {eteint && n > 0 && <span className="rounded-full bg-white/10 px-1 text-[10px] tabular-nums text-ink-2">{n}</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
