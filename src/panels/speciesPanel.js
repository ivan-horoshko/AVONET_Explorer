// Details › Species: card of the selected species (state.selectedSpecies).
import { TRAITS, MIGRATION } from '../data/fields.js'
import { withUnit } from '../utils/format.js'

export function createSpeciesPanel(container, data) {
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

    container.innerHTML = `
      <p class="kicker">${s.family} · ${s.order}</p>
      <h3 class="species-name">${s.name}</h3>
      <div class="tags">${tags}</div>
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
  }

  return { update }
}
