// ================================================================
// Vacances (Finances) — règles pures : totaux, règlement entre Joffrey et Honorine,
// devises, découpage d'une opération bancaire. Aucune dépendance à l'écran ni à la base.
// Les montants sont calculés en centimes entiers pour éviter les écarts d'arrondi.
// ================================================================

export type Pour = 'couple' | 'honorine' | 'joffrey'
export type Personne = 'joffrey' | 'honorine'
export type Payeur = Personne | 'commun'

export const POURS: { cle: Pour; label: string }[] = [
  { cle: 'couple', label: 'Couple' }, { cle: 'honorine', label: 'Honorine' }, { cle: 'joffrey', label: 'Joffrey' },
]
export const PAYEURS: { cle: Payeur; label: string }[] = [
  { cle: 'joffrey', label: 'Joffrey' }, { cle: 'honorine', label: 'Honorine' }, { cle: 'commun', label: 'Commun' },
]
export const CATEGORIES_PAR_DEFAUT = ['Transport', 'Hébergement', 'Restauration', 'Achats']
export const DEVISES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'TND', 'TRY', 'JPY', 'AUD'] as const

export interface Sejour {
  id: string
  nom: string               // le lieu : « Crète »
  debut: string             // 'yyyy-MM-dd'
  fin: string
  budget: number | null     // € ; null = pas de budget
  icone: string | null      // clé d'icône (ICONES_SEJOUR) ou null
  image: string | null      // chemin Storage (ou URL de données en démo) ; prioritaire sur l'icône
}
export interface CategorieVac {
  id: string; sejour_id: string; nom: string; budget: number | null; ordre: number
}
export interface DepenseVac {
  id: string; sejour_id: string; categorie_id: string
  libelle: string
  montant: number           // toujours en € (montant_origine × taux)
  date: string
  pour: Pour
  paye_par: Payeur
  devise: string            // 'EUR' par défaut
  montant_origine: number   // = montant si EUR
  taux: number              // 1 si EUR : 1 unité de devise = taux €
  operation_id: string | null  // opération bancaire d'origine (fin_transactions), jamais modifiée
  ordre: number
}

export const cents = (n: number) => Math.round(n * 100)
export const deCents = (c: number) => c / 100

/** Conversion en € : 12 USD à 0,92 → 11,04. */
export const enEuros = (montantOrigine: number, taux: number) => deCents(cents(montantOrigine * taux))

export const somme = (l: Pick<DepenseVac, 'montant'>[]) => deCents(l.reduce((s, d) => s + cents(d.montant), 0))

export const totalSejour = (d: DepenseVac[]) => somme(d)

/** Total (€) de chaque catégorie du séjour, y compris les vides. */
export function totauxParCategorie(cats: CategorieVac[], d: DepenseVac[]): Record<string, number> {
  const r: Record<string, number> = Object.fromEntries(cats.map((c) => [c.id, 0]))
  for (const x of d) if (x.categorie_id in r) r[x.categorie_id] = deCents(cents(r[x.categorie_id]!) + cents(x.montant))
  return r
}

/** Total (€) par « pour qui » : Couple, Honorine, Joffrey. */
export function totauxParPersonne(d: DepenseVac[]): Record<Pour, number> {
  const r: Record<Pour, number> = { couple: 0, honorine: 0, joffrey: 0 }
  for (const x of d) r[x.pour] = deCents(cents(r[x.pour]) + cents(x.montant))
  return r
}

export interface Reglement {
  /** Qui doit de l'argent à l'autre ; null si les comptes sont équilibrés. */
  debiteur: Personne | null
  creancier: Personne | null
  montant: number
}

/** Qui doit combien : chacun doit sa part (couple = moitié chacun, « pour Honorine » = tout à Honorine, etc.)
 *  moins ce qu'il a payé. Un montant impair en centimes : le centime restant va à Joffrey (stable, jamais perdu).
 *  Une dépense « Payé par : Commun » (compte joint) n'entre pas dans le calcul, quel que soit « pour qui ». */
