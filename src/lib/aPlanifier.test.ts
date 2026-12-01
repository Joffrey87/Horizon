// Tests des listes « À planifier » de l'Agenda (aPlanifier.ts).
import { describe, it, expect } from 'vitest'
import type { Task } from './types'
import { avecListe, decoderGlisse, encoderGlisse, lireListe, modeleDeTache, renvoyableEnListe, tacheDepuisElement } from './aPlanifier'

const el = (id: string) => ({ id, texte: id, fait: false })

describe('listes À planifier', () => {
  it('lit et écrit la liste commune, une semaine et un mois sans toucher aux autres', () => {
    let d = avecListe(undefined, 'commun', [el('a')])
    d = avecListe(d, 'semaine:2026-11-30', [el('b')])
    d = avecListe(d, 'mois:2026-12', [el('c')])
    expect(lireListe(d, 'commun').map((e) => e.id)).toEqual(['a'])
    expect(lireListe(d, 'semaine:2026-11-30').map((e) => e.id)).toEqual(['b'])
    expect(lireListe(d, 'mois:2026-12').map((e) => e.id)).toEqual(['c'])
    expect(lireListe(d, 'mois:2027-01')).toEqual([])
  })
  it('oublie les mois les plus anciens au-delà de 6', () => {
    let d = avecListe(undefined, 'commun', [])
    for (let m = 1; m <= 8; m++) d = avecListe(d, `mois:2026-${String(m).padStart(2, '0')}`, [el(String(m))])
    expect(Object.keys(d.mois!).sort()).toEqual(['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'])
  })
  it('un évènement renvoyé garde ses infos et se repose à la date visée, durée en jours comprise', () => {
    const t = {
      id: 't', title: 'Alsace 🍇', domain_id: 'd1', project_id: null, duration_min: 90, scheduled_date: '2026-12-03', end_date: '2026-12-06',
      is_task: false, importance: null, urgence: null, notable: true, location: 'Colmar', notes: 'Hôtel réservé', is_recurring: false,
    } as unknown as Task
    expect(renvoyableEnListe(t)).toBe(true)
    const m = modeleDeTache(t)
    expect(m.jours).toBe(3)
    const repose = tacheDepuisElement({ id: 'x', texte: t.title, fait: false, tache: m }, '2026-12-10')
    expect(repose).toMatchObject({ title: 'Alsace 🍇', scheduled_date: '2026-12-10', end_date: '2026-12-13', location: 'Colmar', notes: 'Hôtel réservé', domain_id: 'd1', duration_min: 90 })
    expect(tacheDepuisElement(el('Courses'), '2026-12-10')).toEqual({ title: 'Courses', scheduled_date: '2026-12-10' })
  })
  it('refuse les récurrences et les évènements synchronisés', () => {
    expect(renvoyableEnListe({ is_recurring: true, notes: null } as unknown as Task)).toBe(false)
    expect(renvoyableEnListe({ is_recurring: false, notes: 'source:gcal:x:y' } as unknown as Task)).toBe(false)
  })
  it('encode et décode un élément glissé', () => {
    expect(decoderGlisse(encoderGlisse({ source: 'mois:2026-12', id: 'e1' }))).toEqual({ source: 'mois:2026-12', id: 'e1' })
    expect(decoderGlisse('pas du json')).toBeNull()
  })
})
