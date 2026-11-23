// Shared state of the explorer with a minimal publish/subscribe mechanism.
// A part of the page calls `set()`; every function passed to `subscribe()` then runs with the
// new state. This is how, e.g., the search in the sidebar updates the Species panel.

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
