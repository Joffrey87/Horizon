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
  aller_retour: boolean     // Transport seulement : trajet aller/retour, hors budget « par jour »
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

export interface PartDecoupe { libelle: string; montant: number; categorie_id: string; pour: Pour; paye_par: Payeur; aller_retour?: boolean }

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

// --- Jours du séjour et budget par jour ------------------------------------------------------------

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const estTransport = (c: Pick<CategorieVac, 'nom'> | undefined) => !!c && norm(c.nom).includes('transport')
export const estHebergement = (c: Pick<CategorieVac, 'nom'> | undefined) => !!c && norm(c.nom).includes('hebergement')

/** Une dépense sort du « par jour » : Hébergement, ou Transport coché Aller/Retour. */
export function horsBudgetJour(d: Pick<DepenseVac, 'categorie_id' | 'aller_retour'>, cats: CategorieVac[]): boolean {
  const c = cats.find((x) => x.id === d.categorie_id)
  return estHebergement(c) || (estTransport(c) && d.aller_retour)
}

const MS_JOUR = 86_400_000
const enMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
const deMs = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Tous les jours de début à fin inclus ('yyyy-MM-dd'). */
export function joursDuSejour(debut: string, fin: string): string[] {
  if (fin < debut) return []
  const n = Math.round((enMs(fin) - enMs(debut)) / MS_JOUR) + 1
  return Array.from({ length: n }, (_, i) => deMs(enMs(debut) + i * MS_JOUR))
}

/** Première lettre du jour de la semaine : L M M J V S D. */
export const lettreJour = (date: string) => 'DLMMJVS'[new Date(enMs(date)).getUTCDay()]!

/** Date du jour dans le fuseau de l'appareil ('yyyy-MM-dd'). */
export function aujourdhuiLocal(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}


/** Date proposée pour une nouvelle dépense : le jour filtré, sinon aujourd'hui borné au séjour. */
export function dateDepenseParDefaut(
  sejour: Pick<Sejour, 'debut' | 'fin'>,
  aujourdhui: string,
  dateInitiale?: string | null,
): string {
  if (dateInitiale) return dateInitiale
  if (aujourdhui < sejour.debut) return sejour.debut
  if (aujourdhui > sejour.fin) return sejour.fin
  return aujourdhui
}

/** Dépensé chaque jour du séjour, hors Hébergement et Transport Aller/Retour. */
export function totauxParJour(sejour: Pick<Sejour, 'debut' | 'fin'>, d: DepenseVac[], cats: CategorieVac[]): { date: string; total: number }[] {
  const par = new Map<string, number>()
  for (const x of d) if (!horsBudgetJour(x, cats)) par.set(x.date, (par.get(x.date) ?? 0) + cents(x.montant))
  return joursDuSejour(sejour.debut, sejour.fin).map((date) => ({ date, total: deCents(par.get(date) ?? 0) }))
}

export interface RestantJour {
  /** Enveloppe par jour : (budget − Hébergement − Transport A/R − dépensé avant aujourd'hui) ÷ jours restants. */
  parJour: number
  /** Dépensé aujourd'hui, hors Hébergement et Transport A/R ; 0 avant le séjour. */
  depenseAujourdhui: number
  /** Ce qu'il reste pour aujourd'hui : l'enveloppe moins le dépensé du jour ; null avant le séjour. */
  restantAujourdhui: number | null
  joursRestants: number
}

/** Budget par jour. Masqué (null) sans budget ou une fois le séjour fini. Avant le séjour : tous les jours comptent.
 *  Les dépenses hors « par jour » (Hébergement, Transport A/R) sont retirées du budget ET du dépensé,
 *  comme dans les pastilles ; les autres dépenses datées avant le jour courant sont déjà consommées. */
export function restantParJour(
  sejour: Pick<Sejour, 'debut' | 'fin' | 'budget'>, d: DepenseVac[], cats: CategorieVac[], aujourdhui: string,
): RestantJour | null {
  if (sejour.budget == null || sejour.budget <= 0 || aujourdhui > sejour.fin) return null
  const depart = aujourdhui < sejour.debut ? sejour.debut : aujourdhui
  const joursRestants = joursDuSejour(depart, sejour.fin).length
  if (joursRestants === 0) return null
  const dedans = d.filter((x) => !horsBudgetJour(x, cats))
  const reserve = d.filter((x) => horsBudgetJour(x, cats)).reduce((s, x) => s + cents(x.montant), 0)
  const avant = dedans.filter((x) => x.date < depart).reduce((s, x) => s + cents(x.montant), 0)
  const parJour = Math.round((cents(sejour.budget) - reserve - avant) / joursRestants) / 100
  const enSejour = aujourdhui >= sejour.debut
  const duJour = dedans.filter((x) => x.date === aujourdhui).reduce((s, x) => s + cents(x.montant), 0)
  return { parJour, depenseAujourdhui: enSejour ? deCents(duJour) : 0, restantAujourdhui: enSejour ? deCents(cents(parJour) - duJour) : null, joursRestants }
}


/** Remplissage de l'anneau du jour (0..1). Enveloppe ≤ 0 : plein dès qu'il y a une dépense. */
export function ratioAnneauJour(depense: number, enveloppe: number): number {
  if (enveloppe > 0) return Math.min(1, Math.max(0, depense / enveloppe))
  return depense > 0 ? 1 : 0
}

/** Ambre seulement si le budget du jour est atteint ou dépassé. Enveloppe ≤ 0 : dès la première dépense. */
export function anneauJourDepasse(depense: number, enveloppe: number): boolean {
  if (enveloppe > 0) return depense >= enveloppe
  return depense > 0
}

/** Libellé au centre de l'anneau, par ex. « 32 / 45 € ». Une enveloppe négative s'affiche comme 0. */
export function texteAnneauJour(depense: number, enveloppe: number): string {
  const court = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
  return `${court(depense)} / ${court(Math.max(0, enveloppe))} €`
}


/** Dans une catégorie : de la plus récente à la plus ancienne (date, puis ordre de création). */
export function trierDepenses(d: DepenseVac[]): DepenseVac[] {
  return [...d].sort((a, b) => b.date.localeCompare(a.date) || b.ordre - a.ordre)
}

/** Dépenses d'un jour donné ; toutes si jour est null (aucun filtre). */
export const depensesDuJour = (d: DepenseVac[], jour: string | null) =>
  jour ? d.filter((x) => x.date === jour) : d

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
