// Details › Cell: stats and histogram of the clicked map cell (or of the whole dataset when no
// cell is selected).
import { drawHistogram } from '../components/histogram.js'
import { getDerived, meanOf } from '../data/aggregate.js'
import { fmt, traitByKey } from '../utils/format.js'

// The species are listed (the first LIST_MAX by trait value) when the range holds that many or
// fewer, or when no bar can be drilled into any more: the list could not get any shorter.
const LIST_MAX = 25

/**
 * @param {HTMLElement} container
 * @param {Object} data
 * @param {ReturnType<typeof import('../state.js').createState>} state
 */
export function createCellPanel(container, data, state) {
  // The histogram drills down: each click on a bar adds its range to the trail, and the last
  // range is the one the axis is zoomed to. Only this panel uses the trail, so it is kept here,
  // not in the shared state. It starts again whenever the values shown change (another cell,
  // other filters or another trait): `trailKey` remembers which values it belongs to.
  let trail = /** @type {{range: [number, number], inclusiveEnd: boolean}[]} */ ([])
  let trailKey = ''
  let current = null // the last state received, to redraw after a click on the histogram

  container.addEventListener('click', (e) => {
    const crumb = e.target.closest('button[data-crumb]')
    if (!crumb) return
    trail = trail.slice(0, Number(crumb.dataset.crumb))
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
      ? `<p class="eyebrow">Cell ${cell.worldId}</p>
         <h2>${cell.countries.length ? cell.countries.slice(0, 3).join(', ') : 'Open land'}</h2>
         <button type="button" class="ghost" id="clear-cell">Back to whole dataset</button>`
      : `<p class="eyebrow">Whole dataset</p><h2>All species</h2>`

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
        Click a bar to zoom into its range.</p>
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
    if (inRange.length === 0) {
      listEl.innerHTML = `<p class="note">No species.</p>`
    } else if (inRange.length <= LIST_MAX || !canDrill) {
      const top = [...inRange].sort((a, b) => b[s.trait] - a[s.trait]).slice(0, LIST_MAX)
      const more = inRange.length - top.length
      listEl.innerHTML = `<p class="chart-label">${
        more > 0 ? `First ${top.length} of ${inRange.length.toLocaleString('en-GB')}` : `${top.length}`
      } species, by ${trait.short} (highest first)</p>
        <ul class="sp-list">${top
          .map((sp) => `<li><i>${sp.name}</i><span class="sp-val">${fmt(sp[s.trait])}</span></li>`)
          .join('')}</ul>`
    } else {
      listEl.innerHTML = `<p class="note">Zoom in to ${LIST_MAX} species or fewer to list them.</p>`
    }
  }

  return { update }
}
