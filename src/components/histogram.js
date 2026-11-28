// Histogram of a trait as % of species. Clicking a bar drills into that bar's range: the axis
// then zooms to it (the caller keeps the trail of ranges).
import { axisBottom, axisLeft, bin, extent, max, scaleLinear, select, tickStep } from 'd3'
import { fmt } from '../utils/format.js'
import { hideTooltip, moveTooltip, showTooltip } from './tooltip.js'

const DEFAULT_W = 380 // used when the container has no width yet (e.g. a hidden tab)
const H = 250
const M = { top: 8, right: 10, bottom: 42, left: 34 }
const BINS = 10
// AVONET records measurements to 0.1, so a bar narrower than 0.1 only covers one possible value:
// the bars would be thin slices with gaps between them. Linear axes therefore use bins that are
// a multiple of 0.1 wide (in tenths: edges at ..., 23.0, 23.1, 23.2, ...).
const TENTHS = 10
const MAX_LIMIT_LABELS = 8 // more bars than this and the labels would not fit

/**
 * @param {HTMLElement} container
 * @param {Object} opts
 * @param {number[]} opts.values      Trait values of the species shown.
 * @param {{label: string, log?: boolean}} opts.trait
 * @param {[number, number]|null} opts.range  Range to zoom the axis to (trait units); null = all.
 * @param {boolean} [opts.inclusiveEnd]  Does `range` include its upper end? Bars are [x0, x1) except
 *   the last one, so a range taken from a bar excludes its upper end unless it is the last bar.
 * @param {(range: [number, number], inclusiveEnd: boolean) => void} opts.onPick
 *   Called with the range of a clicked bar.
 * @param {[number, number]|null} [opts.selected]  Range of the bar to highlight (a bar that cannot be
 *   drilled into is selected instead).
 * @param {(range: [number, number], inclusiveEnd: boolean) => void} [opts.onSelect]
 *   Called with the range of a clicked bar that cannot be drilled into.
 * @returns {{canDrill: boolean}} canDrill: false when no bar can be drilled into any more.
 */
