import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight, AlertTriangle, Info, CheckCircle2, Circle,
  LayoutDashboard, X, Repeat, ShieldCheck, CalendarDays, ChevronLeft, ChevronRight,
} from 'lucide-react'
import type { Task } from '../lib/types'
import { useHorizon } from '../lib/store'
import { DayCell } from './temps/DayCell'
import { MassPickProvider } from './temps/MassPicker'
import { TaskForm } from '../components/TaskForm'
import { HomeBoard, type PanneauAccueil } from '../components/HomeBoard'
import { FicheProjet } from './FicheProjet'
import {
  checksDueCount, computeAlerts, copieDeTache, dayPhraseOfDay, domainBalance, eveningPhraseOfWeek,
  fmtDay, fmtShort, focusOfDay, greetingKind, habitStats, habitsForDay, iso, isRecentlyDone, quoteOfDay,
  suggestedReview, tasksForDay, todayIso, wallpaperOfDay,
} from '../lib/logic'
import { readingOfDay, readingQuote, useMassOfDay } from '../lib/aelf'
import { Card, Badge, ProgressBar, DomainDot, EmptyState } from '../components/ui'
import { DomainRadar } from '../components/charts'
import { ROUTE_ACCUEIL } from '../lib/navigation'

/** Bouton « Cockpit » masqué à la demande (le tiroir et son contenu restent en place).
 *  Pour le remettre : passer à true. */
const COCKPIT_VISIBLE = false

const DEFAULT_DOMAINS = [
  { name: 'Professionnel', color: '#d97706', icon: 'briefcase' },
  { name: 'Santé', color: '#16a34a', icon: 'heart' },
  { name: 'Spiritualité', color: '#8b5cf6', icon: 'flame' },
  { name: 'Famille & Amis', color: '#dc4a6b', icon: 'users' },
  { name: 'Finances', color: '#d946ef', icon: 'wallet' },
  { name: 'Personnel', color: '#65a30d', icon: 'sprout' },
]

const MORNING_GREETED_KEY = 'horizon.lastMorningGreetedDate'

