import { Plane, Mountain, Waves, Tent, Car, TreePine, Sun, Building2, Bike, Snowflake, Ship, TreePalm } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Sejour } from '../../../lib/vacances'

export const ICONES_SEJOUR: { cle: string; label: string; icon: LucideIcon }[] = [
  { cle: 'plage', label: 'Plage', icon: Waves }, { cle: 'soleil', label: 'Soleil', icon: Sun }, { cle: 'palmier', label: 'Île', icon: TreePalm },
  { cle: 'montagne', label: 'Montagne', icon: Mountain }, { cle: 'neige', label: 'Neige', icon: Snowflake }, { cle: 'foret', label: 'Forêt', icon: TreePine },
  { cle: 'ville', label: 'Ville', icon: Building2 }, { cle: 'avion', label: 'Avion', icon: Plane }, { cle: 'voiture', label: 'Route', icon: Car },
  { cle: 'bateau', label: 'Bateau', icon: Ship }, { cle: 'camping', label: 'Camping', icon: Tent }, { cle: 'velo', label: 'Vélo', icon: Bike },
]

/** Pastille d'un séjour : l'image choisie, sinon l'icône, sinon un avion. */
export function PastilleSejour({ sejour, taille = 48 }: { sejour: Pick<Sejour, 'icone' | 'image'>; taille?: number }) {
  const Icon = ICONES_SEJOUR.find((i) => i.cle === sejour.icone)?.icon ?? Plane
  return (
    <span style={{ width: taille, height: taille }}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line-2 bg-panel-2 text-sun-soft">
      {sejour.image ? <img src={sejour.image} alt="" className="h-full w-full object-cover" /> : <Icon size={Math.round(taille * 0.46)} strokeWidth={1.6} />}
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
