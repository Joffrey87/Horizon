import { installerPaies } from './moisPaie'
// ================================================================
// HORIZON — store global (zustand) : une seule source de vérité
// Les vues sont des projections de ces données, jamais des copies.
// ================================================================

import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { capturesEnAttente, depiler, echecReseau } from './capture'
import {
  actionPermise, appliquerActions, ecrireFile, enfiler, lireFile, marquerEnvoi, nouvelleAction, reseauAbsent,
  type OpHorsLigne,
} from './horsLigne/file'
import { ecrireCopie, enregistrerCopieFinances, lireCopie, oublierAppareil, ouvrirCopieFinances, sessionStockee } from './horsLigne/copie'
import { messageFonction } from './functionError'
import { ecrituresBudgetMois, LIGNE_BUDGET_MOIS } from './finances'
import { ecriturePermise, ecritChezLeProprietaire, listesVisibles, projetsVisibles, tachesVisibles, vueActive } from './partage'
import type {
  Birthday, CalendarFeed, CelesteProposal, CelesteRules, Check, Domain, FinAccount, FinBudget, FinCategory, FinDca,
  FinEcheance, FinGroup, FinMerchantAlias, FinLoan, FinHolding, FinLabel, FinLine, FinNetworth, FinPlanned, FinResteAjustement, FinEnergieConso, FinTarget, FinTransaction, GospelQuiz, Habit, HabitLog, Idea, Layout,
  NewsDigest, NewsKind, NewsTopic, Objective, OlafatcoJob, Partage, Project, PropositionAgenda, Review, Settings, ShoppingItem,
  ShoppingList, Step, Task,
} from './types'

type Table =
  | 'domains' | 'objectives' | 'projects' | 'steps' | 'tasks' | 'ideas'
  | 'habits' | 'habit_logs' | 'reviews' | 'layouts' | 'birthdays' | 'checks' | 'olafatco_jobs'
  | 'news_topics' | 'news_digests' | 'shopping_lists' | 'shopping_items' | 'calendar_feeds'
  | 'celeste_proposals'
  | 'fin_lines' | 'fin_accounts' | 'fin_categories' | 'fin_transactions' | 'fin_budgets' | 'fin_networth'
  | 'fin_holdings' | 'fin_targets' | 'fin_dca' | 'fin_planned' | 'fin_labels' | 'fin_groups' | 'fin_merchant_alias' | 'fin_echeances' | 'fin_loans' | 'fin_reste_ajustements'
  | 'partages'

interface HorizonState {
  session: Session | null
  recovery: boolean
  ready: boolean
  loading: boolean
  /** Dernier échec réseau/Supabase, en clair. Affiché par le bandeau du Shell.
   *  Sans lui, une panne se présentait comme un compte vide et une écriture
   *  perdue comme un succès. */
  error: string | null
  /** Captures faites hors ligne, encore sur l'appareil. Renvoyées dès que
   *  le réseau revient — se vider la tête ne dépend jamais du réseau. */
  enAttente: number
  /** Pas de réseau : l'app montre ce qu'elle a (copie de l'appareil ou dernier chargement). */
  horsLigne: boolean
  /** Date (ISO) des données affichées : dernier chargement réussi, ou copie de l'appareil. */
  donneesDu: string | null
  /** Petites actions faites hors ligne (cocher, noter une séance…), pas encore envoyées. */
  actionsEnAttente: number
  domains: Domain[]
  objectives: Objective[]
  projects: Project[]
  steps: Step[]
  tasks: Task[]
  ideas: Idea[]
  habits: Habit[]
  habitLogs: HabitLog[]
  reviews: Review[]
  layouts: Layout[]
  birthdays: Birthday[]
  checks: Check[]
  olafatcoJobs: OlafatcoJob[]
  newsTopics: NewsTopic[]
  newsDigests: NewsDigest[]
  shoppingLists: ShoppingList[]
  shoppingItems: ShoppingItem[]
  calendarFeeds: CalendarFeed[]
  /** Évènements d'agenda proposés à l'import, jamais encore acceptés. */
  propositionsAgenda: PropositionAgenda[]
  /** Agent Céleste : règles (null tant que l'agent n'a jamais tourné) et demandes vues. */
  celesteRules: CelesteRules | null
  celesteProposals: CelesteProposal[]
  settings: Settings | null
  /** Finances : chargées à la première ouverture de l'onglet, pas au démarrage
   *  (des milliers d'opérations que les autres pages n'utilisent pas). */
  finLoaded: boolean
  /** Finances ouvertes depuis la copie chiffrée de l'appareil (hors ligne, lecture seule) : sa date ; null sinon. */
  finCopieDu: string | null
  finLines: FinLine[]
  /** Ligne cachée qui porte le budget global du mois (voir LIGNE_BUDGET_MOIS) ; null tant qu'elle n'existe pas. */
  finBudgetMoisId: string | null
  finAccounts: FinAccount[]
  finCategories: FinCategory[]
  finTransactions: FinTransaction[]
  finBudgets: FinBudget[]
  finNetworth: FinNetworth[]
  finHoldings: FinHolding[]
  finTargets: FinTarget[]
  finDca: FinDca[]
  finPlanned: FinPlanned[]
  /** Règles d'intitulés locaux (motif → intitulé affiché). */
  finLabels: FinLabel[]
  finResteAjustements: FinResteAjustement[]
  finEnergie: FinEnergieConso[]
  finGroups: FinGroup[]
  finMerchantAlias: FinMerchantAlias[]
  /** Échéances des prêts dont le capital remboursé compte comme épargné. */
  finEcheances: FinEcheance[]
  /** Fiches de prêt (conditions du contrat, 1 par compte de prêt). */
  finLoans: FinLoan[]
  /** Partages d'onglets : ceux que je donne et celui que je reçois (RLS). */
  partages: Partage[]
  /** Aperçu « Voir comme… » du propriétaire : id du partage regardé, ou null. */
  apercu: string | null

