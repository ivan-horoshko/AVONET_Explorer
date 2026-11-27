// Sidebar › Species shown: one menu per filter (Migration, Lifestyle, Diet) and a Clear button.
// Each menu has a "?" that explains the filter and what each of its options means.
import { FILTERS } from '../data/filters.js'
import { DESCRIPTIONS } from '../data/fields.js'

export function createFilters(container, clearButton, data, state) {
  const selects = {}

  for (const [field, { label, names, help }] of Object.entries(FILTERS)) {
    // Options: the names given in FILTERS (migration), or every value found in the data.
    const values = names
      ? Object.keys(names).map(Number)
      : [...new Set(data.species.map((s) => s[field]))].filter((v) => v != null).sort()

    const select = document.createElement('select')
    select.add(new Option('All', ''))
    for (const value of values) select.add(new Option(names ? names[value] : value, value))

    select.addEventListener('change', () => {
      // The menu gives text; migration values are numbers in the data.
      const value = select.value === '' ? null : names ? Number(select.value) : select.value
      state.set({ filters: { ...state.get().filters, [field]: value } })
    })

    // Help: what the filter is, then each option with its meaning (the same text as the
    // tooltips of the tags in the Species tab, see DESCRIPTIONS). The list of options can be
    // long (Diet has 10), so it is folded in a <details>: the browser shows only its <summary>
    // until it is clicked (show more / show less, without any code).
    const optionHelp = values
      .map((value) => (names ? names[value] : value))
      .map((name) => `<p><strong>${name}:</strong> ${DESCRIPTIONS[field][name] ?? ''}</p>`)
      .join('')

    select.id = `filter-${field}`
    const wrapper = document.createElement('div')
    wrapper.className = 'field'
    wrapper.innerHTML = `
      <span class="field-head">
        <label for="filter-${field}">${label}</label>
        <button type="button" class="ghost round small" aria-label="About ${label}"
          aria-expanded="false" aria-controls="help-${field}">?</button>
      </span>
      <div class="popover filter-help" id="help-${field}" role="note" hidden>
        <p>${help}</p>
        <details>
          <summary>What each option means (${values.length})</summary>
          ${optionHelp}
        </details>
      </div>`
    wrapper.append(select)
    container.append(wrapper)
    selects[field] = select
  }

  // The "?" buttons: a click opens that filter's help (and closes any other one). A click
  // elsewhere or Esc closes it.
  const helpButtons = container.querySelectorAll('.field-head button')
  function openHelp(button) {
    for (const b of helpButtons) {
      const open = b === button && b.getAttribute('aria-expanded') !== 'true'
      b.setAttribute('aria-expanded', String(open))
      document.getElementById(b.getAttribute('aria-controls')).hidden = !open
    }
  }
  document.addEventListener('click', (e) => {
    const button = e.target.closest('#filters .field-head button')
    if (button) openHelp(button)
    else if (!e.target.closest('.filter-help')) openHelp(null)
  })
  document.addEventListener('keydown', (e) => e.key === 'Escape' && openHelp(null))

  clearButton.addEventListener('click', () => state.set({ filters: {} }))

  // Keep the menus in sync with the state (a filter can also be set by clicking a group).
  function update(newState) {
    let anyActive = false
    for (const [field, select] of Object.entries(selects)) {
      const value = newState.filters[field]
      select.value = value == null ? '' : value
      select.classList.toggle('active', value != null)
      if (value != null) anyActive = true
    }
    clearButton.hidden = !anyActive
  }

  return { update }
}
