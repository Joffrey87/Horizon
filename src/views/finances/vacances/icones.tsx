import { useEffect, useState } from 'react'
import { Plane, Mountain, Waves, Tent, Car, TreePine, Sun, Building2, Bike, Snowflake, Ship, TreePalm } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Sejour } from '../../../lib/vacances'
import { supabase } from '../../../lib/supabase'

export const ICONES_SEJOUR: { cle: string; label: string; icon: LucideIcon }[] = [
  { cle: 'plage', label: 'Plage', icon: Waves }, { cle: 'soleil', label: 'Soleil', icon: Sun }, { cle: 'palmier', label: 'Île', icon: TreePalm },
  { cle: 'montagne', label: 'Montagne', icon: Mountain }, { cle: 'neige', label: 'Neige', icon: Snowflake }, { cle: 'foret', label: 'Forêt', icon: TreePine },
  { cle: 'ville', label: 'Ville', icon: Building2 }, { cle: 'avion', label: 'Avion', icon: Plane }, { cle: 'voiture', label: 'Route', icon: Car },
  { cle: 'bateau', label: 'Bateau', icon: Ship }, { cle: 'camping', label: 'Camping', icon: Tent }, { cle: 'velo', label: 'Vélo', icon: Bike },
]

const urls = new Map<string, string>()
/** Adresse affichable d'une image : URL de données (choix en cours) telle quelle, sinon URL signée du bucket privé (gardée en mémoire). */
function useUrlImage(chemin: string | null): string | null {
  const [url, setUrl] = useState<string | null>(chemin && (chemin.startsWith('data:') ? chemin : urls.get(chemin)) || null)
  useEffect(() => {
    if (!chemin) { setUrl(null); return }
    if (chemin.startsWith('data:')) { setUrl(chemin); return }
    const connue = urls.get(chemin)
    if (connue) { setUrl(connue); return }
    let actif = true
    void supabase.storage.from('vacances').createSignedUrl(chemin, 3600).then((r) => {
      if (r.data?.signedUrl) { urls.set(chemin, r.data.signedUrl); if (actif) setUrl(r.data.signedUrl) }
    })
    return () => { actif = false }
  }, [chemin])
  return url
}

/** Pastille d'un séjour : l'image choisie, sinon l'icône, sinon un avion. */
export function PastilleSejour({ sejour, taille = 48 }: { sejour: Pick<Sejour, 'icone' | 'image'>; taille?: number }) {
  const Icon = ICONES_SEJOUR.find((i) => i.cle === sejour.icone)?.icon ?? Plane
  const url = useUrlImage(sejour.image)
  return (
    <span style={{ width: taille, height: taille }}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line-2 bg-panel-2 text-sun-soft">
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <Icon size={Math.round(taille * 0.46)} strokeWidth={1.6} />}
    </span>
  )
}

/** Redimensionne une image choisie (côté max 320 px, JPEG) : légère à stocker, nette sur une pastille. */
export function reduireImage(fichier: File, cote = 320): Promise<string> {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(fichier), img = new Image()
    img.onload = () => {
      const k = Math.min(1, cote / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      ok(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Image illisible')) }
    img.src = url
  })
}
