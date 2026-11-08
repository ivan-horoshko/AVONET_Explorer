// View 2: distribution of a quantitative trait across the groups of a categorical
// attribute (e.g. beak length by trophic niche), as box plots.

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
