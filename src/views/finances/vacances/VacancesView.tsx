import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useVacances } from '../../../lib/vacances.store'
import { eur, totalSejour, trierSejours } from '../../../lib/vacances'
import { PastilleSejour } from './icones'
import { SejourForm } from './Formulaires'
import { periode } from './FicheSejour'

/** Liste des séjours : cartes simples, du plus récent au plus ancien. */
export function VacancesView() {
  const sejours = useVacances((s) => s.sejours)
  const depenses = useVacances((s) => s.depenses)
  const charge = useVacances((s) => s.charge)
  const erreur = useVacances((s) => s.erreur)
  useEffect(() => { void useVacances.getState().charger() }, [])
  const [creation, setCreation] = useState(false)
  const navigate = useNavigate()

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Vacances</h2>
        <button onClick={() => setCreation(true)} className="btn-sun flex items-center gap-1.5 px-3.5 py-2 text-sm"><Plus size={15} /> Séjour</button>
      </header>

      {erreur && <p className="text-sm text-bad">{erreur}</p>}
      {!charge ? <p className="py-10 text-center text-sm text-ink-3">Chargement…</p> : sejours.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-3">Aucun séjour pour l’instant.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {trierSejours(sejours).map((s) => (
            <li key={s.id}>
              <Link to={`/finances/vacances/${s.id}`} className="card card-hover flex items-center gap-3 p-3">
                <PastilleSejour sejour={s} taille={52} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{s.nom}</span>
                  <span className="block truncate text-xs text-ink-3">{periode(s.debut, s.fin)}</span>
                </span>
                <span className="shrink-0 text-sm font-medium tabular-nums">{eur(totalSejour(depenses.filter((d) => d.sejour_id === s.id)))}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creation && <SejourForm onClose={() => setCreation(false)} onCree={(id) => navigate(`/finances/vacances/${id}`)} />}
    </div>
  )
}