  init: () => Promise<void>
  loadAll: () => Promise<void>
  insert: <T extends { id: string }>(table: Table, values: Record<string, unknown>) => Promise<T | null>
  update: <T extends { id: string }>(table: Table, id: string, values: Record<string, unknown>) => Promise<T | null>
  remove: (table: Table, id: string) => Promise<void>
  /** Même modification sur plusieurs lignes d'une table (une seule requête). */
  updateMany: (table: Table, ids: string[], values: Record<string, unknown>) => Promise<boolean>
  saveSettings: (values: Partial<Settings>) => Promise<void>
  toggleHabitToday: (habitId: string, date: string) => Promise<void>
  cycleHabitDay: (habitId: string, date: string) => Promise<void>
  refreshNews: (mode?: NewsKind) => Promise<{ ok: boolean; updated?: number; error?: string }>
  resetShopping: (listId: string) => Promise<void>
  /** Entre dans l'aperçu d'un partage (ou en sort avec null) et recharge les données. */
  setApercu: (partageId: string | null) => Promise<void>
  /** Charge (ou recharge) toutes les tables fin_*. Sans `force`, ne relit pas ce qui l'est déjà. */
  loadFinances: (force?: boolean) => Promise<void>
  /** Budget (à partir de ce mois) ou prévisionnel (ce mois seul) d'une ligne ; null efface. */
  setFinBudget: (lineId: string, kind: 'budget' | 'prevision', month: string, amount: number | null) => Promise<void>
  /** Budget d'une ligne pour ce mois seulement (les autres mois et le budget par défaut ne bougent pas). */
  setFinBudgetMois: (lineId: string, mois: string, amount: number | null) => Promise<void>
  /** Relit les agendas externes : met à jour les évènements déjà acceptés et
   *  remplit `propositionsAgenda` avec les nouveautés — sans rien importer. */
  syncAgenda: () => Promise<{ ok: boolean; propositions?: number; error?: string }>
  /** Fait entrer un évènement proposé dans « Temps ». */
  accepterProposition: (p: PropositionAgenda) => Promise<boolean>
  /** Écarte toute la série : elle ne sera plus jamais proposée. */
  ignorerSerie: (feedId: string, uid: string) => Promise<void>
  gospelQuiz: (reference: string, passage: string, level: number, opts?: { keyVerse?: string; verseRef?: string; avoid?: string[]; format?: 'jour' | 'revision' }) => Promise<{ ok: boolean; quiz?: GospelQuiz; error?: string }>
  /** Agent Céleste : enregistre les règles (crée la ligne si besoin). */
  saveCelesteRules: (values: Partial<CelesteRules>) => Promise<void>
  /** Agent Céleste : action de la fonction Edge (scan, accept, unaccept), puis rechargement. */
  celesteAction: (action: 'scan' | 'accept' | 'unaccept', proposalId?: string) => Promise<{ ok: boolean; error?: string; result?: Record<string, unknown> }>
  clearRecovery: () => void
  clearError: () => void
  /** Réessaie d'envoyer les captures mises de côté. Sans effet si la file est
   *  vide ; s'arrête au premier échec (le réseau est manifestement toujours là). */
  flushCaptures: () => Promise<void>
  /** Envoie, dans l'ordre, les petites actions faites hors ligne. S'arrête au premier échec réseau. */
  viderFile: () => Promise<void>
  /** Hors ligne : ouvre la copie chiffrée des Finances avec le mot de passe. Lève MotDePasseIncorrect ; false = pas de copie. */
  ouvrirFinancesHorsLigne: (motDePasse: string) => Promise<boolean>
  refreshEnAttente: () => void
  signOut: () => Promise<void>
}

const COLLECTION: Record<Table, keyof HorizonState> = {
  domains: 'domains', objectives: 'objectives', projects: 'projects', steps: 'steps', tasks: 'tasks',
  ideas: 'ideas', habits: 'habits', habit_logs: 'habitLogs', reviews: 'reviews', layouts: 'layouts',
  birthdays: 'birthdays', checks: 'checks', olafatco_jobs: 'olafatcoJobs',
  news_topics: 'newsTopics', news_digests: 'newsDigests',
  shopping_lists: 'shoppingLists', shopping_items: 'shoppingItems',
  calendar_feeds: 'calendarFeeds',
  celeste_proposals: 'celesteProposals',
  fin_lines: 'finLines', fin_accounts: 'finAccounts', fin_categories: 'finCategories',
  fin_transactions: 'finTransactions', fin_budgets: 'finBudgets', fin_networth: 'finNetworth',
  fin_holdings: 'finHoldings', fin_targets: 'finTargets', fin_dca: 'finDca', fin_planned: 'finPlanned', fin_labels: 'finLabels', fin_groups: 'finGroups', fin_merchant_alias: 'finMerchantAlias', fin_echeances: 'finEcheances', fin_loans: 'finLoans', fin_reste_ajustements: 'finResteAjustements',
  partages: 'partages',
}

/** La vue partagée en cours (reçue, ou aperçu du propriétaire), sinon null. */
export const vueCourante = (s: { partages: Partage[]; session: Session | null; apercu: string | null }) =>
  vueActive({ partages: s.partages, moi: s.session?.user.id ?? null, apercu: s.apercu })

const LECTURE_SEULE = 'Lecture seule : cette vue partagée ne permet pas de modifier cela.'

/** Les vides de l'onglet Finances (état initial et déconnexion). */
const FIN_VIDE = {
  finLoaded: false, finCopieDu: null, finLines: [], finBudgetMoisId: null, finAccounts: [], finCategories: [], finTransactions: [], finBudgets: [],
  finNetworth: [], finHoldings: [], finTargets: [], finDca: [], finPlanned: [], finLabels: [], finGroups: [], finMerchantAlias: [], finEcheances: [], finLoans: [], finResteAjustements: [], finEnergie: [],
}

