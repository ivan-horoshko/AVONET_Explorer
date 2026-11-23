// Sidebar › Species shown: one menu per filter (Migration, Lifestyle, Diet) and a Clear button.
import { FILTERS } from '../data/filters.js'

export function createFilters(container, clearButton, data, state) {
  const selects = {}

  for (const [field, { label, names }] of Object.entries(FILTERS)) {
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

    const wrapper = document.createElement('label')
    wrapper.className = 'field'
    wrapper.innerHTML = `<span>${label}</span>`
    wrapper.append(select)
    container.append(wrapper)
    selects[field] = select
  }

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
