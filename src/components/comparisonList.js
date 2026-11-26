// Sidebar › Comparison: the species in state.compared, each with its colour (slot), a link to
// show it in the Species tab and a × to remove it.
import { MAX_COMPARED } from '../state.js'
import { SPECIES_COLORS } from '../views/compareView.js'

export function createComparisonList(container, countLabel, data, { onShow, onRemove }) {
  function update(state) {
    countLabel.textContent = `${state.compared.length}/${MAX_COMPARED}`

    if (state.compared.length === 0) {
      container.innerHTML = '<p class="hint">Empty. Add species with the search above.</p>'
      return
    }
    container.innerHTML = state.compared
      .map(
        ({ id, slot }) => `
        <div class="compared-item">
          <span class="swatch" style="background: ${SPECIES_COLORS[slot]}"></span>
          <button type="button" class="name" data-id="${id}" title="Show species details">
            ${data.species[id].name}</button>
          <button type="button" class="remove" data-id="${id}"
            aria-label="Remove ${data.species[id].name}">×</button>
        </div>`,
      )
      .join('')

    for (const button of container.querySelectorAll('.name')) {
      button.addEventListener('click', () => onShow(Number(button.dataset.id)))
    }
    for (const button of container.querySelectorAll('.remove')) {
      button.addEventListener('click', () => onRemove(Number(button.dataset.id)))
    }
  }

  return { update }
}
