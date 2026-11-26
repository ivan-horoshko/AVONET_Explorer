// Shared state of the explorer with a minimal publish/subscribe mechanism.
// A part of the page calls `set()`; every function passed to `subscribe()` then runs with the
// new state. This is how, e.g., the search in the sidebar updates the Species panel.

/**
 * @typedef {Object} AppState
 * @property {string} trait                 Key of the trait shown (see TRAITS in utils/format.js).
 * @property {Object<string, string|number|null>} filters
 *                                          Species field -> value to keep; missing, null or 'all' = no filter.
 * @property {'map'|'groups'|'compare'} tab
 * @property {number|null} selectedCell     Cell id clicked on the map.
 * @property {number|null} selectedSpecies  Id of the species shown in Details › Species.
 * @property {{id: number, slot: number}[]} compared  Species in the comparison (Compare view);
 *                                          slot = its colour (0, 1, 2), kept until removed.
 * @property {'expanded'|'grid'} compareLayout  Layout of the Compare view (sidebar › Layout).
 */

/** Maximum number of species in the comparison. */
export const MAX_COMPARED = 3

/** @param {AppState} initial */
export function createState(initial) {
  let state = { ...initial }
  const listeners = []

  return {
    get: () => state,

    // Merge `changes` into the state and notify every listener.
    set(changes) {
      state = { ...state, ...changes }
      for (const listener of listeners) listener(state)
    },

    subscribe(listener) {
      listeners.push(listener)
    },
  }
}
