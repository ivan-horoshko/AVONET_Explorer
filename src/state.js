// Shared state of the explorer with a minimal publish/subscribe mechanism.
// Each view keeps its own controls locally; only what views pass to each other lives here.
// A view calls `set()` and the others react in their `update()`.

/**
 * @typedef {Object} AppState
 * @property {number[]} selectedSpecies  Indices of up to 3 species being compared.
 */

export const MAX_COMPARED = 3

/** @param {AppState} initial */
export function createState(initial) {
  let state = { ...initial }
  /** @type {Set<(s: AppState) => void>} */
  const listeners = new Set()

  return {
    /** @returns {AppState} */
    get: () => state,

    /**
     * Shallow-merge `patch` into the state and notify every subscriber.
     * @param {Partial<AppState>} patch
     */
    set(patch) {
      state = { ...state, ...patch }
      listeners.forEach((fn) => fn(state))
    },

    /**
     * @param {(s: AppState) => void} fn
     * @returns {() => void} call it to unsubscribe
     */
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}
