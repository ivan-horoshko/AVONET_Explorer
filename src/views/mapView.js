// View 1: world map of the grid cells, each coloured by the mean of the chosen trait over
// the filtered species present in it.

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
