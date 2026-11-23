// Entry point of the explorer (explore.html): sets up the tabs, loads the data, then creates
// every part of the page and connects them through the shared state.
import { loadData } from './data/load.js'
import { createState } from './state.js'
import { createTabs } from './components/tabs.js'
import { createSearch } from './components/search.js'
import { createCellPanel } from './panels/cellPanel.js'
import { createSpeciesPanel } from './panels/speciesPanel.js'
import * as mapView from './views/mapView.js'
import * as groupView from './views/groupView.js'
import * as compareView from './views/compareView.js'

const status = document.querySelector('#status')

// The tabs work even while the data is loading.
createTabs(document.querySelector('#view-tabs'))
const detailTabs = createTabs(document.querySelector('#detail-tabs'))

loadData()
  .then((data) => {
    status.textContent = `${data.species.length.toLocaleString('en-GB')} species`

    const state = createState({ selectedSpecies: null }) // id of the species shown on the right

    mapView.create(document.querySelector('#map-view'), data)
    groupView.create(document.querySelector('#group-view'), data)
    compareView.create(document.querySelector('#compare-view'), data)
    createCellPanel(document.querySelector('#cell-panel'))

    const speciesPanel = createSpeciesPanel(document.querySelector('#species-panel'), data)
    state.subscribe(speciesPanel.update)
    speciesPanel.update(state.get())

    // Picking a species in the search selects it and opens the Species tab.
    createSearch(document.querySelector('#search'), data.species, (species) => {
      state.set({ selectedSpecies: species.id })
      detailTabs.select('species')
    })
  })
  .catch((err) => {
    console.error(err)
    status.textContent = `Could not load the data: ${err.message}`
  })
