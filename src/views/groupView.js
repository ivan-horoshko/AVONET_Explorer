// View: does a trait differ between groups of birds? One box plot per group (T2).
// The trait comes from the sidebar (state.trait); grouping, sorting and log scale are chosen here.
//
// Box plot with individual points: structure adapted from the D3 Graph Gallery,
// https://d3-graph-gallery.com/graph/boxplot_show_individual_points.html
// Changes: d3 v7 (d3.group instead of d3.nest), horizontal layout, 5th–95th percentile whiskers,
// a sample of the points, mean, tooltips, sorting, log scale, click a group to filter.
import * as d3 from 'd3'
import { GROUPS, TRAITS, groupName, traitLabel } from '../data/fields.js'
import { FILTERS, matchesFilters } from '../data/filters.js'
import { showTooltip, hideTooltip } from '../components/tooltip.js'
import { withUnit } from '../utils/format.js'

const MAX_DOTS = 250 // species drawn as dots per group (all are used for the statistics)
const margin = { top: 16, right: 70, bottom: 46, left: 170 }
const rowHeight = 34

export function create(container, data, state, { selectSpecies, toggleFilter }) {
  container.innerHTML = `
    <div class="toolbar">
      <label>Group by <select class="group-select"></select></label>
      <label>Sort by
        <select class="sort-select">
          <option value="mean">Mean</option>
          <option value="median">Median</option>
        </select>
      </label>
      <label><input type="checkbox" class="log-check" checked /> Log scale</label>
    </div>
    <div class="legend">
      <span><svg width="12" height="12"><path class="mean" d="M6 0L12 6L6 12L0 6Z" /></svg>Mean</span>
      <span><span class="swatch box"></span>Middle 50%, line at median</span>
      <span>Whiskers: 5th–95th percentile</span>
      <span><span class="swatch dot"></span>Species (up to ${MAX_DOTS} per group)</span>
    </div>
    <div class="chart"></div>`

  const groupSelect = d3.select(container).select('.group-select')
  const sortSelect = d3.select(container).select('.sort-select')
  const logCheck = d3.select(container).select('.log-check')
  const chart = d3.select(container).select('.chart')

  for (const [key, { label }] of Object.entries(GROUPS)) {
    groupSelect.append('option').attr('value', key).text(label)
  }
  groupSelect.on('change', draw)
  sortSelect.on('change', draw)
  logCheck.on('change', draw)

  let current = state.get()

  // Redraw when the panel changes size: window resized, or the tab becomes visible.
  new ResizeObserver(draw).observe(container)

  // Called by main.js whenever the shared state changes (trait, filters, selected species).
  function update(newState) {
    current = newState
    draw()
  }

  function draw() {
    const width = chart.node().clientWidth
    if (width === 0) return // the Groups tab is hidden: nothing to draw yet
    chart.selectAll('*').remove()

    const groupKey = groupSelect.property('value')
    // Apply the sidebar filters, except the one on the field we group by: that one only
    // highlights its group (the others are dimmed), so the groups can still be compared.
    const species = data.species.filter((s) => matchesFilters(s, current.filters, groupKey))
    const groups = computeGroups(species, groupKey, current.trait, sortSelect.property('value'))

    if (groups.length === 0) {
      chart.append('p').attr('class', 'note').text('No species match the current filters.')
      return
    }
    drawBoxPlots(chart, width, groups, {
      traitKey: current.trait,
      log: logCheck.property('checked'),
      selectedSpecies: current.selectedSpecies,
      chosenGroup: groupKey in FILTERS ? (current.filters[groupKey] ?? null) : null,
      onGroupClick: groupKey in FILTERS ? (value) => toggleFilter(groupKey, value) : null,
      onDotClick: selectSpecies,
    })
  }

  return { update }
}

/**
 * Splits `species` into groups by `groupKey` (e.g. 'trophicNiche') and summarises `traitKey`
 * (e.g. 'beakLengthCulmen') in each group. Species missing either value are skipped.
 * Returns one object per group, sorted by `sortKey` ('mean' or 'median'), largest first.
 */
