// Left sidebar: trait selector and the "species shown" filters.
import { MIGRATION_LABELS, TRAITS } from '../utils/format.js'

/** Distinct non-null values of a species column, sorted. */
function distinct(data, key) {
  return [...new Set(data.species.map((s) => s[key]).filter((v) => v != null))].sort()
}

/**
 * @param {HTMLElement} container
 * @param {Object} data
 * @param {ReturnType<typeof import('../state.js').createState>} state
 */
export function create(container, data, state) {
  const filters = [
    {
      key: 'migration',
      label: 'Migration',
      options: distinct(data, 'migration').map((v) => [String(v), MIGRATION_LABELS[v] ?? v]),
    },
    {
      key: 'primaryLifestyle',
      label: 'Lifestyle',
      options: distinct(data, 'primaryLifestyle').map((v) => [v, v]),
    },
    {
      key: 'trophicLevel',
      label: 'Diet',
      options: distinct(data, 'trophicLevel').map((v) => [v, v]),
    },
  ]

  const select = (id, options) =>
    `<select id="${id}">${options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`

  container.innerHTML = `
    <p class="eyebrow">Trait</p>
    ${select(
      'trait',
      TRAITS.map((t) => [t.key, t.label]),
    )}
    <p class="eyebrow">Species shown</p>
    ${filters
      .map(
        (f) => `<label class="field" for="f-${f.key}">${f.label}</label>
        ${select(`f-${f.key}`, [['all', 'All'], ...f.options])}`,
      )
      .join('')}
    <button type="button" class="ghost" id="reset-filters">Reset filters</button>`

  const traitEl = container.querySelector('#trait')
  traitEl.addEventListener('change', () => state.set({ trait: traitEl.value, histRange: null }))

  for (const f of filters) {
    const el = container.querySelector(`#f-${f.key}`)
    el.addEventListener('change', () =>
      state.set({ filters: { ...state.get().filters, [f.key]: el.value }, histRange: null }),
    )
  }
  container.querySelector('#reset-filters').addEventListener('click', () =>
    state.set({
      filters: { migration: 'all', primaryLifestyle: 'all', trophicLevel: 'all' },
      histRange: null,
    }),
  )

  return {
    /** @param {import('../state.js').AppState} s */
    update(s) {
      traitEl.value = s.trait
      for (const f of filters) container.querySelector(`#f-${f.key}`).value = s.filters[f.key]
    },
  }
}
