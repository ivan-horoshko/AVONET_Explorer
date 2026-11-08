// View 3: comparison of up to 3 species (star plot, trait table, ranges).

/**
 * @param {HTMLElement} container
 * @param {Object} data
 * @param {ReturnType<typeof import('../state.js').createState>} state
 */
export function create(container, data, state) {
  void data
  void state
  container.innerHTML = '<p class="placeholder">TODO</p>'

  return {
    /** @param {import('../state.js').AppState} s */
    update(s) {
      void s
    },
  }
}