export function computeGroups(species, groupKey, traitKey, sortKey) {
  const valid = species.filter((s) => s[groupKey] != null && s[traitKey] != null)
  const byGroup = d3.group(valid, (s) => s[groupKey]) // Map: group value → species

  // Shuffle with a fixed seed: a random sample of dots, but the same one every time.
  const shuffle = d3.shuffler(d3.randomLcg(7))

  const groups = Array.from(byGroup, ([value, members]) => {
    const values = members.map((s) => s[traitKey]).sort(d3.ascending)
    return {
      value,
      name: groupName(groupKey, value),
      n: values.length,
      mean: d3.mean(values),
      median: d3.quantileSorted(values, 0.5),
      q1: d3.quantileSorted(values, 0.25),
      q3: d3.quantileSorted(values, 0.75),
      p5: d3.quantileSorted(values, 0.05),
      p95: d3.quantileSorted(values, 0.95),
      members,
      sample: members.length > MAX_DOTS ? shuffle(members.slice()).slice(0, MAX_DOTS) : members,
    }
  })
  return groups.sort((a, b) => b[sortKey] - a[sortKey])
}

function drawBoxPlots(chart, width, groups, options) {
  const { traitKey, log, selectedSpecies, chosenGroup, onGroupClick, onDotClick } = options
  const { label, unit } = TRAITS[traitKey]

  // 1. SVG and inner area (the usual d3 margin convention).
  const innerWidth = width - margin.left - margin.right
  const innerHeight = groups.length * rowHeight
  const svg = chart
    .append('svg')
    .attr('class', 'boxplot')
    .attr('width', width)
    .attr('height', innerHeight + margin.top + margin.bottom)
  const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)

  // 2. Scales. x: trait value -> pixels, wide enough for the whiskers and the dots drawn.
  //    y: group name -> a horizontal band (one row per group).
  const shown = groups.flatMap((d) => [d.p5, d.p95, ...d.sample.map((s) => s[traitKey])])
  const x = log
    ? d3.scaleLog().domain([d3.min(shown) * 0.9, d3.max(shown) * 1.1])
    : d3.scaleLinear().domain([0, d3.max(shown) * 1.05])
  x.range([0, innerWidth])
  const y = d3
    .scaleBand()
    .domain(groups.map((d) => d.name))
    .range([0, innerHeight])
    .padding(0.28)
  const boxHeight = y.bandwidth()
  const middle = boxHeight / 2
  const dotY = (s) => middle + jitter(s.id) * boxHeight * 1.25

  // 3. X axis with dashed grid lines. On a log axis keep only ticks starting with 1, 2 or 5.
  const ticks = log ? x.ticks(6).filter((t) => [1, 2, 5].includes(firstDigit(t))) : x.ticks(6)
  g.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(ticks).tickFormat(shortNumber).tickSize(-innerHeight))
  g.append('text')
    .attr('x', innerWidth / 2)
    .attr('y', innerHeight + 38)
    .attr('text-anchor', 'middle')
    .text(traitLabel(traitKey) + (log ? ', log scale' : ''))
  g.append('text')
    .attr('class', 'header')
    .attr('x', innerWidth + 12)
    .attr('y', -4)
    .text('SPECIES')

  // 4. One <g> per group, moved to its row. Inside it, y goes from 0 to boxHeight.
  const rows = g
    .selectAll('.row')
    .data(groups)
    .join('g')
    .attr('class', 'row')
    .attr('transform', (d) => `translate(0,${y(d.name)})`)
    .classed('dimmed', (d) => chosenGroup !== null && d.value !== chosenGroup)

  // Clicking anywhere on a row sets (or removes) the sidebar filter for that group.
  if (onGroupClick) {
    rows.classed('clickable', true).on('click', (event, d) => {
      hideTooltip()
      onGroupClick(d.value)
    })
    // An invisible rectangle covering the whole row, so the empty space is clickable too.
    rows
      .append('rect')
      .attr('class', 'row-bg')
      .attr('x', -margin.left)
      .attr('y', (boxHeight - rowHeight) / 2)
      .attr('width', width)
      .attr('height', rowHeight)
  }

  rows
    .append('text')
    .attr('class', 'group-name')
    .classed('chosen', (d) => d.value === chosenGroup)
    .attr('x', -12)
    .attr('y', middle)
    .attr('dy', '0.35em')
    .attr('text-anchor', 'end')
    .text((d) => d.name)

  rows
    .append('text')
    .attr('class', 'count')
    .attr('x', innerWidth + 12)
    .attr('y', middle)
    .attr('dy', '0.35em')
    .text((d) => d3.format(',')(d.n))

  // Whisker: 5th to 95th percentile.
  rows
    .append('line')
    .attr('class', 'whisker')
    .attr('x1', (d) => x(d.p5))
    .attr('x2', (d) => x(d.p95))
    .attr('y1', middle)
    .attr('y2', middle)

  // Species dots (a sample of up to MAX_DOTS). Click → species card.
  rows
    .selectAll('.dot')
    .data((d) => d.sample.map((species) => ({ species, group: d.name })))
    .join('circle')
    .attr('class', 'dot')
    .attr('cx', (d) => x(d.species[traitKey]))
    .attr('cy', (d) => dotY(d.species))
    .attr('r', 2.2)
    .on('mousemove', (event, d) =>
      showTooltip(
        event,
        `<b><i>${d.species.name}</i></b><br>${d.group}<br>
         ${label}: ${withUnit(d.species[traitKey], unit)}<br>Click for details`,
      ),
    )
    .on('mouseleave', hideTooltip)
    .on('click', (event, d) => {
      event.stopPropagation() // don't also trigger the row's click (filter)
      hideTooltip()
      onDotClick(d.species.id)
    })

  // Box: middle 50% of the species (first to third quartile).
  rows
    .append('rect')
    .attr('class', 'box')
    .attr('x', (d) => x(d.q1))
    .attr('width', (d) => Math.max(2, x(d.q3) - x(d.q1)))
    .attr('height', boxHeight)
    .attr('rx', 4)
    .on('mousemove', (event, d) =>
      showTooltip(
        event,
        `<b>${d.name}</b> · ${d3.format(',')(d.n)} species<br>
         Mean ${withUnit(d.mean, unit)} · median ${withUnit(d.median, unit)}<br>
         Middle 50%: ${withUnit(d.q1, unit)} – ${withUnit(d.q3, unit)}`,
      ),
    )
    .on('mouseleave', hideTooltip)

  // Median line and mean diamond (the mouse passes through them to the box, see CSS).
  rows
    .append('line')
    .attr('class', 'median')
    .attr('x1', (d) => x(d.median))
    .attr('x2', (d) => x(d.median))
    .attr('y1', 0)
    .attr('y2', boxHeight)
  rows
    .append('path')
    .attr('class', 'mean')
    .attr('d', d3.symbol(d3.symbolDiamond, 64))
    .attr('transform', (d) => `translate(${x(d.mean)},${middle})`)

  // The species selected in Details › Species, circled in its group.
  for (const group of groups) {
    const s = group.members.find((m) => m.id === selectedSpecies)
    if (!s) continue
    g.append('circle')
      .attr('class', 'selected')
      .attr('cx', x(s[traitKey]))
      .attr('cy', y(group.name) + dotY(s))
      .attr('r', 5)
  }
}

// A fixed pseudo-random number between -0.5 and 0.5 for each species id. Using it instead of
// Math.random() keeps every dot in the same place when the chart is redrawn.
function jitter(id) {
  return ((id * 0.618034) % 1) - 0.5
}

// First significant digit of a number: 20 -> 2, 0.5 -> 5, 100 -> 1.
function firstDigit(n) {
  return Math.round(n / 10 ** Math.floor(Math.log10(n)))
}

// Axis labels: 0.5, 20, 500, 2k, 50k.
function shortNumber(n) {
  return n >= 1000 ? d3.format('~s')(n) : d3.format('~g')(n)
}
