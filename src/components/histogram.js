// Histogram of a trait as % of species. Clicking a bar picks that range.
import { axisBottom, axisLeft, bin, extent, max, scaleLinear, select } from 'd3'
import { fmt } from '../utils/format.js'

const W = 380
const H = 230
const M = { top: 10, right: 12, bottom: 40, left: 40 }
const BINS = 20

/**
 * @param {HTMLElement} container
 * @param {Object} opts
 * @param {number[]} opts.values      Trait values of the species shown.
 * @param {number[]} [opts.baseValues] Whole-dataset values, drawn as an outline for comparison.
 * @param {{label: string, log?: boolean}} opts.trait
 * @param {[number, number]|null} opts.range  Highlighted range (trait units).
 * @param {(range: [number, number]|null) => void} opts.onPick
 */
export function drawHistogram(container, { values, baseValues, trait, range, onPick }) {
  const tx = trait.log ? Math.log10 : (v) => v
  const inv = trait.log ? (v) => 10 ** v : (v) => v
  const ref = baseValues ?? values
  const [lo, hi] = extent(ref, tx)

  const x = scaleLinear()
    .domain([lo ?? 0, hi ?? 1])
    .nice(BINS)
    .range([M.left, W - M.right])
  const binner = bin().domain(x.domain()).thresholds(x.ticks(BINS))
  const bins = binner(values.map(tx))
  const baseBins = baseValues ? binner(baseValues.map(tx)) : null
  const pct = (b, total) => (total ? (100 * b.length) / total : 0)
  const top = Math.max(
    max(bins, (b) => pct(b, values.length)) ?? 0,
    baseBins ? (max(baseBins, (b) => pct(b, baseValues.length)) ?? 0) : 0,
    1,
  )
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

  svg
    .append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${H - M.bottom})`)
    .call(
      axisBottom(x)
        .ticks(5)
        .tickFormat((d) => fmt(inv(d))),
    )

  svg
    .append('text')
    .attr('class', 'axis-title')
    .attr('x', (M.left + W - M.right) / 2)
    .attr('y', H - 6)
    .attr('text-anchor', 'middle')
    .text(trait.label)

  const inRange = (b) => {
    if (!range) return true
    const mid = inv((b.x0 + b.x1) / 2)
    return mid >= range[0] && mid <= range[1]
  }
  const barX = (b) => x(b.x0) + 1
  const barW = (b) => Math.max(0, x(b.x1) - x(b.x0) - 2)

  svg
    .append('g')
    .selectAll('rect')
    .data(bins)
    .join('rect')
    .attr('class', (b) => (inRange(b) ? 'bar' : 'bar dim'))
    .attr('x', barX)
    .attr('width', barW)
    .attr('y', (b) => y(pct(b, values.length)))
    .attr('height', (b) => y(0) - y(pct(b, values.length)))
    .style('cursor', 'pointer')
    .on('click', (_, b) => {
      const r = /** @type {[number, number]} */ ([inv(b.x0), inv(b.x1)])
      onPick(range && range[0] === r[0] && range[1] === r[1] ? null : r)
    })
    .append('title')
    .text((b) => `${fmt(inv(b.x0))} – ${fmt(inv(b.x1))}: ${b.length} species`)

  if (baseBins) {
    // Whole-dataset distribution as an outline so a cell can be compared with it.
    svg
      .append('g')
      .attr('class', 'base')
      .selectAll('rect')
      .data(baseBins)
      .join('rect')
      .attr('x', barX)
      .attr('width', barW)
      .attr('y', (b) => y(pct(b, baseValues.length)))
      .attr('height', (b) => y(0) - y(pct(b, baseValues.length)))
      .attr('pointer-events', 'none')
  }
}
