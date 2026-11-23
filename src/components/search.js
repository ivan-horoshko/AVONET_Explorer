// Species search: a text box with a list of suggestions below it, and a "+" button.
// Calls onPick(species) when the user clicks a suggestion or presses Enter (preview).
import * as d3 from 'd3'

const MAX_RESULTS = 8

export function createSearch(container, speciesList, onPick) {
  container.innerHTML = `
    <div class="search">
      <input type="search" placeholder="e.g. Apus apus or Apodidae"
        autocomplete="off" spellcheck="false" aria-label="Search species" />
      <!-- TODO: add the species to the comparison (Compare view) -->
      <button type="button" class="add-button" aria-label="Add to comparison"
        title="Add to comparison">+</button>
      <ul class="suggestions" role="listbox" hidden></ul>
    </div>`

  const input = container.querySelector('input')
  const list = d3.select(container).select('.suggestions')
  let results = [] // the species currently suggested
  let active = 0 // index of the highlighted suggestion (moved with the arrow keys)

  input.addEventListener('input', () => {
    results = findSpecies(speciesList, input.value)
    active = 0
    render()
  })

  input.addEventListener('keydown', (event) => {
    if (list.property('hidden')) return
    if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      pick(results[active])
    } else if (event.key === 'Escape') {
      close()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault() // don't move the text cursor
      const step = event.key === 'ArrowDown' ? 1 : -1
      active = Math.max(0, Math.min(results.length - 1, active + step))
      render()
    }
  })

  input.addEventListener('blur', close)

  // Draws the suggestion list with a d3 data join: one <li> per result.
  function render() {
    if (input.value.trim().length < 2) return close()
    list.property('hidden', false)
    list
      .selectAll('li')
      .data(results.length ? results : [null]) // null = the "No species found" line
      .join('li')
      .attr('role', 'option')
      .attr('class', (s) => (s ? null : 'none'))
      .attr('aria-selected', (s, i) => s !== null && i === active)
      .html((s) => (s ? `<i>${s.name}</i><small>${s.family}</small>` : 'No species found'))
      // mousedown (not click) runs before the input loses focus and closes the list.
      .on('mousedown', (event, s) => {
        event.preventDefault()
        if (s) pick(s)
      })
  }

  function pick(species) {
    input.value = species.name
    close()
    onPick(species)
  }

  function close() {
    list.property('hidden', true)
  }
}

// Species whose scientific name or family contains `text` (at least 2 letters).
// Names that start with the text come first.
export function findSpecies(speciesList, text) {
  const query = text.trim().toLowerCase()
  if (query.length < 2) return []

  const startsWith = []
  const contains = []
  for (const s of speciesList) {
    const name = s.name.toLowerCase()
    if (name.startsWith(query)) startsWith.push(s)
    else if (name.includes(query) || s.family.toLowerCase().includes(query)) contains.push(s)
  }
  return [...startsWith, ...contains].slice(0, MAX_RESULTS)
}
