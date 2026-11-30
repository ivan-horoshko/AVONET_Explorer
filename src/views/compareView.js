// View: compare up to 3 species (T3): a map of their ranges (see components/rangeMap.js), a star
// plot of their traits as percentiles among all species, and a table with the real values.
// Layout (sidebar): Expanded = map, star plot and table one per row; Grid = star plot and map side
// by side, table below.
import * as d3 from 'd3'
import { TRAITS, MIGRATION } from '../data/fields.js'
import { showTooltip, hideTooltip } from '../components/tooltip.js'
import { onResize } from '../components/resize.js'
import { createRangeMap } from '../components/rangeMap.js'
import { helpButton } from '../components/help.js'

// Colour of each slot. A compared species keeps its slot (colour) until it is removed.
// The colours are CSS variables (variables.css): `var(--a)` works in HTML/SVG; the canvas map
// reads the actual colour with getComputedStyle.
const SPECIES_COLOR_VARS = ['--a', '--b', '--ab']
export const SPECIES_COLORS = SPECIES_COLOR_VARS.map((name) => `var(${name})`)

// Traits on the star plot and in the table (one spoke each, clockwise from the top), with the
// short label used here. Units come from TRAITS (data/fields.js).
const COMPARED_TRAITS = {
  beakLengthCulmen: 'Beak length',
  beakDepth: 'Beak depth',
  beakWidth: 'Beak width',
  wingLength: 'Wing length',
  handWingIndex: 'Hand-wing index',
  tailLength: 'Tail length',
  tarsusLength: 'Tarsus length',
  mass: 'Body mass',
}
const TRAIT_KEYS = Object.keys(COMPARED_TRAITS)
const STAR = { cx: 180, cy: 172, radius: 112 } // centre and outer ring, in SVG units

export function create(container, data) {
  // Percentile of a value among all species: the share of species with a smaller or equal value.
  // The values of each trait are sorted once, so d3.bisectRight can find the position quickly.
  const sorted = {}
  for (const key of TRAIT_KEYS) {
    sorted[key] = data.species
      .map((s) => s[key])
      .filter((v) => v != null)
      .sort(d3.ascending)
  }
  const percentile = (key, value) =>
    value == null ? null : (d3.bisectRight(sorted[key], value) / sorted[key].length) * 100

  // The layout is built once; update() fills it. (Keeping the same canvas keeps its zoom.)
  container.innerHTML = `
    <div class="compare-host">
      <p class="note empty-note">No species in the comparison. Search for a species in the
        sidebar and press + to add it (up to three).</p>
      <h2 class="view-title compare-title"></h2>
      <div class="compare-views" data-layout="expanded">
        <section class="compare-ranges"></section>
        <section class="compare-star">
          <div class="section-head">
            <h3 class="subhead">Traits, as percentile among all species</h3>
            ${helpButton('star-help', 'About the star plot', starHelp(data.species.length))}
          </div>
          <svg class="star" viewBox="-64 0 452 340" role="img"
            aria-label="Star plot comparing the species"></svg>
        </section>
        <section class="compare-table">
          <div class="section-head">
            <h3 class="subhead">Values</h3>
            ${helpButton('values-help', 'About the values table', VALUES_HELP)}
          </div>
          <div class="table-wrap"></div>
        </section>
      </div>
    </div>`

  const emptyNote = container.querySelector('.empty-note')
  const views = container.querySelector('.compare-views')
  const title = container.querySelector('.compare-title')
  const rangeSection = container.querySelector('.compare-ranges')
  const rangeMap = createRangeMap(rangeSection, data, SPECIES_COLOR_VARS)

  // The map depends on its width: lay it out again when its section is resized (window resized,
  // tab shown, layout switched).
  onResize(rangeSection, () => rangeMap.resize())

  function update(state) {
    // The compared species with their colour slot, e.g. [{ species, slot: 0 }, …].
    const entries = state.compared.map(({ id, slot }) => ({ species: data.species[id], slot }))
    emptyNote.hidden = entries.length > 0
    views.hidden = entries.length === 0
    title.hidden = entries.length === 0
    title.innerHTML = `<span>Comparing</span> ${entries.map((e) => `<i>${e.species.name}</i>`).join(' · ')}`
    views.dataset.layout = state.compareLayout
    if (entries.length === 0) return

    container.querySelector('.table-wrap').innerHTML = valuesTable(entries, percentile)
    const star = d3.select(container).select('svg.star')
    star.selectAll('*').remove()
    drawStar(star, entries, percentile)
    rangeMap.update(entries)
  }

  return { update }
}

// Texts of the "?" buttons of the star plot and the table.
function starHelp(total) {
  return `<p>Each spoke is one trait. The distance of a point from the centre is the species'
    <b>percentile</b> for that trait among all ${total.toLocaleString('en-GB')} species: on the
    50th ring, half of all species have a smaller or equal value; at the edge (100th), none has
    a larger one.</p>
    <p>Percentiles put traits in different units (mm, g, an index) on one scale, so the shape
    shows whether a species is large or small <i>for a bird</i>. It does not show real sizes:
    the table below has those. Hover a point for its value.</p>`
}

