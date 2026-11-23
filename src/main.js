// Entry point of the explorer (explore.html): sets up the tabs, loads the data, then creates
// every part of the page and connects them through the shared state.
import { loadData } from './data/load.js'
import { createState } from './state.js'
import { createTabs } from './components/tabs.js'
import { createSearch } from './components/search.js'
import { createCellPanel } from './panels/cellPanel.js'
import { createSpeciesPanel } from './panels/speciesPanel.js'
import { createFilters } from './components/filters.js'
import { TRAITS, traitLabel } from './data/fields.js'
import { matchesFilters } from './data/filters.js'
import * as mapView from './views/mapView.js'
import * as groupView from './views/groupView.js'
import * as compareView from './views/compareView.js'

const status = document.querySelector('#status')

// The tabs work even while the data is loading. The open view is also written on the workspace
// (data-tab="map" | "groups" | "compare") so the CSS can show sidebar parts only for some views.
const workspace = document.querySelector('.workspace')
const detailTabs = createTabs(document.querySelector('#detail-tabs'))
createTabs(document.querySelector('#view-tabs'), (name) => {
  workspace.dataset.tab = name
  // The Map view hides the Species tab of the details (see main.css): go back to Cell.
  if (name === 'map') detailTabs.select('cell')
})

loadData()
  .then((data) => {
    const state = createState({
      trait: 'handWingIndex', // trait chosen in the sidebar
      filters: {}, // "Species shown" filters, e.g. { migration: 3 } (see data/filters.js)
      selectedSpecies: null, // id of the species shown in Details › Species
      selectedCell: null, // id of the map cell clicked in the Map view
    })

    // Selecting a species (from the search or a dot in Groups) also opens the Species tab.
    function selectSpecies(id) {
      state.set({ selectedSpecies: id })
      detailTabs.select('species')
    }

    // Clicking a group in Groups sets that filter, or removes it if it was already set.
    function toggleFilter(field, value) {
      const filters = state.get().filters
      state.set({ filters: { ...filters, [field]: filters[field] === value ? null : value } })
    }

    // Status bar: how many species pass the filters.
    const statusBar = {
      update(newState) {
        const total = data.species.length
        const shown = data.species.filter((s) => matchesFilters(s, newState.filters)).length
        const n = (x) => x.toLocaleString('en-GB')
        status.textContent =
          shown === total ? `All ${n(total)} species` : `${n(shown)} of ${n(total)} species shown`
      },
    }

    // Sidebar: trait menu and species search.
    const traitSelect = document.querySelector('#trait-select')
    for (const key of Object.keys(TRAITS)) traitSelect.add(new Option(traitLabel(key), key))
    traitSelect.value = state.get().trait
    traitSelect.addEventListener('change', () => state.set({ trait: traitSelect.value }))

    const filters = createFilters(
      document.querySelector('#filters'),
      document.querySelector('#clear-filters'),
      data,
      state,
    )

    createSearch(document.querySelector('#search'), data.species, (species) =>
      selectSpecies(species.id),
    )

    // Views and detail panels. Those with an update() are redrawn when the state changes.
    const map = mapView.create(document.querySelector('#map-view'), data, state)
    compareView.create(document.querySelector('#compare-view'), data)
    const cellPanel = createCellPanel(document.querySelector('#cell-panel'), data, state)
    const groups = groupView.create(document.querySelector('#group-view'), data, state, {
      selectSpecies,
      toggleFilter,
    })
    const speciesPanel = createSpeciesPanel(document.querySelector('#species-panel'), data)

    for (const part of [filters, statusBar, groups, speciesPanel, map, cellPanel]) {
      state.subscribe(part.update)
      part.update(state.get())
    }
  })
  .catch((err) => {
    console.error(err)
    status.textContent = `Could not load the data: ${err.message}`
  })
