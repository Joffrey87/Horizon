// Filtres de l'Agenda : cacher les évènements d'un domaine, d'un projet, ou ceux
// qui n'ont ni l'un ni l'autre (agendas synchronisés, planning…). Règles pures.
import type { Project, Step, Task } from './types'

/** Clés d'un filtre : `d:<domaine>`, `p:<projet>`, ou `sans` (ni domaine ni projet). */
export type CleFiltre = `d:${string}` | `p:${string}` | 'sans'
export const SANS_DOMAINE: CleFiltre = 'sans'

/** Domaine effectif d'une tâche : le sien, à défaut celui de son projet. */
function domaineDe(t: Pick<Task, 'domain_id' | 'project_id'>, projets: Pick<Project, 'id' | 'domain_id'>[]): string | null {
  if (t.domain_id) return t.domain_id
  return t.project_id ? projets.find((p) => p.id === t.project_id)?.domain_id ?? null : null
}

export function tacheMasquee(t: Pick<Task, 'domain_id' | 'project_id'>, masques: ReadonlySet<string>, projets: Pick<Project, 'id' | 'domain_id'>[]): boolean {
  if (masques.size === 0) return false
  if (t.project_id && masques.has(`p:${t.project_id}`)) return true
  const d = domaineDe(t, projets)
  return d ? masques.has(`d:${d}`) : masques.has(SANS_DOMAINE)
}

export function etapeMasquee(st: Pick<Step, 'project_id'>, masques: ReadonlySet<string>, projets: Pick<Project, 'id' | 'domain_id'>[]): boolean {
  return tacheMasquee({ project_id: st.project_id, domain_id: null }, masques, projets)
}
