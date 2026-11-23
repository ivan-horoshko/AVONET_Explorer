// Details › Species: card of the selected species (state.selectedSpecies).
import { TRAITS, MIGRATION } from '../data/fields.js'
import { withUnit } from '../utils/format.js'
import { MAX_COMPARED } from '../state.js'

export function createSpeciesPanel(container, data, { onAdd }) {
  function update(state) {
    if (state.selectedSpecies === null) {
      container.innerHTML =
        '<p class="note">No species selected. Search for one in the sidebar.</p>'
      return
    }

    const s = data.species[state.selectedSpecies]
    const tags = [s.trophicNiche, s.primaryLifestyle, MIGRATION[s.migration], s.habitat]
      .filter(Boolean) // skip missing values
      .map((tag) => `<span>${tag}</span>`)
      .join('')
    // One row per trait; the trait chosen in the sidebar is highlighted.
    const rows = Object.entries(TRAITS)
      .map(
        ([key, { label, unit }]) =>
          `<tr class="${key === state.trait ? 'current' : ''}">
            <td>${label}</td><td>${withUnit(s[key], unit)}</td></tr>`,
      )
      .join('')

    // Button to add the species to the comparison (disabled if already in it, or if full).
    const inComparison = state.compared.some((c) => c.id === s.id)
    const full = state.compared.length >= MAX_COMPARED
    const buttonText = inComparison
      ? 'In the comparison'
      : full
        ? `Comparison full (${MAX_COMPARED})`
        : '+ Add to comparison'

    container.innerHTML = `
      <p class="kicker">${s.family} · ${s.order}</p>
      <h3 class="species-name">${s.name}</h3>
      <div class="tags">${tags}</div>
      <button type="button" class="btn small" id="add-to-comparison"
        ${inComparison || full ? 'disabled' : ''}>${buttonText}</button>
      <p class="range">${
        s.cells.length
          ? `Range: ${s.cells.length.toLocaleString('en-GB')} grid cells`
          : 'No range data for this species.'
      }</p>
      <table class="trait-table">
        <thead><tr><th>Trait</th><th>Value</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${s.inferred ? '<p class="note">Traits estimated from a related species.</p>' : ''}`

    container.querySelector('#add-to-comparison').addEventListener('click', () => onAdd(s.id))
  }

  return { update }
}
