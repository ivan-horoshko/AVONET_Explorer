// Entry point of the explorer (explore.html): sets up the tabs, loads the data, then creates
// every part of the page and connects them through the shared state.
import { loadData } from './data/load.js'
import { createState, MAX_COMPARED } from './state.js'
import { loadSaved, save } from './utils/session.js'
import { createTabs } from './components/tabs.js'
import { createSearch } from './components/search.js'
import { createDetailsPanel } from './components/detailsPanel.js'
import { createCellPanel } from './panels/cellPanel.js'
import { createSpeciesPanel } from './panels/speciesPanel.js'
import { createFilters } from './components/filters.js'
import { createComparisonList } from './components/comparisonList.js'
import { TRAITS, traitLabel } from './data/fields.js'
import { matchesFilters } from './data/filters.js'
import { helpButton } from './components/help.js'
import * as mapView from './views/mapView.js'
import * as groupView from './views/groupView.js'
import * as compareView from './views/compareView.js'

// The tabs work even while the data is loading. The open view is also written on the workspace
// (data-tab="map" | "groups" | "compare") so the CSS can show sidebar parts only for some views.
const workspace = document.querySelector('.workspace')
// The open tabs and the choices made are remembered for a page refresh (utils/session.js).
const saved = loadSaved()
const detailTabs = createTabs(document.querySelector('#detail-tabs'), (name) =>
  save({ detailTab: name }),
)
const viewTabs = createTabs(document.querySelector('#view-tabs'), (name) => {
  workspace.dataset.tab = name
  save({ viewTab: name })
})
// A link can ask for a tab (explore.html#groups, used by the cards of the home page); it wins over
// the saved one. It is then removed from the address, so a refresh keeps the tab open by then.
const linkedTab = ['map', 'groups', 'compare'].find((name) => location.hash === `#${name}`)
if (linkedTab) history.replaceState(null, '', location.pathname + location.search)
const openTab = linkedTab ?? saved.viewTab
if (openTab) viewTabs.select(openTab)
if (saved.detailTab) detailTabs.select(saved.detailTab)
// The right panel: hidden until something is selected or its button is pressed.
const detailsPanel = createDetailsPanel(
  workspace,
  document.querySelector('#details-toggle'),
  detailTabs,
)

