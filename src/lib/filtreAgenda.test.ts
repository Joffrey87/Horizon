import { describe, expect, it } from 'vitest'
import { etapeMasquee, tacheMasquee } from './filtreAgenda'

const projets = [{ id: 'p1', domain_id: 'd1' }, { id: 'p2', domain_id: 'd2' }]

describe('filtres de l’Agenda', () => {
  it('rien de caché sans filtre', () => {
    expect(tacheMasquee({ domain_id: 'd1', project_id: null }, new Set(), projets)).toBe(false)
  })
  it('un domaine caché cache ses tâches et celles de ses projets', () => {
    const m = new Set(['d:d1'])
    expect(tacheMasquee({ domain_id: 'd1', project_id: null }, m, projets)).toBe(true)
    expect(tacheMasquee({ domain_id: null, project_id: 'p1' }, m, projets)).toBe(true)
    expect(tacheMasquee({ domain_id: 'd2', project_id: null }, m, projets)).toBe(false)
  })
  it('un projet caché ne cache que lui', () => {
    const m = new Set(['p:p1'])
    expect(tacheMasquee({ domain_id: 'd1', project_id: 'p1' }, m, projets)).toBe(true)
    expect(tacheMasquee({ domain_id: 'd1', project_id: null }, m, projets)).toBe(false)
    expect(etapeMasquee({ project_id: 'p1' }, m, projets)).toBe(true)
  })
  it('« sans domaine » cache ce qui n’a ni domaine ni projet', () => {
    const m = new Set(['sans'])
    expect(tacheMasquee({ domain_id: null, project_id: null }, m, projets)).toBe(true)
    expect(tacheMasquee({ domain_id: 'd2', project_id: null }, m, projets)).toBe(false)
  })
})