export function drawHistogram(
  container,
  { values, trait, range, inclusiveEnd = true, onPick, selected = null, onSelect },
) {
  hideTooltip() // the bars are drawn again: the one under the mouse may be gone
  // Draw at the real width of the container (1 unit = 1 px), so the text keeps its size.
  const W = Math.max(240, container.clientWidth || DEFAULT_W)
  const tx = trait.log ? Math.log10 : (v) => v
  const inv = trait.log ? (v) => 10 ** v : (v) => v
  const [lo, hi] = extent(values, tx)

  // Full view: the extent of the data, rounded. Drilled view: exactly the picked range.
  let domain = range ? [tx(range[0]), tx(range[1])] : [lo ?? 0, hi ?? 1]
  // One species, or all values equal: the extent has no width, so no bar would be visible.
  // Use the tenth that holds the value (or a little margin around it on a log axis).
  const flat = !range && lo !== undefined && lo === hi
  if (flat) {
    const start = trait.log ? lo - 0.05 : Math.floor(lo * TENTHS + 1e-9) / TENTHS
    domain = [start, trait.log ? hi + 0.05 : start + 1 / TENTHS]
  }
  const x = scaleLinear().domain(domain).range([M.left, W - M.right])
  if (!range && !flat) x.nice(BINS)
  const [d0, d1] = x.domain()
  let thresholds = x.ticks(BINS)
  const tenths = !trait.log && (d1 - d0) / BINS < 1 / TENTHS
  if (tenths) {
    thresholds = []
    for (let k = Math.ceil(d0 * TENTHS - 1e-9); k <= Math.floor(d1 * TENTHS + 1e-9); k++)
      thresholds.push(k / TENTHS)
  }
  // Only the thresholds inside the domain: one on its edge would make an empty zero-width bin.
  const binner = bin()
    .domain([d0, d1])
    .thresholds(thresholds.filter((t) => t > d0 + 1e-9 && t < d1 - 1e-9))
  // d3 puts a value equal to the upper end of the domain in the last bar; a range that excludes
  // its upper end (see inclusiveEnd) must not count it.
  const inDomain = (v) => inclusiveEnd || v < d1 - 1e-9
  const bins = binner(values.map(tx).filter(inDomain))

  // A bar can be drilled into only if that really narrows the view: its range must be smaller
  // than the current one and still look different at the precision shown (fmt).
  // Bars 0.1 wide (or narrower) are the finest level: they are selected, not drilled into.
  const drillable = (b) =>
    b.x1 - b.x0 < d1 - d0 - 1e-9 &&
    fmt(inv(b.x0)) !== fmt(inv(b.x1)) &&
    (trait.log || b.x1 - b.x0 > 1 / TENTHS + 1e-9)

  // fmt() rounds values of 100 and more to whole numbers, which would give the ticks of a
  // narrow range the same label (250, 250, 250, 251, ...). On the axis and in the tooltips the
  // decimals therefore follow the step between the labels.
  const labelAt = (v, step) =>
    trait.log
      ? fmt(inv(v))
      : v.toLocaleString('en-GB', {
          maximumFractionDigits: Math.min(3, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))),
        })
  const pct = (b, total) => (total ? (100 * b.length) / total : 0)
  const top = Math.max(max(bins, (b) => pct(b, values.length)) ?? 0, 1)
  const y = scaleLinear()
    .domain([0, top])
    .nice()
    .range([H - M.bottom, M.top])

  const svg = select(container)
    .selectAll('svg')
    .data([0])
    .join('svg')
    .attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img')
    .attr('aria-label', `Histogram of ${trait.label}`)
  svg.selectAll('*').remove()

  svg
    .append('g')
    .attr('class', 'axis grid')
    .attr('transform', `translate(${M.left},0)`)
    .call(
      axisLeft(y)
        .ticks(5)
        .tickFormat((d) => `${d}%`)
        .tickSize(-(W - M.left - M.right)),
    )
    .call((g) => g.select('.domain').remove())

  // With few 0.1 bars the axis is labelled at the limits of the bars (16.4, 16.5, 16.6 for two
  // bars), so each bar can be read as the interval between two labels.
  const limits = tenths && bins.length <= MAX_LIMIT_LABELS ? [...bins.map((b) => b.x0), d1] : null

  svg
    .append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${H - M.bottom})`)
    .call(
      axisBottom(x)
        .ticks(5)
        .tickValues(limits)
        .tickFormat((d) => labelAt(d, tenths && limits ? 1 / TENTHS : tickStep(d0, d1, 5))),
    )

  svg
    .append('text')
    .attr('class', 'axis-title')
    .attr('x', (M.left + W - M.right) / 2)
    .attr('y', H - 6)
    .attr('text-anchor', 'middle')
    .text(trait.label)

  /** Tooltip of a bar: its range, how many species it holds and what a click does. */
  const barTip = (b) => {
    const step = b.x1 - b.x0
    return `<strong>${labelAt(b.x0, step)} – ${labelAt(b.x1, step)}</strong>
      <br>${b.length.toLocaleString('en-GB')} species (${pct(b, values.length).toFixed(1)}%)${
        drillable(b) ? '<br><em>Click to zoom into this range</em>' : '<br><em>Click to list its species</em>'
      }`
  }

  const isSelected = (b) =>
    selected !== null &&
    Math.abs(tx(selected[0]) - b.x0) < 1e-9 &&
    Math.abs(tx(selected[1]) - b.x1) < 1e-9
  // Bars are separated by a small gap, except while one is selected: the outlines of the others
  // then touch, so together they read as one continuous silhouette, not as separate strips.
  const gap = selected === null ? 1 : 0
  const barX = (b) => x(b.x0) + gap
  const barW = (b) => Math.max(0, x(b.x1) - x(b.x0) - 2 * gap)

  // With a bar selected, the others lose their fill and get a black outline with a white
  // halo (drawn first, underneath); the selected bar stays filled.
  if (selected !== null) {
    svg
      .append('g')
      .attr('pointer-events', 'none')
      .selectAll('rect')
      .data(bins.filter((b) => !isSelected(b)))
      .join('rect')
      .attr('class', 'bar-halo')
      .attr('x', barX)
      .attr('width', barW)
      .attr('y', (b) => y(pct(b, values.length)))
      .attr('height', (b) => y(0) - y(pct(b, values.length)))
  }

  // One group per bar: the visible bar, and over it an invisible column as tall as the chart
  // that catches the mouse, so a bar of a few pixels is as easy to hover and click as a tall
  // one. Empty bars get no column (there is nothing to zoom into or list).
  const groups = svg.append('g').selectAll('g').data(bins).join('g').attr('class', 'bin')
  groups
    .append('rect')
    .attr('class', (b) => (selected === null ? 'bar' : isSelected(b) ? 'bar selected' : 'bar dim'))
    .attr('x', barX)
    .attr('width', barW)
    .attr('y', (b) => y(pct(b, values.length)))
    .attr('height', (b) => y(0) - y(pct(b, values.length)))
  groups
    .filter((b) => b.length > 0)
    .append('rect')
    .attr('class', 'bar-hit')
    .attr('x', (b) => x(b.x0))
    .attr('width', (b) => Math.max(0, x(b.x1) - x(b.x0)))
    .attr('y', M.top)
    .attr('height', H - M.bottom - M.top)
    .on('click', (_, b) => {
      // The upper end of a bar belongs to the next bar, except for the last bar of the chart.
      const last = b === bins[bins.length - 1]
      const r = [inv(b.x0), inv(b.x1)]
      if (drillable(b)) onPick(r, last && inclusiveEnd)
      else onSelect?.(r, last && inclusiveEnd)
    })
    .on('mouseenter', (event, b) => showTooltip(event, barTip(b)))
    .on('mousemove', (event) => moveTooltip(event))
    .on('mouseleave', hideTooltip)

  return { canDrill: bins.some(drillable) }
}
