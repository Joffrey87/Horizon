import { useCallback, useEffect, useRef, useState } from 'react'

export interface Glisse { id: string; texte: string; x: number; y: number; cible: string | null }

/** Glisser-déposer d'une ligne vers une catégorie (éléments portant data-cat="<id>").
 *  Souris : on tire la ligne après 6 px de déplacement. Tactile : appui long (350 ms) puis glisser ;
 *  un mouvement avant la fin de l'appui = défilement normal. Un clic qui suit un glissé est ignoré. */
export function useGlisserDepense(surDepot: (depenseId: string, categorieId: string) => void) {
  const [glisse, setGlisse] = useState<Glisse | null>(null)
  const nettoyer = useRef<(() => void) | null>(null)
  const vientDeGlisser = useRef(false)
  const depot = useRef(surDepot)
  useEffect(() => { depot.current = surDepot })
  useEffect(() => () => nettoyer.current?.(), [])

  const debut = useCallback((e: React.PointerEvent, id: string, texte: string) => {
    if (e.button !== 0) return
    nettoyer.current?.()
    const tactile = e.pointerType !== 'mouse'
    const x0 = e.clientX, y0 = e.clientY
    let arme = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const cibleSous = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-cat]')?.dataset.cat ?? null
    const armer = (x: number, y: number) => {
      arme = true
      navigator.vibrate?.(12)
      setGlisse({ id, texte, x, y, cible: cibleSous(x, y) })
    }
    if (tactile) timer = setTimeout(() => armer(x0, y0), 350)
    const bouge = (ev: PointerEvent) => {
      if (!arme) {
        const d = Math.hypot(ev.clientX - x0, ev.clientY - y0)
        if (tactile && d > 8) fin(false)            // le doigt défile : pas un glisser
        else if (!tactile && d > 6) armer(ev.clientX, ev.clientY)
        return
      }
      if (ev.clientY < 90) window.scrollBy(0, -14)
      else if (ev.clientY > window.innerHeight - 90) window.scrollBy(0, 14)
      setGlisse({ id, texte, x: ev.clientX, y: ev.clientY, cible: cibleSous(ev.clientX, ev.clientY) })
    }
    const toucheBouge = (ev: TouchEvent) => { if (arme && ev.cancelable) ev.preventDefault() }
    const relache = (ev: PointerEvent) => {
      if (arme) {
        vientDeGlisser.current = true
        setTimeout(() => { vientDeGlisser.current = false }, 0)
        const cat = cibleSous(ev.clientX, ev.clientY)
        if (cat) depot.current(id, cat)
      }
      fin(true)
    }
    const fin = (_: boolean) => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', bouge)
      window.removeEventListener('pointerup', relache)
      window.removeEventListener('pointercancel', annule)
      window.removeEventListener('touchmove', toucheBouge)
      nettoyer.current = null
      setGlisse(null)
    }
    const annule = () => fin(false)
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', relache)
    window.addEventListener('pointercancel', annule)
    window.addEventListener('touchmove', toucheBouge, { passive: false })
    nettoyer.current = () => fin(false)
  }, [])

  return { glisse, debut, vientDeGlisser }
}