/** Lit une table en entier : PostgREST plafonne une réponse à 1000 lignes. */
async function toutLire(table: string, ordre: string, croissant = true): Promise<{ data: unknown[]; error: string | null }> {
  const PAGE = 1000
  const data: unknown[] = []
  for (let de = 0; ; de += PAGE) {
    const r = await supabase.from(table).select('*').order(ordre, { ascending: croissant }).order('id')
      .range(de, de + PAGE - 1)
    if (r.error) return { data, error: r.error.message }
    data.push(...(r.data ?? []))
    if ((r.data ?? []).length < PAGE) return { data, error: null }
  }
}

/** Noms lisibles des collections, dans l'ordre des requêtes de `loadAll`. */
const TABLES = [
  'domaines', 'objectifs', 'projets', 'étapes', 'tâches', 'idées', 'habitudes',
  'suivi des habitudes', 'revues', 'dispositions', 'réglages', 'anniversaires',
  'vérifications', 'heures de contrôle', "sujets d'actualité", 'synthèses',
  'listes de courses', 'articles', 'agendas', 'règles Céleste', 'remplas Céleste', 'partages',
]

// ---- Hors ligne ----

/** Ce que garde la copie de l'appareil (tout `loadAll`). Les Finances ont leur copie, chiffrée. */
const CLES_COPIE = [
  'domains', 'objectives', 'projects', 'steps', 'tasks', 'ideas', 'habits', 'habitLogs', 'reviews', 'layouts',
  'birthdays', 'checks', 'olafatcoJobs', 'newsTopics', 'newsDigests', 'shoppingLists', 'shoppingItems',
  'calendarFeeds', 'celesteRules', 'celesteProposals', 'settings', 'partages',
] as const satisfies readonly (keyof HorizonState)[]
const CLES_FIN = (Object.keys(FIN_VIDE) as (keyof typeof FIN_VIDE)[]).filter((k) => k !== 'finLoaded' && k !== 'finCopieDu')
/** Les données des Finances, telles que les garde leur copie chiffrée. */
export const donneesFinances = (s: HorizonState): Record<string, unknown> => Object.fromEntries(CLES_FIN.map((k) => [k, s[k]]))

/** Valeurs affichées d'une ligne créée hors ligne, en attendant celles du serveur. */
const DEFAUTS_LOCAUX: Partial<Record<Table, Record<string, unknown>>> = {
  shopping_items: { section: null, category: null, checked: false, price_min: null, price_max: null, confort_min: null, confort_max: null, sort_order: 0 },
  habit_logs: { done: true },
}

const HORS_LIGNE = "Hors ligne : cette modification demande le réseau (elle n'a pas été faite)."
const HORS_LIGNE_FONCTION = 'Hors ligne : cela demande le réseau.'

/** Des données sont-elles déjà venues du serveur depuis l'ouverture ? (La copie de
 *  l'appareil, lue en parallèle, ne doit jamais écraser des données fraîches.) */
let chargeEnLigne = false
let videEnCours = false