export function Dashboard() {
  const s = useHorizon()
  const now = new Date()
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1)
  const today = todayIso()

  const [cockpitOpen, setCockpitOpen] = useState(false)
  // La fiche d'un projet s'ouvre ICI : on la ferme, on est toujours sur l'accueil.
  const [ficheProjet, setFicheProjet] = useState<string | null>(null)
  const navigate = useNavigate()
  // Case du jour (calendrier) embarquée sur l'accueil : édition/création de tâches.
  const [editing, setEditing] = useState<Task | null>(null)
  const [createDate, setCreateDate] = useState<string | null>(null)
  const handleDayMove = (kind: 'task' | 'step' | 'objective' | 'liste', id: string, dayIso: string, copier = false) => {
    const source = kind === 'task' ? s.tasks.find((t) => t.id === id) : undefined
    if (copier && source) void s.insert('tasks', copieDeTache(source, dayIso))
    else if (kind === 'task') void s.update('tasks', id, { scheduled_date: dayIso })
    else if (kind === 'step') void s.update('steps', id, { scheduled_date: dayIso })
    else if (kind === 'objective') void s.update('objectives', id, { target_date: dayIso })
  }

  const lastFocusReview = s.reviews.find((r) => (r.kind === 'confirmation' || r.kind === 'hebdo') && r.completed)
  const weekFocusIds = useMemo(() => lastFocusReview?.week_focus ?? [], [lastFocusReview])

  const focus = useMemo(() => focusOfDay(s.tasks, now, weekFocusIds), [s.tasks, weekFocusIds]) // eslint-disable-line react-hooks/exhaustive-deps
  // Tâches faites depuis 4h : affichées rayées jusqu'au prochain seuil, puis elles disparaissent.
  const doneToday = useMemo(
    () => tasksForDay(s.tasks, now).filter((t) => t.status === 'fait' && t.is_task !== false && isRecentlyDone(t, now)),
    [s.tasks]) // eslint-disable-line react-hooks/exhaustive-deps
  const todaysHabits = useMemo(() => habitsForDay(s.habits, now), [s.habits]) // eslint-disable-line react-hooks/exhaustive-deps
  // Tuile Habitudes : navigation par jour (0 = aujourd'hui, négatif = passé). On ne va pas dans le futur.
  const [habitOffset, setHabitOffset] = useState(0)
  const habitDate = useMemo(() => {
    const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + habitOffset); return d
  }, [habitOffset]) // eslint-disable-line react-hooks/exhaustive-deps
  const habitIso = iso(habitDate)
  const habitsOfDay = useMemo(() => habitsForDay(s.habits, habitDate), [s.habits, habitDate])
  const alerts = useMemo(() => computeAlerts({
    projects: s.projects, habits: s.habits, logs: s.habitLogs, reviews: s.reviews, settings: s.settings,
  }), [s.projects, s.habits, s.habitLogs, s.reviews, s.settings])
  const balance = useMemo(() => domainBalance(s.domains, s.projects, s.tasks), [s.domains, s.projects, s.tasks])
  const checksDue = useMemo(() => checksDueCount(s.checks, s.tasks, { homeCity: s.settings?.home_city ?? undefined, feasts: s.settings?.catholic_feasts !== false }), [s.checks, s.tasks, s.settings])

  const actifs = s.projects.filter((p) => p.status === 'actif')
  // Écriture du jour = l'évangile de la messe du jour. Repli sur la citation
  // hors ligne si l'AELF est injoignable.
  const { mass } = useMassOfDay(todayIso())
  const quote = useMemo(() => {
    const r = readingOfDay(mass, 'evangile')
    return r ? readingQuote(r) : quoteOfDay()
  }, [mass])
  const review = suggestedReview()
  const remplasEnAttente = s.celesteProposals.filter((p) => p.status === 'proposee').length
  const firstName = s.settings?.first_name
    ?? s.session?.user.email?.split('@')[0]?.replace(/^./, (c) => c.toUpperCase())

  // Habitudes tenues cette semaine (agrégé)
  const habitWeek = useMemo(() => {
    const active = s.habits.filter((h) => h.active)
    if (active.length === 0) return null
    let done = 0, target = 0
    for (const h of active) {
      const st = habitStats(h, s.habitLogs)
      done += Math.min(st.doneThisWeek, st.target); target += st.target
    }
    return target ? Math.round((100 * done) / target) : null
  }, [s.habits, s.habitLogs])

  const focusWeekTasks = s.tasks.filter((t) => weekFocusIds.includes(t.id))

  // ---- Salutation contextuelle ----
  // « Bonjour X » : seulement à la première ouverture du jour, avant 10h.
  // Journée : phrase du jour qui tourne. Soir (≥ 22h) : phrase inspirante hebdo.
  const [greeting] = useState(() => {
    const alreadyGreeted = (() => {
      try {
        return localStorage.getItem(MORNING_GREETED_KEY) === today
      } catch { return false }
    })()
    const kind = greetingKind(now, alreadyGreeted)
    if (kind === 'morning') {
      try { localStorage.setItem(MORNING_GREETED_KEY, today) } catch { /* noop */ }
    }
    return kind
  })

  const heroTitle = greeting === 'morning'
    ? `Bonjour ${firstName ?? ''}`.trim()
    : greeting === 'evening'
      ? eveningPhraseOfWeek(now)
      : dayPhraseOfDay(now)

  // ---- Panneaux déplaçables de l'espace d'accueil ----------------------------
  // Ils partagent la mécanique et la mémoire de position des cartes projet
  // (voir HomeBoard). Leur `id` sert de clé de position : ne pas le changer.
  const panneaux: PanneauAccueil[] = [
    {
      id: 'panneau:aujourdhui',
      titre: "Aujourd'hui & demain",
      icone: <CalendarDays size={14} />,
      accent: '#f59e0b',
      // Épouse les deux journées côte à côte : ni plus étroit (jour tronqué ou
      // rejeté sous l'autre), ni plus large (vide).
      largeur: 'contenu',
      // Jamais plus de 60 % de la hauteur : au-delà, le contenu défile — ce
      // panneau ne doit pas manger l'espace des autres.
      hauteurMax: '60%',
      defaut: { x: 0, y: 0 },
      contenu: (
        // La croix ✝ de chaque case ouvre le sélecteur de messe, comme dans « Temps ».
        <MassPickProvider>
          <div className="grid grid-cols-2 items-start gap-2 [&>*]:w-full!">
            <DayCell day={now} emphasize fit massCross onEdit={setEditing} onCreate={setCreateDate}
              onStep={() => navigate('/temps')} onMove={handleDayMove} />
            <DayCell day={tomorrow} emphasize fit massCross onEdit={setEditing} onCreate={setCreateDate}
              onStep={() => navigate('/temps')} onMove={handleDayMove} />
          </div>
        </MassPickProvider>
      ),
    },
    {
      id: 'panneau:habitudes',
      titre: 'Habitudes du jour',
      icone: <Repeat size={14} />,
      accent: '#16a34a',
      largeur: 250,
      defaut: { x: 500, y: 0 },
      contenu: (
        <>
          {/* La navigation par jour passe SOUS le titre : le panneau reste étroit. */}
          <div className="mb-2 flex items-center justify-center gap-1 border-b border-white/10 pb-2">
            <button onClick={() => setHabitOffset((o) => o - 1)} aria-label="Jour précédent"
              className="flex h-6 w-6 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white">
              <ChevronLeft size={15} />
            </button>
            <span className="min-w-[4.5rem] text-center text-[11px] font-medium tabular-nums text-white/70">
              {habitOffset === 0 ? "Aujourd'hui" : fmtShort(habitDate)}
            </span>
            <button onClick={() => setHabitOffset((o) => Math.min(0, o + 1))} disabled={habitOffset >= 0}
              aria-label="Jour suivant"
              className="flex h-6 w-6 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-25">
              <ChevronRight size={15} />
            </button>
          </div>
          {habitsOfDay.length === 0 ? (
            <p className="text-sm text-white/60">Rien de prévu.</p>
          ) : (
            <ul className="space-y-1.5">
              {habitsOfDay.map((h) => {
                const log = s.habitLogs.find((l) => l.habit_id === h.id && l.log_date === habitIso)
                const state = !log ? 'none' : log.done ? 'ok' : 'ko'
                return (
                  <li key={h.id}>
                    <button onClick={() => void s.cycleHabitDay(h.id, habitIso)}
                      title="Cliquer : validé → non validé → rien"
                      className="group flex w-full items-center gap-2 text-left">
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        state === 'ok' ? 'border-good/70 bg-good/70 text-white'
                          : state === 'ko' ? 'border-bad/70 bg-bad/70 text-white'
                            : 'border-white/40 group-hover:border-white/70'
                      }`}>
                        {state === 'ok' && <CheckCircle2 size={12} />}
                        {state === 'ko' && <X size={12} />}
                      </span>
                      <span className={`truncate text-sm ${
                        state === 'ok' ? 'text-white/50 line-through'
                          : state === 'ko' ? 'text-white/50'
                            : 'text-white/90'
                      }`}>{h.title}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      ),
    },
  ]

  // ---- Premier lancement : proposer les domaines par défaut ----
  if (!s.loading && s.domains.length === 0) {
    return (
      <div className="rise mx-auto max-w-lg pt-16 text-center">
        <span className="mx-auto mb-4 block h-20 w-20 overflow-hidden rounded-full ring-1 ring-white/10">
          <img src="/logo.png" alt="Horizon" className="h-full w-full object-cover"
            style={{ transform: 'scale(2.1)', transformOrigin: '50% 41%' }} />
        </span>
        <h1 className="text-2xl font-semibold">Bienvenue dans Horizon</h1>
        <p className="mt-2 text-sm text-ink-2">
          Tout commence par tes <strong>domaines de vie</strong> : les grandes zones stables qui donnent
          leur contexte à tes objectifs, projets, habitudes et idées.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {DEFAULT_DOMAINS.map((d) => (
            <span key={d.name} className="flex items-center gap-1.5 rounded-full border border-line-2 px-3 py-1 text-sm text-ink-2">
              <DomainDot color={d.color} /> {d.name}
            </span>
          ))}
        </div>
        <button className="btn-sun mt-6 px-5 py-2.5"
          onClick={() => { DEFAULT_DOMAINS.forEach((d, i) => void s.insert('domains', { ...d, sort_order: i })) }}>
          Créer ces 6 domaines
        </button>
        <p className="mt-3 text-xs text-ink-3">Tu pourras les renommer, recolorer ou en ajouter dans « Domaines & objectifs ».</p>
      </div>
    )
  }

  // ---- Contenu du cockpit (drawer) ----
  const cockpitContent = (
    <div className="space-y-4">
      {/* Cartes cockpit */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard value={String(focus.length)} label="priorités aujourd'hui" to="/temps" />
        <StatCard value={String(actifs.length)} label="projets en cours" to="/projets"
          warn={actifs.length > (s.settings?.wip_limit ?? 5)} />
        <StatCard value={habitWeek === null ? '—' : `${habitWeek}%`} label="habitudes tenues cette semaine" to="/habitudes" />
        <StatCard value={String(focusWeekTasks.length || '—')} label="focus de la semaine" to="/revues" />
      </div>

      {review.kind && (
        <Link to="/revues" className="card card-hover flex items-center justify-between px-4 py-3">
          <p className="text-sm"><span className="text-sun-soft">Revue :</span> {review.label}</p>
          <ArrowRight size={16} className="text-ink-3" />
        </Link>
      )}

      {/* Agent Céleste : une demande de rempla attend ta décision. */}
      {remplasEnAttente > 0 && (
        <Link to="/remplas" className="card card-hover flex items-center justify-between border-sun/40 bg-sun/10 px-4 py-3">
          <p className="text-sm">
            <span className="text-sun-soft">Rempla :</span> {remplasEnAttente} demande{remplasEnAttente > 1 ? 's' : ''} à valider
          </p>
          <ArrowRight size={16} className="text-ink-3" />
        </Link>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Aujourd'hui */}
        <Card title="Aujourd'hui" className="lg:col-span-2">
          {focus.length === 0 && doneToday.length === 0 && todaysHabits.length === 0 ? (
            <EmptyState hint="Planifie des tâches dans l’agenda ou confirme ton focus le dimanche.">
              Rien d'imposé aujourd'hui. Cap libre.
            </EmptyState>
          ) : (
            <div className="space-y-1">
              {focus.map((t) => {
                const project = s.projects.find((p) => p.id === t.project_id)
                const domain = s.domains.find((d) => d.id === (t.domain_id ?? project?.domain_id))
                return (
                  <button key={t.id}
                    onClick={() => void s.update('tasks', t.id, { status: 'fait', done_at: new Date().toISOString() })}
                    className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-panel-2">
                    <Circle size={16} className="shrink-0 text-ink-3 group-hover:text-sun" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{t.title}</p>
                      <p className="truncate text-xs text-ink-3">
                        {project?.title ?? domain?.name ?? 'Tâche libre'}
                      </p>
                    </div>
                    {domain && <DomainDot color={domain.color} />}
                    {weekFocusIds.includes(t.id) && <Badge tone="sun">focus</Badge>}
                  </button>
                )
              })}
              {doneToday.map((t) => {
                const project = s.projects.find((p) => p.id === t.project_id)
                const domain = s.domains.find((d) => d.id === (t.domain_id ?? project?.domain_id))
                return (
                  <button key={t.id}
                    onClick={() => void s.update('tasks', t.id, { status: 'a_faire', done_at: null })}
                    className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-panel-2" title="Décocher">
                    <CheckCircle2 size={16} className="shrink-0 text-[#4cc79a]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink-3 line-through">{t.title}</p>
                    </div>
                    {domain && <DomainDot color={domain.color} />}
                  </button>
                )
              })}
              {todaysHabits.length > 0 && (
                <>
                  <p className="block-title px-2 pb-1 pt-3">Habitudes du jour</p>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {todaysHabits.map((h) => {
                      const done = s.habitLogs.some((l) => l.habit_id === h.id && l.log_date === today && l.done)
                      const domain = s.domains.find((d) => d.id === h.domain_id)
                      return (
                        <button key={h.id} onClick={() => void s.toggleHabitToday(h.id, today)}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                            done ? 'border-good/50 bg-good/10 text-[#4cc79a]' : 'border-line-2 text-ink-2 hover:border-line-2 hover:text-ink'
                          }`}>
                          {done ? <CheckCircle2 size={13} /> : <Circle size={13} className="text-ink-3" />}
                          {h.title}
                          {domain && <DomainDot color={domain.color} size={6} />}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </Card>

        {/* Équilibre */}
        <Card title="Équilibre des domaines"
          action={<Link to="/espace" className="text-xs text-ink-3 hover:text-sun-soft">Vue globale →</Link>}>
          <DomainRadar data={balance.map((b) => ({ label: b.domain.name, color: b.domain.color, value: b.value }))} />
          <p className="mt-1 text-center text-xs text-ink-3">Activité des 14 derniers jours</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Projets actifs */}
        <Card title="Projets actifs" className="lg:col-span-2"
          action={<Link to="/projets" className="text-xs text-ink-3 hover:text-sun-soft">Tous les projets →</Link>}>
          {actifs.length === 0 ? (
            <EmptyState hint="Choisis peu de projets, mais fais-les vraiment avancer.">Aucun projet actif.</EmptyState>
          ) : (
            <div className="space-y-3">
              {actifs.slice(0, 6).map((p) => {
                const domain = s.domains.find((d) => d.id === p.domain_id)
                const nextTask = s.tasks
                  .filter((t) => t.project_id === p.id && t.is_task !== false && (t.status === 'a_faire' || t.status === 'en_cours'))
                  .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))[0]
                return (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {domain && <DomainDot color={domain.color} />}
                        <p className="truncate text-sm">{p.title}</p>
                        {p.blocked && <Badge tone="bad">bloqué</Badge>}
                      </div>
                      <span className="text-xs tabular-nums text-ink-3">{p.progress}%</span>
                    </div>
                    <ProgressBar value={p.progress} color={domain?.color ?? 'var(--color-sun)'} />
                    <p className="truncate text-xs text-ink-3">
                      {nextTask ? <>→ {nextTask.title}</> : 'Pas de tâche à faire'}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        {/* Alertes */}
        <Card title="Alertes">
          {alerts.length === 0 && checksDue === 0 ? (
            <EmptyState>Tout est calme. Rien à signaler.</EmptyState>
          ) : (
            <ul className="space-y-2.5">
              {checksDue > 0 && (
                <li>
                  <Link to="/verifications" className="group flex gap-2.5" onClick={() => setCockpitOpen(false)}>
                    <ShieldCheck size={15} className="mt-0.5 shrink-0 text-sun" />
                    <p className="text-sm leading-snug text-ink-2 group-hover:text-ink">
                      {checksDue} vérification{checksDue > 1 ? 's' : ''} à regarder
                    </p>
                  </Link>
                </li>
              )}
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link to={a.link ?? ROUTE_ACCUEIL} className="group flex gap-2.5"
                    onClick={() => setCockpitOpen(false)}>
                    {a.severity === 'warn'
                      ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#eda145]" />
                      : <Info size={15} className="mt-0.5 shrink-0 text-ink-3" />}
                    <div>
                      <p className="text-sm leading-snug text-ink-2 group-hover:text-ink">{a.label}</p>
                      {a.detail && <p className="mt-0.5 text-xs leading-snug text-ink-3">{a.detail}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Focus de la semaine */}
      {focusWeekTasks.length > 0 && (
        <Card title="Focus de la semaine (confirmé dimanche)">
          <div className="flex flex-wrap gap-2">
            {focusWeekTasks.map((t) => (
              <Badge key={t.id} tone={t.status === 'fait' ? 'good' : 'sun'}>
                {t.status === 'fait' ? '✓ ' : ''}{t.title}
              </Badge>
            ))}
          </div>
        </Card>
      )}
    </div>
  )

  return (
    <div className="rise space-y-4">
      {/* ---- Accueil immersif : paysage seul, plus de contenu au scroll ---- */}
      <section className="relative -mx-4 -mb-12 -mt-4 h-[calc(100dvh-1rem)] min-h-[600px] overflow-hidden rounded-2xl border border-line lg:-mx-8">
        <img src={wallpaperOfDay(now)} alt="" aria-hidden
          className="absolute inset-0 h-full w-full object-cover" />
        {/* voiles pour la lisibilité */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/10 to-black/50" />

        <div className="relative flex h-full flex-col p-4 lg:p-6">
          {/* ---- Haut : salutation et citation. Tout le reste de la hauteur
                  revient à l'espace de travail. ---- */}
          <div className={`shrink-0 ${COCKPIT_VISIBLE ? 'pr-36' : ''}`}>
            <h1 className="text-2xl font-semibold text-white drop-shadow-md lg:text-3xl">
              {heroTitle}
            </h1>
            {s.settings?.daily_quote !== false && (
              <p className="mt-1 text-xs italic text-white/70 drop-shadow">
                « {quote.text} »{quote.source && <span className="not-italic text-white/50"> — {quote.source}</span>}
              </p>
            )}
          </div>

          {/* ---- Espace visuel : projets ET panneaux, tous déplaçables ---- */}
          <div className="my-2 min-h-0 flex-1">
            <HomeBoard panneaux={panneaux} onOuvrirProjet={setFicheProjet} />
          </div>

          {/* ---- Bas : la date, centrée, au ras du bord ---- */}
          <p className="shrink-0 text-center text-[11px] capitalize tracking-wide text-white/60 drop-shadow">
            {fmtDay(now)}
          </p>
        </div>
      </section>

      {/* Fiche d'un projet, ouverte depuis sa tuile — sans quitter l'accueil. */}
      {ficheProjet && <FicheProjet projectId={ficheProjet} onClose={() => setFicheProjet(null)} />}

      {/* ---- Bouton flottant : ouvre le cockpit (masqué : voir COCKPIT_VISIBLE) ---- */}
      {COCKPIT_VISIBLE && <button onClick={() => setCockpitOpen(true)}
        aria-label="Ouvrir le cockpit"
        className="fixed right-4 top-4 z-30 flex items-center gap-2 rounded-full border border-white/25 bg-black/55 px-4 py-2.5 text-white shadow-lg shadow-black/40 backdrop-blur-md transition-colors hover:bg-black/75">
        <LayoutDashboard size={16} />
        <span className="text-xs font-semibold uppercase tracking-[0.16em]">Cockpit</span>
      </button>}

      {/* ---- Zone de clic-hors (transparente, laisse voir le paysage) ---- */}
      {cockpitOpen && (
        <button onClick={() => setCockpitOpen(false)}
          aria-label="Fermer le cockpit"
          className="fixed inset-0 z-30 cursor-default bg-transparent" />
      )}

      {/* ---- Drawer cockpit : glisse depuis la droite, semi-transparent ---- */}
      <aside
        aria-hidden={!cockpitOpen}
        style={{ transform: cockpitOpen ? 'translateX(0)' : 'translateX(120%)' }}
        className={`fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-white/15 bg-black/55 shadow-2xl shadow-black/60 backdrop-blur-2xl transition-transform duration-300 ease-out sm:w-[560px] lg:w-[720px] ${
          cockpitOpen ? '' : 'pointer-events-none'
        }`}>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">Cockpit</p>
            <p className="text-xs text-white/50">{fmtDay(now)}</p>
          </div>
          <button onClick={() => setCockpitOpen(false)}
            aria-label="Fermer"
            className="rounded-full p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 lg:p-6">
          {cockpitContent}
        </div>
      </aside>

      {/* Formulaire tâche, ouvert depuis la case du jour de l'accueil */}
      <TaskForm open={editing !== null || createDate !== null} task={editing}
        defaultDate={createDate ?? undefined}
        onClose={() => { setEditing(null); setCreateDate(null) }} />
    </div>
  )
}


/** Tuile translucide de l'accueil : icône colorée, léger dégradé, halo teinté. */
function StatCard({ value, label, to, warn = false }: { value: string; label: string; to: string; warn?: boolean }) {
  return (
    <Link to={to} className="card card-hover p-4">
      <p className={`text-3xl font-semibold tabular-nums ${warn ? 'text-[#eda145]' : 'text-ink'}`}>{value}</p>
      <p className="mt-1 text-xs leading-snug text-ink-3">{label}</p>
    </Link>
  )
}
