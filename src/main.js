// Entry point of the explorer (explore.html). The CSS is linked in the HTML <head>.
// For now it only loads the data and reports what was loaded; the views come next.
import { loadData } from './data/load.js'

const status = document.querySelector('#status')
const started = performance.now()

loadData()
  .then((data) => {
    const ms = Math.round(performance.now() - started)
    const n = (x) => x.toLocaleString('en-GB')
    status.textContent =
      `Loaded ${n(data.species.length)} species and ${n(data.cells.length)} cells ` +
      `in ${n(ms)} ms.`

    // Quick check in the browser console that both directions agree.
    const apus = data.species.find((s) => s.name === 'Apus apus')
    const firstCell = data.cells[apus.cells[0]]
    console.log(
      `Apus apus: ${apus.cells.length} cells; its first cell (${firstCell.countries.join(', ')}) ` +
        `has ${firstCell.species.length} species, including Apus apus: ` +
        `${firstCell.species.includes(apus.id)}`,
    )
    console.log(data)
  })
  .catch((err) => {
    console.error(err)
    status.textContent = `Could not load the data: ${err.message}`
  })