const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export const useHorizon = create<HorizonState>((set, get) => {
  /** Réseau absent, ou dernier chargement tombé faute de réseau. */
  const horsLigneMaintenant = () => reseauAbsent() || get().horsLigne

  /** Garde une petite action sur l'appareil et l'applique tout de suite à l'écran. */
  const garder = (table: Table, op: OpHorsLigne, rowId: string, values: Record<string, unknown>, locale?: Record<string, unknown>) => {
    const action = nouvelleAction(table, op, rowId, values, locale)
    const file = enfiler(action)
    const key = COLLECTION[table]
    set({
      [key]: appliquerActions(get()[key] as { id: string }[], table, [action]),
      actionsEnAttente: file.length,
    } as Partial<HorizonState>)
    // En ligne mais avec une file : on la vide (l'ordre des gestes est respecté).
    if (!horsLigneMaintenant()) void get().viderFile()
    return (get()[key] as { id: string }[]).find((r) => r.id === rowId) ?? null
  }

  /** La petite action doit-elle passer par la file plutôt que par le réseau ? */
  const parLaFile = (table: Table, op: OpHorsLigne, values: Record<string, unknown>) =>
    actionPermise(table, op, values) && (horsLigneMaintenant() || lireFile().length > 0)

  /** Rejoue la file sur les données (après un chargement ou une copie). */
  const rejouerFile = () => {
    const file = lireFile()
    const maj: Record<string, unknown> = { actionsEnAttente: file.length }
    for (const table of new Set(file.map((a) => a.table))) {
      const key = COLLECTION[table as Table] as keyof HorizonState | undefined
      if (key) maj[key] = appliquerActions(get()[key] as { id: string }[], table, file)
    }
    set(maj as Partial<HorizonState>)
  }

  /** Affiche la copie de l'appareil, sauf si des données fraîches sont déjà là. */
  const lireCopieAppareil = async (uid: string) => {
    const copie = await lireCopie(uid)
    if (!copie || chargeEnLigne || get().session?.user.id !== uid) return
    set({ ...(copie.donnees as Partial<HorizonState>), donneesDu: copie.at })
    rejouerFile()
  }

  return {

  session: null,
  recovery: false,
  ready: false,
  loading: false,
  error: null,
  enAttente: capturesEnAttente().length,
  horsLigne: false,
  donneesDu: null,
  actionsEnAttente: lireFile().length,
  domains: [], objectives: [], projects: [], steps: [], tasks: [], ideas: [],
  habits: [], habitLogs: [], reviews: [], layouts: [], birthdays: [], checks: [], olafatcoJobs: [],
  newsTopics: [], newsDigests: [], shoppingLists: [], shoppingItems: [], calendarFeeds: [],
  propositionsAgenda: [], celesteRules: null, celesteProposals: [], settings: null,
  ...FIN_VIDE, partages: [], apercu: null,

  init: async () => {
    // Hors ligne avec un jeton expiré, getSession() relance le rafraîchissement
    // pendant ~30 s puis rend « pas de session » — tout en la gardant sur
    // l'appareil. On n'attend pas : la session gardée suffit pour afficher la
    // copie, et Supabase rafraîchira le jeton de lui-même au retour du réseau.
    const lecture = supabase.auth.getSession().then((r) => r.data.session).catch(() => null)
    let session: Session | null
    let depuisAppareil = false
    if (reseauAbsent() && sessionStockee()) {
      session = sessionStockee()
      depuisAppareil = true
    } else {
      const r = await Promise.race([lecture, attendre(4000).then(() => 'delai' as const)])
      session = r === 'delai' ? null : r
      // Supabase n'a pas rendu la session mais l'a gardée : il n'a pas pu rafraîchir le jeton (réseau).
      if (!session && sessionStockee()) { session = sessionStockee(); depuisAppareil = true }
    }
    set({ session, horsLigne: depuisAppareil })
    if (session) await lireCopieAppareil(session.user.id)
    set({ ready: true })
    supabase.auth.onAuthStateChange((event, session) => {
      const prev = get().session
      if (event === 'PASSWORD_RECOVERY') set({ recovery: true })
      // « Pas de session » sans déconnexion alors que l'appareil la garde : jeton à
      // rafraîchir faute de réseau. On reste connecté (Supabase réessaiera).
      if (!session && event !== 'SIGNED_OUT' && sessionStockee()) return
      set({ session })
      if (session && session.user.id !== prev?.user.id) void get().loadAll()
      if (!session) {
        set({
          domains: [], objectives: [], projects: [], steps: [], tasks: [], ideas: [],
          habits: [], habitLogs: [], reviews: [], layouts: [], birthdays: [], checks: [], olafatcoJobs: [],
          newsTopics: [], newsDigests: [], shoppingLists: [], shoppingItems: [], calendarFeeds: [],
          celesteRules: null, celesteProposals: [], settings: null,
          ...FIN_VIDE, partages: [], apercu: null,
        })
      }
    })
    // Le réseau revient : on renvoie ce qui attendait sur l'appareil, puis on recharge.
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { if (get().session) void get().loadAll() })
      window.addEventListener('offline', () => set({ horsLigne: true }))
      // « online » ne se déclenche pas toujours (app remise au premier plan) : on retente au retour.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && get().horsLigne && !reseauAbsent() && get().session) void get().loadAll()
      })
    }
    if (session && !reseauAbsent()) await get().loadAll()
  },

  loadAll: async () => {
    // Sans réseau, rien à demander : on garde ce qui est affiché (copie ou dernier chargement).
    if (reseauAbsent()) { set({ horsLigne: true, loading: false }); return }
    set({ loading: true, error: null })
    // D'abord ce qui a été fait hors ligne : sinon le chargement l'effacerait de l'écran.
    if (lireFile().length) await get().viderFile()
    // Un compte invité rejoint le partage prévu pour son e-mail (confirmé) ; sans effet sinon.
    await supabase.rpc('rejoindre_partage')
    // Des fabriques et non des promesses : on doit pouvoir relancer une requête.
    // L'ordre est celui de la déstructuration ci-dessous — ne pas y toucher.
    const requetes = [
      () => supabase.from('domains').select('*').order('sort_order'),
      () => supabase.from('objectives').select('*').order('sort_order'),
      () => supabase.from('projects').select('*').order('created_at'),
      () => supabase.from('steps').select('*').order('sort_order'),
      () => supabase.from('tasks').select('*').order('created_at'),
      () => supabase.from('ideas').select('*').order('created_at', { ascending: false }),
      () => supabase.from('habits').select('*').order('created_at'),
      () => supabase.from('habit_logs').select('*'),
      () => supabase.from('reviews').select('*').order('review_date', { ascending: false }),
      () => supabase.from('layouts').select('*'),
      () => supabase.from('settings').select('*').maybeSingle(),
      () => supabase.from('birthdays').select('*'),
      () => supabase.from('checks').select('*').order('sort_order'),
      () => supabase.from('olafatco_jobs').select('*').order('created_at', { ascending: false }),
      () => supabase.from('news_topics').select('*').order('sort_order'),
      () => supabase.from('news_digests').select('*'),
      () => supabase.from('shopping_lists').select('*').order('sort_order'),
      () => supabase.from('shopping_items').select('*').order('sort_order'),
      () => supabase.from('calendar_feeds').select('*').order('created_at'),
      () => supabase.from('celeste_rules').select('*').maybeSingle(),
      () => supabase.from('celeste_proposals').select('*').order('date'),
      () => supabase.from('partages').select('*').order('created_at'),
    ]
    type Reponse = { data: unknown; error: { message?: string } | null }
    const lancer = (i: number) => requetes[i]!() as unknown as Promise<Reponse>

    let responses = await Promise.all(requetes.map((_, i) => lancer(i)))
    // Un échec au démarrage est souvent passager : Supabase répond parfois
    // « JWT issued at future » (PGRST303) quand l'horloge de son service d'auth
    // devance celle de son API — le jeton doit « vieillir » de quelques secondes
    // pour être accepté. On relance les requêtes tombées avant d'alarmer.
    const faute = (r: Reponse) => r.error && echecReseau(r.error.message)
    // Tout est tombé faute de réseau : mode hors ligne, sans alarme (le bandeau dédié le dit).
    if (responses.every(faute)) { set({ horsLigne: true, loading: false }); return }
    for (const attente of [900, 3000]) {
      if (!responses.some((r) => r.error)) break
      await new Promise((r) => setTimeout(r, attente))
      responses = await Promise.all(
        responses.map((r, i) => (r.error ? lancer(i) : Promise.resolve(r))),
      )
    }
    const [dom, obj, pro, stp, tas, ide, hab, log, rev, lay, setg, bd, chk, oja, nto, ndi, shl, shi, cal, cru, cpr, prt] = responses
    // Une table en échec conserve ce qui était déjà chargé : mieux vaut un écran
    // incomplet et signalé qu'un compte qui paraît vide.
    const prev = get()
    const keep = <T,>(res: Reponse | undefined, fallback: T[]): T[] =>
      !res || res.error ? fallback : ((res.data as T[] | null) ?? [])
    const failed = responses.filter((r) => r.error)
    const premiere = failed[0]?.error?.message ?? 'réseau'
    const noms = responses.map((r, i) => (r.error ? (TABLES[i] ?? '?') : null)).filter(Boolean)
    // Au-delà de trois, on ne récite pas la liste : elle devient illisible.
    const tables = noms.length > 3
      ? `${noms.slice(0, 3).join(', ')} et ${noms.length - 3} autres`
      : noms.join(', ')
    // « JWT issued at future » ne vient ni du réseau ni des données : c'est un
    // décalage d'horloge interne à Supabase. On le dit, plutôt que d'inquiéter.
    const message = /issued at future|JWT/i.test(premiere)
      ? `Supabase a refusé le jeton pour ${tables} (décalage d'horloge de son côté, PGRST303). C'est passager : réessaie dans un instant.`
      : `Chargement incomplet : ${tables} n'a pas pu être lu (${premiere}).`
    set({
      domains: keep(dom, prev.domains), objectives: keep(obj, prev.objectives), projects: keep(pro, prev.projects),
      steps: keep(stp, prev.steps), tasks: keep(tas, prev.tasks), ideas: keep(ide, prev.ideas),
      habits: keep(hab, prev.habits), habitLogs: keep(log, prev.habitLogs), reviews: keep(rev, prev.reviews),
      layouts: keep(lay, prev.layouts), birthdays: keep(bd, prev.birthdays), checks: keep(chk, prev.checks),
      olafatcoJobs: keep(oja, prev.olafatcoJobs), newsTopics: keep(nto, prev.newsTopics),
      newsDigests: keep(ndi, prev.newsDigests), shoppingLists: keep(shl, prev.shoppingLists),
      shoppingItems: keep(shi, prev.shoppingItems), calendarFeeds: keep(cal, prev.calendarFeeds),
      celesteProposals: keep(cpr, prev.celesteProposals), partages: keep(prt, prev.partages),
      celesteRules: !cru || cru.error ? prev.celesteRules : ((cru.data as CelesteRules | null) ?? null),
      settings: !setg || setg.error ? prev.settings : ((setg.data as Settings | null) ?? null),
      loading: false,
      error: failed.length === 0 ? null : message,
    })
    // Vue partagée : on n'affiche que ce que le partage ouvre (la base l'applique déjà
    // pour le membre ; l'aperçu du propriétaire, lui, a tout chargé).
    const vue = vueCourante(get())
    if (vue) {
      set({
        tasks: tachesVisibles(get().tasks, vue), projects: projetsVisibles(get().projects, vue),
        layouts: [], checks: [], celesteProposals: [], propositionsAgenda: [],
      })
      // Aperçu du propriétaire : il a tout chargé, on ne garde que les listes partagées. Le membre, lui, ne reçoit que cela de la base.
      if (get().apercu) {
        const l = listesVisibles(get().shoppingLists, get().shoppingItems, vue)
        set({ shoppingLists: l.listes, shoppingItems: l.articles })
      }
    }
    chargeEnLigne = true
    set({ horsLigne: false, donneesDu: new Date().toISOString() })
    // Ce qui n'a pas encore pu partir reste visible.
    rejouerFile()
    const uid = get().session?.user.id
    if (failed.length === 0 && uid && !get().apercu) {
      const s = get()
      const donnees: Record<string, unknown> = Object.fromEntries(CLES_COPIE.map((k) => [k, s[k]]))
      // L'adresse iCal est une clé d'accès en lecture : elle ne reste pas sur l'appareil.
      donnees.calendarFeeds = s.calendarFeeds.map((f) => ({ ...f, ical_url: '' }))
      void ecrireCopie(uid, donnees)
    }
    // Finances ouvertes depuis la copie hors ligne : on les relit pour de bon.
    if (get().finCopieDu) void get().loadFinances(true)
    if (failed.length === 0 && !vue) void get().flushCaptures()
  },

  insert: async (table, values) => {
    const moi = get().session?.user.id
    if (!moi) return null
    const vue = vueCourante(get())
    if (!ecriturePermise(table, vue)) { set({ error: LECTURE_SEULE }); return null }
    // Un membre écrit dans les données du propriétaire (ex. une règle d'intitulé).
    const user_id = vue && vue.member_id === moi && ecritChezLeProprietaire(table) ? vue.owner_id : moi
    // Petite action hors ligne : créée sur l'appareil (id choisi ici), envoyée au retour du réseau.
    const horsLigneCree = () => {
      const id = crypto.randomUUID()
      return garder(table, 'insert', id, { ...values, id, user_id },
        { ...DEFAUTS_LOCAUX[table], created_at: new Date().toISOString() }) as never
    }
    if (parLaFile(table, 'insert', values)) return horsLigneCree()
    if (reseauAbsent()) { set({ error: HORS_LIGNE }); return null }
    const { data, error } = await supabase.from(table).insert({ ...values, user_id }).select().single()
    if (error && echecReseau(error.message)) {
      set({ horsLigne: true })
      if (actionPermise(table, 'insert', values)) return horsLigneCree()
      set({ error: HORS_LIGNE }); return null
    }
    if (error || !data) { set({ error: `Création impossible : ${error?.message ?? 'réponse vide'}` }); return null }
    const key = COLLECTION[table]
    set({ [key]: [...(get()[key] as unknown[]), data] } as Partial<HorizonState>)
    return data
  },

  update: async (table, id, values) => {
    if (!ecriturePermise(table, vueCourante(get()))) { set({ error: LECTURE_SEULE }); return null }
    if (parLaFile(table, 'update', values)) return garder(table, 'update', id, values) as never
    if (reseauAbsent()) { set({ error: HORS_LIGNE }); return null }
    const { data, error } = await supabase.from(table).update(values).eq('id', id).select().single()
    if (error && echecReseau(error.message)) {
      set({ horsLigne: true })
      if (actionPermise(table, 'update', values)) return garder(table, 'update', id, values) as never
      set({ error: HORS_LIGNE }); return null
    }
    if (error || !data) { set({ error: `Enregistrement impossible : ${error?.message ?? 'réponse vide'}` }); return null }
    const key = COLLECTION[table]
    set({
      [key]: (get()[key] as { id: string }[]).map((row) => (row.id === id ? data : row)),
    } as Partial<HorizonState>)
    return data
  },

  updateMany: async (table, ids, values) => {
    if (!ids.length) return true
    if (!ecriturePermise(table, vueCourante(get()))) { set({ error: LECTURE_SEULE }); return false }
    if (parLaFile(table, 'update', values)) { for (const id of ids) garder(table, 'update', id, values); return true }
    if (reseauAbsent()) { set({ error: HORS_LIGNE }); return false }
    const { data, error } = await supabase.from(table).update(values).in('id', ids).select()
    if (error || !data) { set({ error: `Enregistrement impossible : ${error?.message ?? 'réponse vide'}` }); return false }
    const key = COLLECTION[table]
    const parId = new Map((data as { id: string }[]).map((r) => [r.id, r]))
    set({ [key]: (get()[key] as { id: string }[]).map((row) => parId.get(row.id) ?? row) } as Partial<HorizonState>)
    return true
  },

  remove: async (table, id) => {
    if (!ecriturePermise(table, vueCourante(get()))) { set({ error: LECTURE_SEULE }); return }
    if (parLaFile(table, 'delete', {})) { garder(table, 'delete', id, {}); return }
    if (reseauAbsent()) { set({ error: HORS_LIGNE }); return }
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error && echecReseau(error.message)) {
      set({ horsLigne: true })
      if (actionPermise(table, 'delete')) { garder(table, 'delete', id, {}); return }
      set({ error: HORS_LIGNE }); return
    }
    if (error) { set({ error: `Suppression impossible : ${error.message}` }); return }
    const key = COLLECTION[table]
    set({ [key]: (get()[key] as { id: string }[]).filter((row) => row.id !== id) } as Partial<HorizonState>)
    // cohérence locale minimale des cascades
    if (table === 'projects') {
      set({
        tasks: get().tasks.filter((t) => t.project_id !== id),
        steps: get().steps.filter((st) => st.project_id !== id),
      })
    }
    if (table === 'steps') {
      // les tâches de l'étape restent, rattachées au projet mais détachées de l'étape
      set({ tasks: get().tasks.map((t) => (t.step_id === id ? { ...t, step_id: null } : t)) })
    }
    if (table === 'domains') void get().loadAll()
    if (table === 'habits') {
      set({ habitLogs: get().habitLogs.filter((l) => l.habit_id !== id) })
    }
    if (table === 'shopping_lists') {
      set({ shoppingItems: get().shoppingItems.filter((it) => it.list_id !== id) })
    }
  },

  saveSettings: async (values) => {
    const user_id = get().session?.user.id
    if (!user_id) return
    const { data, error } = await supabase.from('settings')
      .upsert({ user_id, ...values, updated_at: new Date().toISOString() })
      .select().single()
    if (error || !data) { set({ error: `Réglages non enregistrés : ${error?.message ?? 'réponse vide'}` }); return }
    set({ settings: data })
  },

  // Passent par insert/update/remove : cocher une habitude marche aussi hors ligne.
  toggleHabitToday: async (habitId, date) => {
    const existing = get().habitLogs.find((l) => l.habit_id === habitId && l.log_date === date)
    if (existing) await get().remove('habit_logs', existing.id)
    else await get().insert('habit_logs', { habit_id: habitId, log_date: date, done: true })
  },

  // Cycle à 3 états pour une case d'habitude : rien → validé (done=true) → non validé (done=false) → rien.
  cycleHabitDay: async (habitId, date) => {
    const existing = get().habitLogs.find((l) => l.habit_id === habitId && l.log_date === date)
    if (!existing) await get().insert('habit_logs', { habit_id: habitId, log_date: date, done: true })
    else if (existing.done) await get().update('habit_logs', existing.id, { done: false })
    else await get().remove('habit_logs', existing.id)
  },

  // Déclenche la régénération des synthèses d'actualités (edge function), puis
  // recharge le cache local. Le cron fait la même chose chaque matin.
  refreshNews: async (mode = 'jour') => {
    if (reseauAbsent()) return { ok: false, error: HORS_LIGNE_FONCTION }
    try {
      const { data, error } = await supabase.functions.invoke('horizon-news', { body: { source: 'app', mode } })
      if (error) throw new Error(await messageFonction(error))
      const { data: digs } = await supabase.from('news_digests').select('*')
      set({ newsDigests: digs ?? [] })
      return { ok: true, updated: data?.updated as number | undefined }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return { ok: false, error: msg }
    }
  },

  // Page Écritures : quiz de mémorisation généré à la demande par l'edge function.
  // (Le passage lui-même vient de getbible.net, sans clé — voir lib/bible.ts.)
  syncAgenda: async () => {
    if (horsLigneMaintenant()) return { ok: false, error: HORS_LIGNE_FONCTION }
    try {
      const { data, error } = await supabase.functions.invoke('sync-agenda')
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      const propositions = (data?.propositions ?? []) as PropositionAgenda[]
      set({ propositionsAgenda: propositions })
      await get().loadAll()
      return { ok: true, propositions: propositions.length }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  accepterProposition: async (p) => {
    const cree = await get().insert('tasks', {
      title: p.titre, scheduled_date: p.debut, end_date: p.fin,
      location: p.lieu, duration_min: p.duree, is_task: false, status: 'a_faire',
      // Même marqueur que la fonction de synchro : l'évènement est désormais
      // suivi (mis à jour, retiré s'il disparaît) et ne sera plus proposé.
      notes: `source:gcal:${p.feed_id}:${p.cle}`,
      domain_id: get().calendarFeeds.find((f) => f.id === p.feed_id)?.domain_id ?? null,
    })
    if (!cree) return false
    set({ propositionsAgenda: get().propositionsAgenda.filter((x) => x.cle !== p.cle) })
    return true
  },

  ignorerSerie: async (feedId, uid) => {
    const feed = get().calendarFeeds.find((f) => f.id === feedId)
    if (!feed) return
    const maj = await get().update('calendar_feeds', feedId, {
      ignored: [...new Set([...(feed.ignored ?? []), uid])],
    })
    if (!maj) return
    set({ propositionsAgenda: get().propositionsAgenda.filter((x) => x.uid !== uid) })
  },

  gospelQuiz: async (reference, passage, level, opts) => {
    if (reseauAbsent()) return { ok: false, error: 'Hors ligne : le quizz se prépare avec le réseau.' }
    try {
      const { data, error } = await supabase.functions.invoke('horizon-gospel', {
        body: {
          reference, passage, level,
          keyVerse: opts?.keyVerse, verseRef: opts?.verseRef, avoid: opts?.avoid,
          format: opts?.format ?? 'jour',
        },
      })
      if (error) throw new Error(await messageFonction(error))
      if (data?.error) throw new Error(data.error)
      return { ok: true, quiz: data?.quiz as GospelQuiz }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  saveCelesteRules: async (values) => {
    const user_id = get().session?.user.id
    if (!user_id) return
    const { data, error } = await supabase.from('celeste_rules')
      .upsert({ ...values, user_id, updated_at: new Date().toISOString() }).select('*').single()
    if (error || !data) { set({ error: `Règles Céleste non enregistrées : ${error?.message ?? 'réponse vide'}` }); return }
    set({ celesteRules: data as CelesteRules })
  },

  // L'agent (fonction Edge) fait le travail auprès de Céleste ; on recharge
  // ensuite règles et propositions, qu'il a mises à jour lui-même.
  celesteAction: async (action, proposalId) => {
    if (reseauAbsent()) return { ok: false, error: HORS_LIGNE_FONCTION }
    try {
      const { data, error } = await supabase.functions.invoke('celeste', { body: { action, proposal_id: proposalId } })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      const [{ data: regles }, { data: props }] = await Promise.all([
        supabase.from('celeste_rules').select('*').maybeSingle(),
        supabase.from('celeste_proposals').select('*').order('date'),
      ])
      set({ celesteRules: (regles as CelesteRules | null) ?? get().celesteRules, celesteProposals: (props as CelesteProposal[] | null) ?? get().celesteProposals })
      if (action !== 'scan') {
        // « Temps » a pu gagner ou perdre une vacation.
        const { data: tasks } = await supabase.from('tasks').select('*').order('created_at')
        if (tasks) set({ tasks: tasks as Task[] })
      }
      return { ok: data?.ok !== false, error: data?.error as string | undefined, result: data as Record<string, unknown> }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  // Remet à zéro une liste de courses (décoche tout) pour la prochaine tournée.
  resetShopping: async (listId) => {
    if (parLaFile('shopping_items', 'update', { checked: false })) {
      for (const it of get().shoppingItems) if (it.list_id === listId && it.checked) garder('shopping_items', 'update', it.id, { checked: false })
      return
    }
    const { error } = await supabase.from('shopping_items').update({ checked: false }).eq('list_id', listId)
    if (error) { set({ error: `Liste non réinitialisée : ${error.message}` }); return }
    set({ shoppingItems: get().shoppingItems.map((it) => (it.list_id === listId ? { ...it, checked: false } : it)) })
  },

  loadFinances: async (force = false) => {
    if (get().finLoaded && !force) return
    // Hors ligne : l'onglet propose d'ouvrir la copie chiffrée (FinancesLayout).
    if (horsLigneMaintenant()) return
    const lectures: [keyof HorizonState, string, string, boolean?][] = [
      ['finLines', 'fin_lines', 'sort_order'], ['finAccounts', 'fin_accounts', 'sort_order'],
      ['finCategories', 'fin_categories', 'name'], ['finTransactions', 'fin_transactions', 'date', false],
      ['finBudgets', 'fin_budgets', 'month'], ['finNetworth', 'fin_networth', 'date'],
      ['finHoldings', 'fin_holdings', 'value', false], ['finTargets', 'fin_targets', 'asset_class'],
      ['finDca', 'fin_dca', 'sort_order'], ['finPlanned', 'fin_planned', 'due_date'],
      ['finLabels', 'fin_labels', 'pattern'], ['finGroups', 'fin_groups', 'pattern'], ['finMerchantAlias', 'fin_merchant_alias', 'pattern'], ['finEcheances', 'fin_echeances', 'date'], ['finLoans', 'fin_loans', 'created_at'],
      ['finResteAjustements', 'fin_reste_ajustements', 'created_at'], ['finEnergie', 'fin_energie_conso', 'periode_debut'],
    ]
    const res = await Promise.all(lectures.map(([, table, ordre, croissant]) => toutLire(table, ordre, croissant)))
    if (res.every((r) => r.error && echecReseau(r.error))) { set({ horsLigne: true }); return }
    const maj: Partial<HorizonState> = {}
    const echecs: string[] = []
    res.forEach((r, i) => {
      const [cle, table] = lectures[i]!
      // Une table en échec garde ce qui était chargé : un écran incomplet et signalé
      // vaut mieux qu'un budget qui paraît vide.
      if (r.error) echecs.push(`${table} (${r.error})`)
      else (maj as Record<string, unknown>)[cle] = r.data
    })
    // La ligne du budget global du mois sort des lignes (listes, tuiles, réglages) : seule la tuile « Budget » la lit.
    if (Array.isArray(maj.finLines)) {
      const special = maj.finLines.find((l) => l.name === LIGNE_BUDGET_MOIS)
      maj.finLines = maj.finLines.filter((l) => l !== special)
      maj.finBudgetMoisId = special?.id ?? null
    }
    set({ ...maj, finLoaded: echecs.length === 0 || get().finLoaded, ...(echecs.length === 0 ? { finCopieDu: null } : {}) })
    // Vue partagée : budget, bilan et patrimoine seulement (opérations des comptes du budget).
    const vue = vueCourante(get())
    if (vue) {
      const budget = new Set(get().finAccounts.filter((a) => a.in_budget).map((a) => a.id))
      set({
        finTransactions: get().finTransactions.filter((t) => budget.has(t.account_id)),
        finHoldings: [], finTargets: [], finDca: [], finPlanned: [], finEnergie: [],
      })
    }
    if (echecs.length) set({ error: `Finances : chargement incomplet — ${echecs.join(', ')}.` })
    // Copie chiffrée de l'appareil (si elle est activée), rafraîchie sans mot de passe.
    const uid = get().session?.user.id
    if (!echecs.length && uid && !get().apercu) {
      void enregistrerCopieFinances(uid, donneesFinances(get()))
    }
  },

  setFinBudget: async (lineId, kind, month, amount) => {
    const user_id = get().session?.user.id
    if (!user_id) return
    const autres = get().finBudgets.filter((b) => !(b.line_id === lineId && b.kind === kind && b.month === month))
    if (amount === null) {
      const { error } = await supabase.from('fin_budgets').delete()
        .eq('line_id', lineId).eq('kind', kind).eq('month', month)
      if (error) { set({ error: `Budget non effacé : ${error.message}` }); return }
      set({ finBudgets: autres })
      return
    }
    const { data, error } = await supabase.from('fin_budgets')
      .upsert({ user_id, line_id: lineId, kind, month, amount }, { onConflict: 'line_id,kind,month' })
      .select().single()
    if (error || !data) { set({ error: `Budget non enregistré : ${error?.message ?? 'réponse vide'}` }); return }
    set({ finBudgets: [...autres, data as FinBudget] })
  },

  setFinBudgetMois: async (lineId, mois, amount) => {
    for (const e of ecrituresBudgetMois({ ligneId: lineId, mois, montant: amount, budgets: get().finBudgets })) {
      await get().setFinBudget(lineId, 'budget', `${e.mois}-01`, e.montant)
    }
  },

  setApercu: async (partageId) => {
    set({ apercu: partageId })
    await get().loadAll()
    if (get().finLoaded) await get().loadFinances(true)
  },

  clearRecovery: () => set({ recovery: false }),
  clearError: () => set({ error: null }),
  refreshEnAttente: () => set({ enAttente: capturesEnAttente().length }),

  flushCaptures: async () => {
    if (!get().session) return
    for (const c of capturesEnAttente()) {
      const cree = c.kind === 'idee'
        ? await get().insert('ideas', { title: c.title, domain_id: c.domain_id, status: 'active' })
        : await get().insert('tasks', { title: c.title, domain_id: c.domain_id, status: 'a_faire' })
      if (!cree) break // toujours hors ligne : on garde le reste pour plus tard
      depiler(c.id)
    }
    get().refreshEnAttente()
  },

  viderFile: async () => {
    if (videEnCours || !get().session) return
    videEnCours = true
    const perdues: string[] = []
    try {
      for (const a of lireFile()) {
        marquerEnvoi(a.id)
        const q = supabase.from(a.table)
        const { error } = a.op === 'insert' ? await q.insert(a.values)
          : a.op === 'update' ? await q.update(a.values).eq('id', a.rowId)
          : a.op === 'delete' ? await q.delete().eq('id', a.rowId)
          : await q.upsert(a.values)
        marquerEnvoi(null)
        if (error && echecReseau(error.message)) { set({ horsLigne: true }); break }
        // Déjà créée (un envoi précédent a abouti sans réponse) : rien de perdu.
        if (error && !(a.op === 'insert' && error.code === '23505')) perdues.push(error.message)
        ecrireFile(lireFile().filter((x) => x.id !== a.id))
      }
    } finally {
      marquerEnvoi(null)
      videEnCours = false
    }
    set({ actionsEnAttente: lireFile().length })
    if (perdues.length) {
      set({ error: perdues.length === 1
        ? `Une action faite hors ligne n'a pas pu être enregistrée : ${perdues[0]}.`
        : `${perdues.length} actions faites hors ligne n'ont pas pu être enregistrées (${perdues[0]}).` })
    }
  },

  ouvrirFinancesHorsLigne: async (motDePasse) => {
    const uid = get().session?.user.id
    if (!uid) return false
    const copie = await ouvrirCopieFinances(uid, motDePasse)
    if (!copie) return false
    set({ ...(copie.donnees as Partial<HorizonState>), finLoaded: true, finCopieDu: copie.at })
    return true
  },

  signOut: async () => {
    const uid = get().session?.user.id
    const n = lireFile().length
    if (n && !window.confirm(`${n} action${n > 1 ? 's' : ''} faite${n > 1 ? 's' : ''} hors ligne ne ${n > 1 ? 'sont' : 'est'} pas encore envoyée${n > 1 ? 's' : ''}. Se déconnecter quand même (elle${n > 1 ? 's' : ''} sera perdue${n > 1 ? 's' : ''}) ?`)) return
    await supabase.auth.signOut()
    // Plus rien du compte ne reste sur l'appareil (copies, clés des Finances, file).
    ecrireFile([])
    set({ actionsEnAttente: 0 })
    if (uid) await oublierAppareil(uid)
  },
  }
})

// Mois de paie à paie : les dates des paies suivent la liste des opérations (voir moisPaie.ts).
useHorizon.subscribe((s) => installerPaies(s.finTransactions))
