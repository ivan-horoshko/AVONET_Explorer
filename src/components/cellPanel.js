// Right panel: "Cell" tab (stats + histogram of the whole dataset or of the clicked cell) and
// "Species" tab (list of the species behind it, with a button to add them to the comparison).
import { getDerived, meanOf } from '../data/aggregate.js'
import { MAX_COMPARED } from '../state.js'
import { fmt, traitByKey } from '../utils/format.js'
import { drawHistogram } from './histogram.js'

const LIST_LIMIT = 300

/**
 * @param {HTMLElement} container
 * @param {Object} data
 * @param {ReturnType<typeof import('../state.js').createState>} state
 */
export function create(container, data, state) {
  let tab = 'cell'
  container.innerHTML = `
    <div class="tabs small" role="tablist">
      <button role="tab" data-tab="cell" aria-selected="true">Cell</button>
      <button role="tab" data-tab="species" aria-selected="false">Species</button>
    </div>
    <div class="panel-body" id="panel-cell"></div>
    <div class="panel-body" id="panel-species" hidden></div>`
  const cellEl = container.querySelector('#panel-cell')
  const speciesEl = container.querySelector('#panel-species')
  const tabButtons = container.querySelectorAll('[role=tab]')

  tabButtons.forEach((b) =>
    b.addEventListener('click', () => {
      tab = b.dataset.tab
      cellEl.hidden = tab !== 'cell'
      speciesEl.hidden = tab !== 'species'
      tabButtons.forEach((x) => x.setAttribute('aria-selected', String(x === b)))
    }),
  )

  // Event delegation for the "compare" buttons in the species list.
  speciesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-id]')
    if (!btn) return
    const id = Number(btn.dataset.id)
    const cur = state.get().selectedSpecies
    if (cur.includes(id)) state.set({ selectedSpecies: cur.filter((x) => x !== id) })
    else if (cur.length < MAX_COMPARED) state.set({ selectedSpecies: [...cur, id] })
  })

  return {
    /** @param {import('../state.js').AppState} s */
    update(s) {
      const trait = traitByKey(s.trait)
      const d = getDerived(data, s)
      const cell = s.selectedCell == null ? null : data.cells[s.selectedCell]

      // Species behind what is shown: the clicked cell's (filtered) or the whole dataset.
      const shown = cell
        ? Array.from(cell.species, (id) => data.species[id]).filter((sp) => d.included[sp.id])
        : d.species
      const values = shown.map((sp) => sp[s.trait])

      const heading = cell
        ? `<p class="eyebrow">Cell ${cell.worldId}</p>
           <h2>${cell.countries.length ? cell.countries.slice(0, 3).join(', ') : 'Open land'}</h2>
           <button type="button" class="ghost" id="clear-cell">Back to whole dataset</button>`
        : `<p class="eyebrow">Whole dataset</p><h2>All species</h2>`

      cellEl.innerHTML = `
        ${heading}
        <dl class="stats">
          <div><dt>Species</dt><dd>${shown.length.toLocaleString('en-GB')}</dd></div>
          <div><dt>Mean ${trait.short}</dt><dd>${fmt(meanOf(shown, s.trait))}</dd></div>
          ${cell ? `<div><dt>Dataset mean</dt><dd class="muted">${fmt(d.overallMean)}</dd></div>` : ''}
        </dl>
        <p class="chart-label">${s.histRange ? `Range ${fmt(s.histRange[0])} – ${fmt(s.histRange[1])}` : 'Full range'}
          ${s.histRange ? '<button type="button" class="ghost" id="clear-range">Clear</button>' : ''}</p>
        <div id="hist"></div>
        <p class="note">Bars show % of ${cell ? 'the species in this cell (outline: all species)' : 'all species'}.
          Click a bar to highlight cells in that range on the map.</p>`

      cellEl
        .querySelector('#clear-cell')
        ?.addEventListener('click', () => state.set({ selectedCell: null }))
      cellEl
        .querySelector('#clear-range')
        ?.addEventListener('click', () => state.set({ histRange: null }))
      drawHistogram(cellEl.querySelector('#hist'), {
        values,
        baseValues: cell ? d.species.map((sp) => sp[s.trait]) : undefined,
        trait,
        range: s.histRange,
        onPick: (range) => state.set({ histRange: range }),
      })

      // Species tab.
      const sorted = [...shown].sort((a, b) => a.name.localeCompare(b.name))
      const rows = sorted
        .slice(0, LIST_LIMIT)
        .map((sp) => {
          const on = s.selectedSpecies.includes(sp.id)
          return `<li><span class="sp-name"><i>${sp.name}</i></span>
            <span class="sp-val">${fmt(sp[s.trait])}</span>
            <button type="button" class="ghost" data-id="${sp.id}" aria-pressed="${on}"
              ${!on && s.selectedSpecies.length >= MAX_COMPARED ? 'disabled' : ''}>${on ? 'Remove' : 'Compare'}</button></li>`
        })
        .join('')
      speciesEl.innerHTML = `
        <p class="note">${shown.length.toLocaleString('en-GB')} species${cell ? ' in this cell' : ''}
          (${trait.short} shown)${shown.length > LIST_LIMIT ? `, first ${LIST_LIMIT} listed. Click a map cell to narrow down.` : '.'}</p>
        <ul class="sp-list">${rows}</ul>`
    },
  }
}
