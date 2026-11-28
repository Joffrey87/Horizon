// ================================================================
// Listes : prix, part « confort » et totaux (règles pures, testées dans listes.test.ts).
//
// Un article a un prix (ou une fourchette : price_min / price_max) et, dans une liste
// « avec budget », la part de ce prix qui relève du confort (confort_min / confort_max).
// Niveau d'une ligne : Essentiel si la part confort fait au plus 50 % du prix
// (milieux des fourchettes), Confort au-delà.
// ================================================================
import type { ShoppingItem } from './types'

export type Fourchette = { min: number; max: number }
type Prix = Pick<ShoppingItem, 'price_min' | 'price_max'>
type Confort = Pick<ShoppingItem, 'confort_min' | 'confort_max'>

/** Fourchette (min ≤ max) de deux bornes optionnelles ; null si aucune. */
export function fourchette(a: number | null | undefined, b: number | null | undefined): Fourchette | null {
  const x = a ?? b ?? null
  const y = b ?? a ?? null
  if (x == null || y == null) return null
  return { min: Math.min(x, y), max: Math.max(x, y) }
}

export const prixDe = (it: Prix) => fourchette(it.price_min, it.price_max)
export const confortDe = (it: Confort) => fourchette(it.confort_min, it.confort_max)
const milieu = (f: Fourchette | null) => (f ? (f.min + f.max) / 2 : 0)

export type Niveau = 'essentiel' | 'confort'

/** Essentiel tant que la part confort ≤ 50 % du prix (milieux). Sans prix, la part confort tient lieu de prix (elle est donc 100 %). */
export function niveauLigne(it: Prix & Confort): Niveau {
  const confort = milieu(confortDe(it))
  if (confort <= 0) return 'essentiel'
  const prix = milieu(prixDe(it))
  return prix <= 0 ? 'confort' : confort / prix > 0.5 ? 'confort' : 'essentiel'
}

/** Fourchette utilisée dans les totaux d'une ligne : son prix, à défaut sa part confort. */
export const montantLigne = (it: Prix & Confort): Fourchette | null => prixDe(it) ?? confortDe(it)

/** Part « essentiel » d'une ligne : le prix moins la part confort (bornes à bornes). Sans prix, 0. */
export function essentielDe(it: Prix & Confort): Fourchette | null {
  const p = prixDe(it)
  const c = confortDe(it)
  if (!p && !c) return null
  if (!p) return { min: 0, max: 0 }
  if (!c) return p
  return { min: Math.max(0, p.min - c.min), max: Math.max(0, p.max - c.max) }
}

export interface TotauxListe { essentiel: Fourchette; confort: Fourchette; total: Fourchette }

/** Totaux d'une liste : le total est la somme des prix (à défaut, de la part confort).
 *  « Confort » additionne les parts confort de toutes les lignes ; « Essentiel » est le reste. */
export function totauxListe(items: (Prix & Confort)[]): TotauxListe {
  const t: TotauxListe = { essentiel: { min: 0, max: 0 }, confort: { min: 0, max: 0 }, total: { min: 0, max: 0 } }
  for (const it of items) {
    const m = montantLigne(it)
    if (m) { t.total.min += m.min; t.total.max += m.max }
    const c = confortDe(it)
    if (c) { t.confort.min += c.min; t.confort.max += c.max }
  }
  t.essentiel = {
    min: Math.max(0, t.total.min - t.confort.min),
    max: Math.max(0, t.total.max - t.confort.max),
  }
  return t
}

const arrondi = (n: number) => Math.round(n * 100) / 100
const eur = (n: number) => `${Number.isInteger(arrondi(n)) ? arrondi(n) : arrondi(n).toFixed(2).replace('.', ',')}`
/** « 3 € » ou « 3–5 € » ; '' si rien. */
export function texteFourchette(f: Fourchette | null): string {
  if (!f || (f.min === 0 && f.max === 0)) return ''
  return f.min === f.max ? `${eur(f.min)} €` : `${eur(f.min)}–${eur(f.max)} €`
}

/** Colonne de montant : « — » si la fourchette est vide ou nulle. */
export const texteColonne = (f: Fourchette | null): string => texteFourchette(f) || '—'

/** Part confort affichée : « (20 €) » ou « (20–30 €) » ; « — » sans parenthèses si rien ou 0. */
export function textePartConfort(f: Fourchette | null): string {
  const t = texteFourchette(f)
  return t ? `(${t})` : '—'
}

/** Part confort ≥ 50 % du prix (milieux) ? À 50 % pile, oui (montant en ambre).
 *  Distinct de niveauLigne, qui reste Essentiel tant que la part est ≤ 50 %.
 *  Sans prix, la part confort tient lieu de prix (donc 100 %). */
export function partConfortAmbre(prix: Fourchette | null, confort: Fourchette | null): boolean {
  const c = milieu(confort)
  if (c <= 0) return false
  const p = milieu(prix)
  return p <= 0 ? true : c / p >= 0.5
}

/** Parts de la barre (0–1), d'après les milieux des fourchettes. La barre d'une ligne
 *  représente 100 % de son propre prix (pas la comparaison aux autres lignes). */
export function partsBarre(essentiel: Fourchette | null, confort: Fourchette | null): { essentiel: number; confort: number } {
  const e = Math.max(0, milieu(essentiel))
  const c = Math.max(0, milieu(confort))
  const tot = e + c
  if (tot <= 0) return { essentiel: 0, confort: 0 }
  return { essentiel: e / tot, confort: c / tot }
}

/** La part confort dépasse-t-elle le prix (incohérent) ? Sans prix saisi, rien à comparer. */
export function confortTropGrand(prix: Fourchette | null, confort: Fourchette | null): boolean {
  return !!prix && !!confort && confort.max > prix.max
}
