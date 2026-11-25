// Details › Cell: stats and histogram of the clicked map cell (or of the whole dataset when no
// cell is selected).
import { drawHistogram } from '../components/histogram.js'
import { getDerived, meanOf } from '../data/aggregate.js'
import { fmt, traitByKey } from '../utils/format.js'

/** Centre of a 1° cell, e.g. "12.5° N, 45.5° E". */
function cellCoords(cell) {
  const lat = (cell.south + cell.north) / 2
  const lon = cell.west + 0.5
  const f = (v, pos, neg) => `${Math.abs(v).toLocaleString('en-GB', { maximumFractionDigits: 1 })}° ${v >= 0 ? pos : neg}`
  return `${f(lat, 'N', 'S')}, ${f(lon, 'E', 'W')}`
}

/**
 * @param {HTMLElement} container
 * @param {Object} data
 * @param {ReturnType<typeof import('../state.js').createState>} state
 */
export function createCellPanel(container, data, state, { selectSpecies }) {
  // The histogram drills down: each click on a bar adds its range to the trail, and the last
  // range is the one the axis is zoomed to. Only this panel uses the trail, so it is kept here,
  // not in the shared state. It starts again whenever the values shown change (another cell,
  // other filters or another trait): `trailKey` remembers which values it belongs to.
  let trail = /** @type {{range: [number, number], inclusiveEnd: boolean}[]} */ ([])
  let trailKey = ''
  // A bar that cannot be drilled into any further is selected instead: its species are listed.
  let bin = /** @type {{range: [number, number], inclusiveEnd: boolean}|null} */ (null)
  let sortDesc = false // order of the species list of a selected bar: A–Z or Z–A
  let drawnWidth = 0 // width of the panel at the last render
  let current = null // the last state received, to redraw after a click on the histogram

  container.addEventListener('click', (e) => {
    // A species in the list: open it in the Species tab.
    const link = e.target.closest('button[data-species]')
    if (link) {
      selectSpecies(Number(link.dataset.species))
      return
    }
    const crumb = e.target.closest('button[data-crumb]')
    if (!crumb) return
    trail = trail.slice(0, Number(crumb.dataset.crumb))
    bin = null
    render(current)
  })

  /** Breadcrumbs: "Full range › 25.0–30.0 › 29.5–30.0"; all but the last are links. */
  function crumbs(path) {
    const labels = ['Full range', ...path.map(({ range: [a, b] }) => `${fmt(a)}–${fmt(b)}`)]
    return labels
      .map((text, i) =>
        i === labels.length - 1
          ? `<span aria-current="true">${text}</span>`
          : `<button type="button" class="link-button" data-crumb="${i}">${text}</button>`,
      )
      .join(' <span class="sep">›</span> ')
  }

  /** @param {import('../state.js').AppState} s */
  function update(s) {
    current = s
    const key = JSON.stringify([s.trait, s.filters, s.selectedCell])
    if (key !== trailKey) {
      trailKey = key
      trail = []
      bin = null
    }
    render(s)
  }

  /** @param {import('../state.js').AppState} s */
  function render(s) {
    const trait = traitByKey(s.trait)
    const d = getDerived(data, s)
    const cell = s.selectedCell == null ? null : data.cells[s.selectedCell]

    // Species behind what is shown: the clicked cell's (filtered) or the whole dataset.
    const shown = cell
      ? Array.from(cell.species, (id) => data.species[id]).filter((sp) => d.included[sp.id])
      : d.species
    const values = shown.map((sp) => sp[s.trait])

    const heading = cell
      ? `<p class="eyebrow crumbs-eyebrow">
           <button type="button" class="link-button" id="clear-cell" title="Back to the whole dataset (Esc)">All species</button>
           <span class="sep">›</span> ${cellCoords(cell)}</p>
         <h2>${cell.countries.length ? cell.countries.slice(0, 3).join(', ') : 'Open land'}</h2>`
      : `<p class="eyebrow">Whole dataset</p><h2>All species</h2>`

    drawnWidth = container.clientWidth
    container.innerHTML = `<div class="panel-body">
      ${heading}
      <dl class="stats">
        <div><dt>Species</dt><dd>${shown.length.toLocaleString('en-GB')}</dd></div>
        <div><dt>Mean ${trait.short}</dt><dd>${fmt(meanOf(shown, s.trait))}</dd></div>
        ${cell ? `<div><dt>Dataset mean</dt><dd class="muted">${fmt(d.overallMean)}</dd></div>` : ''}
      </dl>
      <p class="chart-label crumbs">${crumbs(trail)}</p>
      <div id="hist"></div>
      <p class="note">Bars show % of ${cell ? 'the species in this cell' : 'all species'}.
        Click a bar to zoom into its range; once the bars are 0.1 wide, to list its species.</p>
      <div id="species-list"></div>
    </div>`

    container
      .querySelector('#clear-cell')
      ?.addEventListener('click', () => state.set({ selectedCell: null }))
    const step = trail.length ? trail[trail.length - 1] : null
    const { canDrill } = drawHistogram(container.querySelector('#hist'), {
      values,
      trait,
      range: step ? step.range : null,
      inclusiveEnd: step ? step.inclusiveEnd : true,
      onPick: (range, inclusiveEnd) => {
        trail = [...trail, { range, inclusiveEnd }]
        bin = null
        render(s)
      },
      selected: bin ? bin.range : null,
      onSelect: (range, inclusiveEnd) => {
        // Clicking the selected bar again clears the selection.
        const same = bin && bin.range[0] === range[0] && bin.range[1] === range[1]
        bin = same ? null : { range, inclusiveEnd }
        render(s)
      },
    })

    // Species list: those inside the range the histogram is zoomed to.
    // The same values as the bars: the upper end is left out unless the range includes it.
    const [lo, hi] = step ? step.range : [-Infinity, Infinity]
    const inclusive = step ? step.inclusiveEnd : true
    const inRange = shown.filter(
      (sp) => sp[s.trait] >= lo && (inclusive ? sp[s.trait] <= hi : sp[s.trait] < hi),
    )
    const listEl = container.querySelector('#species-list')
    if (bin) {
      // The species of the selected bar, in alphabetical order.
      const [a, b] = bin.range
      // Values are measured to 0.1, so a 0.1-wide bar holds one value (a), or two (a and b)
      // when it is the last bar of the chart and so includes its upper end.
      const narrow = !trait.log && b - a <= 0.1 + 1e-9
      const what = !narrow
        ? `in ${fmt(a)}–${fmt(b)}`
        : bin.inclusiveEnd
          ? `with values ${fmt(a)} and ${fmt(b)}`
          : `with value ${fmt(a)}`
      const inBin = inRange
        .filter((sp) => sp[s.trait] >= a - 1e-9 && (bin.inclusiveEnd ? sp[s.trait] <= b + 1e-9 : sp[s.trait] < b - 1e-9))
        .sort((x, y) => (sortDesc ? y.name.localeCompare(x.name) : x.name.localeCompare(y.name)))
      listEl.innerHTML = `<div class="list-head">
          <p class="chart-label">${inBin.length.toLocaleString('en-GB')} species ${what}</p>
          <button type="button" class="ghost small" id="sort-btn"
            aria-label="Sort order, now ${sortDesc ? 'Z to A' : 'A to Z'}">${sortDesc ? 'Z–A ↑' : 'A–Z ↓'}</button>
        </div>
        <ul class="sp-list">${inBin.map((sp) => `<li><button type="button" class="link-button sp-link" data-species="${sp.id}"
            title="Show ${sp.name} in the Species tab"><i>${sp.name}</i></button><span aria-hidden="true">→</span></li>`).join('')}</ul>`
      listEl.querySelector('#sort-btn').addEventListener('click', () => {
        sortDesc = !sortDesc
        render(s)
      })
    } else {
      // No list until a bar is selected.
      listEl.innerHTML = canDrill
        ? ''
        : `<p class="note">Click a bar to list its species.</p>`
    }
  }

  // The histogram is drawn at the width of its container. A collapsed (hidden) panel has no
  // width, so draw again when the panel gets one, or changes it (window, sidebar).
  // `drawnWidth` is the width every render drew at (0 while collapsed), see render().
  new ResizeObserver(() => {
    const w = container.clientWidth
    if (current && w && w !== drawnWidth) render(current)
  }).observe(container)

  return { update }
}
