import { useEffect } from 'preact/hooks'

/** Only an active question or test gets the update card. */
export function isMidTask(hash: string): boolean {
  return /^#?\/?q\/(?!done(?:\?|$))|^#?\/?test\/run(?:\/|\?|$)/.test(hash)
}

export function updateAction(ready: boolean, mid: boolean, laterFor: string | null, build: string | null, unsaved = false): 'none' | 'apply' | 'card' {
  if (!ready) return 'none'
  if (!mid) return unsaved ? 'none' : 'apply'
  return !build || laterFor === build ? 'none' : 'card'
}

let unsaved = 0
/** Something on screen was typed or picked and is not saved yet. An update reloads the page, so it waits for that. */
export const hasUnsaved = () => unsaved > 0
/** A screen says so here, for as long as `yes`. */
export function useUnsaved(yes: boolean) { useEffect(() => { if (!yes) return; unsaved++; return () => { unsaved-- } }, [yes]) }