const VALUES_HELP = `<p>The measured value of each trait (the average of the measured
  individuals, from AVONET), with in grey its percentile among all species. "–" means no
  value.</p>
  <p>The rows below compare the categories (family, diet, lifestyle, migration). In the Species
  tab, hover a category for its definition; that tab also says when a species' traits were
  estimated from a related species.</p>`

function drawStar(svg, entries, percentile) {
  const n = TRAIT_KEYS.length
  // Position of a percentile (0–100) on spoke i. Spoke 0 points up; the others go clockwise.
  function point(i, pct) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n
    const r = (STAR.radius * pct) / 100
    return [STAR.cx + Math.cos(angle) * r, STAR.cy + Math.sin(angle) * r]
  }

  // Background: rings at the 25th, 50th, 75th and 100th percentile, and one spoke per trait.
  for (const pct of [25, 50, 75, 100]) {
    svg
      .append('polygon')
      .attr('class', 'ring')
      .attr(
        'points',
        d3
          .range(n)
          .map((i) => point(i, pct))
          .join(' '),
      )
  }
  for (const pct of [50, 100]) {
    svg
      .append('text')
      .attr('class', 'ring-label')
      .attr('x', STAR.cx + 4)
      .attr('y', STAR.cy - (STAR.radius * pct) / 100 - 3)
      .text(`${pct}th`)
  }
  TRAIT_KEYS.forEach((key, i) => {
    const [x, y] = point(i, 100)
    svg
      .append('line')
      .attr('class', 'spoke')
      .attr('x1', STAR.cx)
      .attr('y1', STAR.cy)
      .attr('x2', x)
      .attr('y2', y)
    // Labels on the right start at the point, on the left end at it, at the top/bottom centre.
    const [lx, ly] = point(i, 122)
    const side = Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / n)
    svg
      .append('text')
      .attr('class', 'spoke-label')
      .attr('x', lx)
      .attr('y', ly)
      .attr('dy', '0.35em')
      .attr('text-anchor', Math.abs(side) < 0.2 ? 'middle' : side > 0 ? 'start' : 'end')
      .text(COMPARED_TRAITS[key])
  })

  // One polygon per species, through its percentile on every spoke (0 if the value is missing).
  for (const { species, slot } of entries) {
    const color = SPECIES_COLORS[slot]
    const points = TRAIT_KEYS.map((key, i) => {
      const pct = percentile(key, species[key])
      return { key, value: species[key], pct, xy: point(i, pct ?? 0) }
    })
    svg
      .append('polygon')
      .attr('class', 'shape')
      .attr('points', points.map((p) => p.xy).join(' '))
      .style('fill', color)
      .style('stroke', color)
    svg
      .append('g')
      .selectAll('circle')
      .data(points)
      .join('circle')
      .attr('class', 'point')
      .attr('cx', (p) => p.xy[0])
      .attr('cy', (p) => p.xy[1])
      .attr('r', 4.5)
      .style('fill', color)
      .on('mousemove', (event, p) => {
        const label = COMPARED_TRAITS[p.key]
        const { unit } = TRAITS[p.key]
        const value = p.value == null ? 'no data' : `${p.value}${unit ? ` ${unit}` : ''}`
        const rank = p.pct == null ? '' : `<br>Larger than ${Math.round(p.pct)}% of species`
        showTooltip(event, `<b><i>${species.name}</i></b><br>${label}: ${value}${rank}`)
      })
      .on('mouseleave', hideTooltip)
  }
}

// Table: for each species its value and its percentile among all species, then a few facts.
function valuesTable(entries, percentile) {
  const header = entries
    .map(
      ({ species, slot }) => `<th colspan="2">
        <span class="swatch" style="background: ${SPECIES_COLORS[slot]}"></span>
        <i>${species.name}</i></th>`,
    )
    .join('')

  const traitRows = TRAIT_KEYS.map((key) => {
    const label = COMPARED_TRAITS[key]
    const { unit } = TRAITS[key]
    const cells = entries.map(({ species }) => {
      const value = species[key]
      const pct = percentile(key, value)
      return value == null
        ? '<td>–</td><td></td>'
        : `<td>${value}</td><td class="percentile">${ordinal(Math.round(pct))}</td>`
    })
    return `<tr><td>${label}${unit ? ` (${unit})` : ''}</td>${cells.join('')}</tr>`
  })

  const facts = [
    ['Family', (s) => s.family],
    ['Diet', (s) => s.trophicNiche],
    ['Lifestyle', (s) => s.primaryLifestyle],
    ['Migration', (s) => MIGRATION[s.migration]],
  ]
  const factRows = facts.map(
    ([label, valueOf], j) =>
      `<tr class="${j === 0 ? 'facts-start' : ''}"><td>${label}</td>${entries
        .map(({ species }) => `<td colspan="2" class="fact">${valueOf(species) ?? '–'}</td>`)
        .join('')}</tr>`,
  )

  return `<table class="compare-values">
    <thead><tr><th>Trait</th>${header}</tr></thead>
    <tbody>${traitRows.join('')}${factRows.join('')}</tbody>
  </table>`
}

// 1 -> '1st', 2 -> '2nd', 3 -> '3rd', 11 -> '11th', 22 -> '22nd'.
function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'
  return `${n}${suffix}`
}