loadData()
  .then((data) => {
    const state = createState({
      trait: TRAITS[saved.trait] ? saved.trait : 'handWingIndex', // chosen in the sidebar
      filters: saved.filters ?? {}, // "Species shown" filters, e.g. { migration: 3 } (see data/filters.js)
      // id of the species shown in Details › Species
      selectedSpecies: data.species[saved.selectedSpecies] ? saved.selectedSpecies : null,
      // Species in the comparison, up to MAX_COMPARED: [{ id, slot }]. The slot (0, 1, 2) is the
      // species' colour; it keeps it until removed.
      compared: (saved.compared ?? []).filter((c) => data.species[c.id]).slice(0, MAX_COMPARED),
      compareLayout: savedLayout(), // 'expanded' or 'grid' (sidebar › Layout)
      // id of the map cell clicked in the Map view
      selectedCell: data.cells[saved.selectedCell] ? saved.selectedCell : null,
    })

    // Selecting a species (search preview, comparison list, cell list or a dot in Groups) also
    // opens the panel on the Species tab.
    function selectSpecies(id) {
      state.set({ selectedSpecies: id })
      detailsPanel.show('species')
    }

    function deselectSpecies() {
      state.set({ selectedSpecies: null })
    }

    // The comparison: add (if not there yet and not full) and remove species.
    function addToComparison(id) {
      const compared = state.get().compared
      if (compared.some((c) => c.id === id) || compared.length >= MAX_COMPARED) return
      const used = compared.map((c) => c.slot)
      const slot = [0, 1, 2].find((k) => !used.includes(k)) // first free colour
      state.set({ compared: [...compared, { id, slot }] })
    }
    function removeFromComparison(id) {
      state.set({ compared: state.get().compared.filter((c) => c.id !== id) })
    }

    // Clicking a group in Groups sets that filter, or removes it if it was already set.
    function toggleFilter(field, value) {
      const filters = state.get().filters
      state.set({ filters: { ...filters, [field]: filters[field] === value ? null : value } })
    }

    // Under the filters (Species shown): how many species pass them. And on the Compare tab,
    // the number of compared species.
    const filterCount = document.querySelector('#filter-count')
    const counts = {
      update(newState) {
        const total = data.species.length
        const shown = data.species.filter((s) => matchesFilters(s, newState.filters)).length
        const n = (x) => x.toLocaleString('en-GB')
        filterCount.textContent =
          shown === total ? `All ${n(total)} species` : `${n(shown)} of ${n(total)} species`
        document.querySelector('#compare-badge').textContent = newState.compared.length
      },
    }

    // Sidebar: trait menu and species search.
    const traitSelect = document.querySelector('#trait-select')
    for (const key of Object.keys(TRAITS)) traitSelect.add(new Option(traitLabel(key), key))
    traitSelect.value = state.get().trait
    traitSelect.addEventListener('change', () => state.set({ trait: traitSelect.value }))

    // "?" of the Trait menu: what the chosen trait measures, and the others folded below.
    document
      .querySelector('#trait-head')
      .insertAdjacentHTML('beforeend', helpButton('trait-help', 'About the traits', ''))
    const traitHelpBox = document.querySelector('#trait-help')
    const definition = (key) => `<p><strong>${TRAITS[key].label}:</strong> ${TRAITS[key].help}</p>`
    let helpTrait = null
    const traitHelp = {
      update({ trait }) {
        if (trait === helpTrait) return
        helpTrait = trait
        const others = Object.keys(TRAITS).filter((key) => key !== trait)
        traitHelpBox.innerHTML = `${definition(trait)}
          <details>
            <summary>The other traits (${others.length})</summary>
            ${others.map(definition).join('')}
          </details>
          <p class="source">Species averages; definitions from the AVONET dataset.</p>`
      },
    }

    const filters = createFilters(
      document.querySelector('#filters'),
      document.querySelector('#clear-filters'),
      data,
      state,
    )

    createSearch(document.querySelector('#search'), data.species, {
      onPreview: (species) => selectSpecies(species.id),
      // Adding also selects the species, but does not open a hidden panel.
      onAdd: (species) => {
        state.set({ selectedSpecies: species.id })
        detailTabs.select('species')
        addToComparison(species.id)
      },
    })
    const comparisonList = createComparisonList(
      document.querySelector('#comparison-list'),
      document.querySelector('#compared-count'),
      data,
      { onShow: selectSpecies, onRemove: removeFromComparison },
    )

    // Views and detail panels. Those with an update() are redrawn when the state changes.
    const map = mapView.create(document.querySelector('#map-view'), data, state)
    const compare = compareView.create(document.querySelector('#compare-view'), data)
    const cellPanel = createCellPanel(document.querySelector('#cell-panel'), data, state, {
      selectSpecies,
    })
    const groups = groupView.create(document.querySelector('#group-view'), data, state, {
      selectSpecies,
      deselectSpecies,
      toggleFilter,
    })
    const speciesPanel = createSpeciesPanel(document.querySelector('#species-panel'), data, {
      onAdd: addToComparison,
    })

    // Show/hide the sidebar (shown by default).
    const sidebarToggle = document.querySelector('#sidebar-toggle')
    sidebarToggle.addEventListener('click', () => {
      const hidden = workspace.classList.toggle('sidebar-hidden')
      sidebarToggle.setAttribute('aria-expanded', !hidden)
      const label = `${hidden ? 'Show' : 'Hide'} sidebar`
      sidebarToggle.setAttribute('aria-label', label)
      sidebarToggle.title = label
    })

    // Esc clears the selected cell, unless a menu or text field is being used or a help popover
    // is open (Esc closes that first). Capture phase: runs before the popovers close themselves.
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return
        const { selectedCell, selectedSpecies } = state.get()
        // In Groups, Esc first deselects the circled species; otherwise it clears the cell.
        const deselect = workspace.dataset.tab === 'groups' && selectedSpecies !== null
        if (!deselect && selectedCell == null) return
        if (e.target.closest?.('input, select, textarea')) return
        if (document.querySelector('.popover:not([hidden])')) return
        if (deselect) deselectSpecies()
        else state.set({ selectedCell: null })
      },
      true,
    )

    // Sidebar › Layout (Compare tab): Expanded or Grid.
    const layoutHint = document.querySelector('#layout-hint')
    const layoutButtons = document.querySelectorAll('#compare-layout button')
    for (const button of layoutButtons) {
      button.addEventListener('click', () => state.set({ compareLayout: button.dataset.layout }))
    }
    const layoutSwitch = {
      update(newState) {
        for (const button of layoutButtons) {
          button.setAttribute('aria-pressed', button.dataset.layout === newState.compareLayout)
        }
        layoutHint.textContent =
          newState.compareLayout === 'grid'
            ? 'Star plot and map side by side, table below.'
            : 'One row each: map, star plot, table.'
        saveLayout(newState.compareLayout)
      },
    }

    // Clicking a cell on the map opens the panel on the Cell tab (also after opening a species
    // from the list of the previous cell). Other state changes leave the open tab alone.
    let shownCell = state.get().selectedCell
    const cellTab = {
      update({ selectedCell }) {
        if (selectedCell !== shownCell && selectedCell != null) detailsPanel.show('cell')
        shownCell = selectedCell
      },
    }

    // Save the choices on every change, for a page refresh.
    const remember = {
      update({ trait, filters, selectedSpecies, compared, selectedCell }) {
        save({ trait, filters, selectedSpecies, compared, selectedCell })
      },
    }

    const parts = [
      traitHelp,
      filters,
      counts,
      comparisonList,
      layoutSwitch,
      groups,
      compare,
      speciesPanel,
      map,
      cellPanel,
      cellTab,
      detailsPanel,
      remember,
    ]
    for (const part of parts) {
      state.subscribe(part.update)
      part.update(state.get())
    }

    // The photos load in the background: show the one of the selected species once they are in.
    data.photosLoaded.then(() => speciesPanel.update(state.get()))
  })
  .catch((err) => {
    console.error(err)
    document.querySelector('#map-view').innerHTML =
      `<p class="note">Could not load the data: ${err.message}</p>`
  })

// The Compare layout is remembered in this browser (localStorage). Reading or writing it can fail
// (e.g. private windows), so the page then simply uses the default.
function savedLayout() {
  try {
    return localStorage.getItem('avonet-compare-layout') === 'grid' ? 'grid' : 'expanded'
  } catch {
    return 'expanded'
  }
}

function saveLayout(layout) {
  try {
    localStorage.setItem('avonet-compare-layout', layout)
  } catch {
    // ignore: the layout is just not remembered
  }
}
