// ================================================================
// Entraînement — section « Progression » : tableau des records puis un graphique
// par gros exercice. Un anneau par mois = la charge la plus haute tenue avec au moins
// 4 reps sur 6 (séries 1 et 2) ; un trait gris monte jusqu'au max du mois fait avec
// moins de reps. Anneau de 6 parts = répétitions, couleur par palier (chaud = 3 derniers
// mois, bleu-gris = avant). Survol / clic = poids exact. Le record court en pointillés
// sur la partie récente. Jamais de défilement : tout tient dans la largeur.
// ================================================================
import { useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { EXERCICES } from './programme'
import {
  GROS_EXERCICES, MOIS_RECENT, PALIERS, PALIERS_PASSE, PARTS, cleMois, moisProgression, palier, recordsProgression,
  type MoisProgression, type PointProgression, type RecordProgression,
} from './progression'
import type { SeanceFaite } from './stockage'

const nombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
const court = (iso: string) => format(parseISO(iso), 'd/M/yy', { locale: fr })
/** « janv-25 » : mois sur 4 lettres au plus, année sur 2 chiffres. */
const nomCourt = (d: Date) => format(d, 'MMM-yy', { locale: fr }).replace('.', '')
const pt = (cx: number, cy: number, r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`
const arc = (cx: number, cy: number, r: number, a: number, b: number) =>
  `M${pt(cx, cy, r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(cx, cy, r, b)}`

/** Anneau de 6 parts (la dernière peut n'être remplie qu'en partie) avec le nombre de reps au centre. */
function Pastille(props: { x: number; y: number; r: number; point: PointProgression; passe?: boolean; contour?: boolean; sansChiffre?: boolean }) {
  const { x, y, r, point, passe } = props
  const couleur = (passe ? PALIERS_PASSE : PALIERS)[palier(point.parts)]
  if (r < 6) {
    return (
      <g>
        <circle cx={x} cy={y} r={r} fill={couleur} />
        {props.contour && <circle cx={x} cy={y} r={r + 2.5} fill="none" strokeWidth="1.5" className="stroke-ink" />}
      </g>
    )
  }
  const w = r * 0.32
  const rm = r - w / 2
  const gap = 0.18
  return (
    <g>
      <circle cx={x} cy={y} r={r} className="fill-panel" />
      {Array.from({ length: PARTS }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 3 + gap / 2
        const b = -Math.PI / 2 + ((i + 1) * Math.PI) / 3 - gap / 2
        const f = Math.max(0, Math.min(1, point.parts - i))
        return (
          <g key={i}>
            <path d={arc(x, y, rm, a, b)} fill="none" strokeWidth={w} className="stroke-line-2" />
            {f > 0 && <path d={arc(x, y, rm, a, a + (b - a) * f)} fill="none" stroke={couleur} strokeWidth={w} />}
          </g>
        )
      })}
      {!props.sansChiffre && (
        <text x={x} y={y + r * 0.35} textAnchor="middle" fontSize={r * (point.reps > 9 ? 0.95 : 1.1)} fontWeight="600" className="fill-ink">{point.reps}</text>
      )}
      {props.contour && <circle cx={x} cy={y} r={r + 2.5} fill="none" strokeWidth="1.5" className="stroke-ink" />}
    </g>
  )
}

const W = 560
const H_BASE = 170
/** Sous md (768 px), le graphique est 2 fois plus haut : même largeur, hauteur doublée dans le viewBox. */
const H_MOBILE = H_BASE * 2
const REQUETE_MOBILE = '(max-width: 767.98px)'
function useMobile() {
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(REQUETE_MOBILE).matches)
  useEffect(() => {
    const mq = window.matchMedia(REQUETE_MOBILE)
    const maj = () => setMobile(mq.matches)
    maj()
    mq.addEventListener('change', maj)
    return () => mq.removeEventListener('change', maj)
  }, [])
  return mobile
}
const G = 34 // marge gauche (étiquettes de charge)
const MD = 14 // marge droite
const HAUT = 16
const BAS = 24
const GRIS = '#8a93a1'
/** Le trait du record ne couvre que cette fin de période (en mois). */
const MOIS_TRAIT_RECORD = 6
/** Un nom de mois sur 4. */
const PAS_ETIQUETTE = 4

/** Graduations « rondes » (au plus ~5) couvrant les valeurs. */
function graduations(valeurs: number[]) {
  const mn = Math.min(...valeurs)
  const mx = Math.max(...valeurs)
  const ecart = Math.max(mx - mn, 5)
  const pas = [2.5, 5, 10, 20, 25, 50, 100].find((p) => ecart / p <= 5) ?? 100
  const bas = Math.floor((mn - ecart * 0.08) / pas) * pas
  const haut = Math.ceil((mx + ecart * 0.08) / pas) * pas
  const ticks: number[] = []
  for (let k = bas; k <= haut + 1e-9; k += pas) ticks.push(k)
  return { bas, haut, ticks }
}

function GraphiqueMois(props: {
  mois: MoisProgression[]
  record?: RecordProgression
  nom: string
  maintenant: Date
  actif: { i: number; fixe: boolean } | null
  onActif: (a: { i: number; fixe: boolean } | null) => void
}) {
  const { mois, record, maintenant } = props
  const H = useMobile() ? H_MOBILE : H_BASE
  const cur = cleMois(maintenant)
  const premier = mois[0]!.mois
  const n = cur - premier + 1
  const step = n > 1 ? (W - G - MD - 20) / (n - 1) : 0
  const X = (m: number) => (n > 1 ? G + 10 + (m - premier) * step : (G + W - MD) / 2)
  const R = Math.max(4, Math.min(10, step * 0.42))
  const chiffre = R >= 7
  const valeurs = [...mois.flatMap((m) => [m.haut.kg, ...(m.plus ? [m.plus.kg] : [])]), ...(record ? [record.kg] : [])]
  const { bas, haut, ticks } = graduations(valeurs)
  const Y = (kg: number) => HAUT + (1 - (kg - bas) / (haut - bas || 1)) * (H - HAUT - BAS)
  const i0 = Math.max(premier, cur - MOIS_TRAIT_RECORD + 1)
  const sel = props.actif ? mois[props.actif.i] : undefined

  // Un mois sur 4 (janv, mai, sept) pour que chaque janvier porte son année, plus le mois en cours.
  const etiquettes = Array.from({ length: n }, (_, k) => premier + k).filter((m) => m % 12 % PAS_ETIQUETTE === 0)
  if (!etiquettes.some((m) => Math.abs(m - cur) < 2)) etiquettes.push(cur)

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${props.nom} : meilleure charge de chaque mois`}>
        {ticks.map((k) => (
          <g key={k}>
            <line x1={G} x2={W - MD} y1={Y(k)} y2={Y(k)} className="stroke-line" strokeWidth="1" />
            <text x={G - 6} y={Y(k) + 4} textAnchor="end" fontSize="11" className="fill-ink-3">{nombre(k)}</text>
          </g>
        ))}
        {etiquettes.map((m) => (
          <text key={m} x={X(m)} y={H - 6} textAnchor="middle" fontSize="11" className="fill-ink-3">
            {nomCourt(new Date(Math.floor(m / 12), m % 12, 1))}
          </text>
        ))}
        {record && (
          <g>
            <line x1={X(i0) - step / 2} x2={W - MD} y1={Y(record.kg)} y2={Y(record.kg)} stroke="#f2a600" strokeWidth="1.6" strokeDasharray="6 4" opacity=".9" />
            <text x={X(i0) - step / 2} y={Y(record.kg) - 6} fontSize="11" fill="#f2c36b" stroke="var(--color-panel, #1b1e24)" strokeWidth="3" paintOrder="stroke">
              {nombre(record.kg)} kg · {nomCourt(parseISO(record.date))}
            </text>
          </g>
        )}
        {mois.map((m) => m.plus && (
          <g key={`t${m.mois}`}>
            <line x1={X(m.mois)} x2={X(m.mois)} y1={Y(m.haut.kg)} y2={Y(m.plus.kg)} stroke={GRIS} strokeWidth="1.4" strokeLinecap="round" />
            <circle cx={X(m.mois)} cy={Y(m.plus.kg)} r="2.6" fill={GRIS} />
          </g>
        ))}
        {mois.map((m, i) => {
          const recent = m.mois > cur - MOIS_RECENT
          const estRecord = record != null && m.haut.seanceId === record.seanceId && m.haut.kg === record.kg
          const clic = () => props.onActif(props.actif?.i === i && props.actif.fixe ? null : { i, fixe: true })
          return (
            <g
              key={m.mois}
              className="cursor-pointer"
              onMouseEnter={() => { if (!props.actif?.fixe) props.onActif({ i, fixe: false }) }}
              onMouseLeave={() => { if (!props.actif?.fixe) props.onActif(null) }}
              onClick={clic}
            >
              <Pastille x={X(m.mois)} y={Y(m.haut.kg)} r={R} point={m.haut} passe={!recent} contour={estRecord || props.actif?.i === i} sansChiffre={!chiffre} />
              <circle cx={X(m.mois)} cy={Y(m.haut.kg)} r={Math.max(R + 3, 12)} fill="transparent" />
              {m.plus && <circle cx={X(m.mois)} cy={Y(m.plus.kg)} r="8" fill="transparent" />}
            </g>
          )
        })}
      </svg>
      {sel && props.actif && (
        <div
          className="pointer-events-none absolute z-10 w-44 rounded-lg border border-line-2 bg-bg px-2.5 py-1.5 text-xs shadow-lg"
          style={{
            left: `${Math.min(Math.max((X(sel.mois) / W) * 100, 16), 84)}%`,
            top: `${(Y(sel.haut.kg) / H) * 100}%`,
            transform: 'translate(-50%, calc(-100% - 14px))',
          }}
        >
          <div className="text-sm font-semibold tabular-nums">{nombre(sel.haut.kg)} kg × {sel.haut.reps}</div>
          <div className="text-ink-3">{court(sel.haut.date)}{record && sel.haut.seanceId === record.seanceId && sel.haut.kg === record.kg ? ' · record' : ''}</div>
          {sel.plus && <div className="mt-0.5 text-ink-3">max : {nombre(sel.plus.kg)} kg × {sel.plus.reps}</div>}
        </div>
      )}
    </div>
  )
}