export function reglement(d: DepenseVac[]): Reglement {
  let soldeJoffrey = 0 // + : Joffrey a avancé plus que sa part
  for (const x of d) {
    if (x.paye_par === 'commun') continue
    const c = cents(x.montant)
    const partJoffrey = x.pour === 'joffrey' ? c : x.pour === 'honorine' ? 0 : Math.ceil(c / 2)
    const paye = x.paye_par === 'joffrey' ? c : 0
    soldeJoffrey += paye - partJoffrey
  }
  if (soldeJoffrey === 0) return { debiteur: null, creancier: null, montant: 0 }
  return soldeJoffrey > 0
    ? { debiteur: 'honorine', creancier: 'joffrey', montant: deCents(soldeJoffrey) }
    : { debiteur: 'joffrey', creancier: 'honorine', montant: deCents(-soldeJoffrey) }
}

/** Réel contre budget : reste (négatif = dépassement) et part consommée (0..1 plafonnée pour la barre). */
export function avancement(reel: number, budget: number | null) {
  if (budget == null || budget <= 0) return null
  return { reste: deCents(cents(budget) - cents(reel)), part: Math.min(1, reel / budget), depasse: reel > budget }
}

// --- Découpage d'une opération bancaire -----------------------------------------------------------

export interface PartDecoupe { libelle: string; montant: number; categorie_id: string; pour: Pour; paye_par: Payeur }

/** Écart (€) entre le montant de l'opération et la somme des sous-lignes : 0 = le compte est bon. */
export const ecartDecoupe = (montantOperation: number, parts: Pick<PartDecoupe, 'montant'>[]) =>
  deCents(cents(Math.abs(montantOperation)) - parts.reduce((s, p) => s + cents(p.montant), 0))

/** Erreur à afficher, ou null si le découpage est valide (somme exacte, libellés remplis, montants > 0). */
export function erreurDecoupe(montantOperation: number, parts: PartDecoupe[]): string | null {
  if (!parts.length) return 'Ajoutez au moins une ligne.'
  if (parts.some((p) => !p.libelle.trim())) return 'Chaque ligne a besoin d’un libellé.'
  if (parts.some((p) => !(p.montant > 0))) return 'Chaque montant doit être supérieur à 0.'
  const e = ecartDecoupe(montantOperation, parts)
  if (e > 0) return `Il reste ${e.toFixed(2).replace('.', ',')} € à répartir.`
  if (e < 0) return `Les lignes dépassent l’opération de ${(-e).toFixed(2).replace('.', ',')} €.`
  return null
}

/** Répartit un montant en n parts égales (le reste en centimes va aux premières). */
export function partsEgales(montant: number, n: number): number[] {
  const c = cents(Math.abs(montant)), base = Math.floor(c / n), reste = c - base * n
  return Array.from({ length: n }, (_, i) => deCents(base + (i < reste ? 1 : 0)))
}

/** Les dépenses déjà tirées de ces opérations : on ne les propose plus à l'import. */
export const operationsDejaPrises = (d: DepenseVac[]) => new Set(d.map((x) => x.operation_id).filter((x): x is string => !!x))

/** « Payé par » proposé à l'import d'une opération : Commun si elle vient du compte joint
 *  (`fin_accounts.owner === 'commun'`, y compris une carte débité sur ce compte) ; sinon le titulaire du compte. */
export function payeParDepuisCompte(owner: string | null | undefined): Payeur {
  if (owner === 'commun') return 'commun'
  if (owner === 'honorine') return 'honorine'
  return 'joffrey'
}

// --- Affichage -----------------------------------------------------------------------------------

export const eur = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`
export const nombre = (v: string): number | null => {
  const n = parseFloat(v.replace(',', '.').replace(/\s/g, ''))
  return Number.isFinite(n) && n >= 0 ? n : null
}
export const libellePour = (p: Pour) => POURS.find((x) => x.cle === p)!.label
export const libellePayeur = (p: Payeur) => PAYEURS.find((x) => x.cle === p)!.label

/** Du plus récent au plus ancien (début de séjour). */
export const trierSejours = (s: Sejour[]) => [...s].sort((a, b) => b.debut.localeCompare(a.debut))

/** Taux « 1 devise = x € » depuis une source gratuite sans clé (frankfurter) ; null si indisponible. */
export async function tauxVersEuro(devise: string, f: typeof fetch = fetch): Promise<number | null> {
  if (devise === 'EUR') return 1
  try {
    const r = await f(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(devise)}&symbols=EUR`)
    if (!r.ok) return null
    const j = (await r.json()) as { rates?: { EUR?: number } }
    const t = j.rates?.EUR
    return typeof t === 'number' && t > 0 ? t : null
  } catch { return null }
}
