// Keeps the explorer's choices when the page is refreshed. sessionStorage lasts as long as the
// browser tab: a refresh restores everything, a new tab starts clean. Reading or writing it can
// fail (e.g. private windows); the app then just doesn't remember.

const KEY = 'avonet-explorer'

/** What was saved before ({} if nothing). */
export function loadSaved() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}

/** Adds (or replaces) some saved values, e.g. save({ trait: 'mass' }). */
export function save(values) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...loadSaved(), ...values }))
  } catch {
    // ignore: nothing is remembered
  }
}