export function ProgressionSection({ historique }: { historique: SeanceFaite[] }) {
  const [actifs, setActifs] = useState<Record<string, { i: number; fixe: boolean } | null>>({})
  const maintenant = useMemo(() => new Date(), [])
  const records = useMemo(() => recordsProgression(historique), [historique])
  const series = useMemo(
    () => GROS_EXERCICES
      .map((id) => ({ id, mois: moisProgression(historique, id, maintenant) }))
      .filter((s) => s.mois.length > 0),
    [historique, maintenant],
  )

  if (series.length === 0) return <p className="text-sm text-ink-3">Les graphiques apparaîtront après la première séance enregistrée.</p>

  return (
    <section className="space-y-3">
      {records.length > 0 && (
        <div className="card px-3 py-2">
          <div className="mb-1 text-xs text-ink-3">Records · 4 reps minimum</div>
          <ul className="divide-y divide-line text-sm">
            {records.map((r) => (
              <li key={r.exerciceId} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                <span>{r.nom}</span>
                <span className="tabular-nums text-ink-2">{nombre(r.kg)} kg × {r.reps} · {court(r.date)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {series.map(({ id, mois }) => {
        const record = records.find((r) => r.exerciceId === id)
        const dernier = mois[mois.length - 1]!.haut
        const gain = dernier.kg - mois[0]!.haut.kg
        return (
          <div key={id} className="card space-y-1 p-3">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">
                {EXERCICES[id].nom}
                {id === 'fentes' && <span className="ml-2 text-xs text-ink-3">une haltère</span>}
                {id === 'tractions' && <span className="ml-2 text-xs text-ink-3">lest</span>}
              </span>
              <span className="tabular-nums text-ink-2">
                {nombre(dernier.kg)} kg × {dernier.reps}
                {gain !== 0 && <span className={`ml-1 text-xs ${gain > 0 ? 'text-teal-soft' : 'text-ink-3'}`}>{gain > 0 ? '+' : ''}{nombre(gain)}</span>}
              </span>
            </div>
            <GraphiqueMois
              mois={mois}
              record={record}
              nom={EXERCICES[id].nom}
              maintenant={maintenant}
              actif={actifs[id] ?? null}
              onActif={(a) => setActifs((s) => ({ ...s, [id]: a }))}
            />
          </div>
        )
      })}
    </section>
  )
}
