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
import { onResize } from '../components/resize.js'
import { loadSaved, save } from '../utils/session.js'
import { withUnit } from '../utils/format.js'

const MAX_DOTS = 250 // species drawn as dots per group (all are used for the statistics)
const EXTREME_DOTS = 10 // of those, always the 10 smallest and the 10 largest (see sampleDots)
const margin = { top: 20, right: 80, bottom: 56, left: 200 }
const rowHeight = 44
const DOT_RADIUS = 3 // drawn size of a species dot
const HIT_RADIUS = 8 // size of the invisible circle that catches the mouse

export function create(container, data, state, { selectSpecies, deselectSpecies, toggleFilter }) {
  container.innerHTML = `
    <h2 class="view-title chart-title"></h2>
    <div class="toolbar-box"><div class="toolbar">
      <div class="toolbar-left">
        <label>Group by <select class="group-select"></select></label>
        <label>Sort by
          <select class="sort-select">
            <option value="mean">Mean</option>
            <option value="median">Median</option>
          </select>
        </label>
      </div>
      <div class="toolbar-right">
        <span class="help">
          <button type="button" class="ghost round" id="log-help-btn" aria-label="About this chart and its options" aria-expanded="false" aria-controls="log-help">?</button>
          <div class="popover wide" id="log-help" role="note" hidden>
            <p><b>What you see.</b> Does the trait chosen in the sidebar differ between groups of
            birds? Each row is one group. The box holds the middle 50% of its species, the line
            inside is the median, the diamond the mean, and the whiskers reach the 5th and 95th
            percentiles. Each dot is a species. Rows that sit further right have larger values;
            a wide box means the group varies a lot.</p>
            <p><b>Dots.</b> A group with more than ${MAX_DOTS} species shows ${MAX_DOTS} of them:
            the ${EXTREME_DOTS} smallest and the ${EXTREME_DOTS} largest, so the outliers are
            always there, and ${MAX_DOTS - 2 * EXTREME_DOTS} evenly spaced from smallest to largest
            in between (every k-th species), so the dots follow the distribution. The extremes are
            therefore slightly over-represented. The box, whiskers and mean always use all
            species.</p>
            <p><b>Group by.</b> Chooses how species are split into rows (for example by family or
            by trophic niche).</p>
            <p><b>Sort by.</b> Orders the rows from the highest to the lowest mean or median, so
            the groups are easy to rank.</p>
            <p><b>Log scale.</b> Equal distances on the axis mean equal ratios (×2, ×10), so small
            and large values both stay readable. Untick it for a linear axis, where a few large
            values can squash the rest.</p>
            <p><b>Interact.</b> Point at a row (an empty part of it, or the mean or median) for the
            group's statistics, or at a dot for that species. Click a row to filter by that group, click a dot to see the
            species, and click it again (or press Esc) to deselect.</p>
          </div>
        </span>
        <label><input type="checkbox" class="log-check" checked /> Log scale</label>
      </div>
    </div></div>
    <div class="chart"></div>
    <div class="legend">
      <span><svg width="12" height="12" viewBox="0 0 12 12"><path class="mean" d="M6 0L12 6L6 12L0 6Z" /></svg>Mean</span>
      <span><span class="swatch box"></span>Middle 50%, line at median</span>
      <span>Whiskers: 5th–95th percentile</span>
      <span><span class="swatch dot"></span>Species (up to ${MAX_DOTS} per group, see ?)</span>
    </div>`

  const groupSelect = d3.select(container).select('.group-select')
  const sortSelect = d3.select(container).select('.sort-select')
  const logCheck = d3.select(container).select('.log-check')
  const chart = d3.select(container).select('.chart')
  const title = d3.select(container).select('.chart-title')

  for (const [key, { label }] of Object.entries(GROUPS)) {
    groupSelect.append('option').attr('value', key).text(label)
  }
  // Group by, Sort by and Log scale are restored after a page refresh (utils/session.js).
  const saved = loadSaved().groups
  if (saved && GROUPS[saved.group]) {
    groupSelect.property('value', saved.group)
    sortSelect.property('value', saved.sort)
    logCheck.property('checked', saved.log)
  }
  const changed = () => {
    save({
      groups: {
        group: groupSelect.property('value'),
        sort: sortSelect.property('value'),
        log: logCheck.property('checked'),
      },
    })
    draw()
  }
  groupSelect.on('change', changed)
  sortSelect.on('change', changed)
  logCheck.on('change', changed)

  // Help popover next to Log scale: opens with the ? button, closes with Esc or a click elsewhere.
  const helpBtn = container.querySelector('#log-help-btn')
  const helpPop = container.querySelector('#log-help')
  function setHelp(open) {
    helpPop.hidden = !open
    helpBtn.setAttribute('aria-expanded', String(open))
  }
  helpBtn.addEventListener('click', () => setHelp(helpPop.hidden))
  document.addEventListener('keydown', (e) => e.key === 'Escape' && setHelp(false))
  // Capture phase: dots stop their click from bubbling (so the row does not filter), and a
  // bubbling listener would never see those clicks.
  document.addEventListener(
    'click',
    (e) => {
      if (!e.target.closest('#log-help-btn, #log-help')) setHelp(false)
    },
    true,
  )

  // The Log scale option looks like the dropdowns and is highlighted on hover (.log-option).
  d3.select(logCheck.node().parentNode).classed('log-option', true)

  let current = state.get()

  // Redraw when the panel changes size: window resized, or the tab becomes visible.
  onResize(container, draw)

  // Called by main.js whenever the shared state changes (trait, filters, selected species).
  function update(newState) {
    current = newState
    draw()
  }

  function draw() {
    if (chart.node().clientWidth === 0) return // the Groups tab is hidden: nothing to draw yet
    // The space inside the padding, so that the drawing is exactly as wide as it is shown.
    const { paddingLeft, paddingRight } = getComputedStyle(chart.node())
    const width = chart.node().clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
    chart.selectAll('*').remove()

    const groupKey = groupSelect.property('value')
    // Same pattern as the map title: small caps prefix, then the trait name.
    title.text(null)
    title.append('span').text(`Distribution by ${GROUPS[groupKey].label}`)
    title.append(() => document.createTextNode(` ${traitLabel(current.trait)}`))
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
      onDeselect: deselectSpecies,
    })
  }

  return { update }
}

/**
 * Splits `species` into groups by `groupKey` (e.g. 'trophicNiche') and summarises `traitKey`
 * (e.g. 'beakLengthCulmen') in each group. Species missing either value are skipped.
 * Returns one object per group, sorted by `sortKey` ('mean' or 'median'), largest first.
 */
/**
 * The species of a group that get a dot, when there are more than MAX_DOTS: the EXTREME_DOTS
 * smallest and largest (so the outliers are always visible), and between them species evenly
 * spaced from smallest to largest (every k-th one), so the dots still follow the distribution.
 */
function sampleDots(members, traitKey) {
  if (members.length <= MAX_DOTS) return members
  const sorted = members.slice().sort((a, b) => a[traitKey] - b[traitKey])
  const n = sorted.length
  const middle = sorted.slice(EXTREME_DOTS, n - EXTREME_DOTS)
  const count = MAX_DOTS - 2 * EXTREME_DOTS
  const step = (middle.length - 1) / (count - 1)
  const spaced = d3.range(count).map((i) => middle[Math.round(i * step)])
  return [...sorted.slice(0, EXTREME_DOTS), ...spaced, ...sorted.slice(n - EXTREME_DOTS)]
}

export function computeGroups(species, groupKey, traitKey, sortKey) {
  const valid = species.filter((s) => s[groupKey] != null && s[traitKey] != null)
  const byGroup = d3.group(valid, (s) => s[groupKey]) // Map: group value → species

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
      sample: sampleDots(members, traitKey),
    }
  })
  return groups.sort((a, b) => b[sortKey] - a[sortKey])
}

function drawBoxPlots(chart, width, groups, options) {
  const { traitKey, log, selectedSpecies, chosenGroup, onGroupClick, onDotClick, onDeselect } =
    options
  const { label, unit } = TRAITS[traitKey]

  // 1. SVG and inner area (the usual d3 margin convention).
  const innerWidth = width - margin.left - margin.right
  const innerHeight = groups.length * rowHeight
  const height = innerHeight + margin.top + margin.bottom
  // While a side panel slides, the chart is not redrawn yet (see onResize): the viewBox makes
  // the drawing stretch horizontally with the available width until the sharp redraw. The height
  // stays fixed, so the rows do not move.
  const svg = chart
    .append('svg')
    .attr('class', 'boxplot')
    .attr('width', '100%')
    .attr('height', height)
    .attr('viewBox', `0 0 ${width} ${height}`)
    .attr('preserveAspectRatio', 'none')
    // A click on the bare SVG (outside the rows) deselects the species. Clicks that bubble up
    // from a row or a dot have another target, so they are ignored here.
    .on('click', (event) => {
      if (event.target === svg.node() && selectedSpecies !== null) onDeselect()
    })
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
    .attr('y', innerHeight + 46)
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

  // Species dots (up to MAX_DOTS, see sampleDots). They are only drawn here; the mouse is handled
  // by the larger invisible circles added after the box (see "hit layer" below).
  const dotsByRow = rows
    .selectAll('.dot')
    .data((d) => d.sample.map((species) => ({ species, group: d.name })))
    .join('circle')
    .attr('class', 'dot')
    .attr('cx', (d) => x(d.species[traitKey]))
    .attr('cy', (d) => dotY(d.species))
    .attr('r', DOT_RADIUS)

  // Box: middle 50% of the species (first to third quartile).
  rows
    .append('rect')
    .attr('class', 'box')
    .attr('x', (d) => x(d.q1))
    .attr('width', (d) => Math.max(2, x(d.q3) - x(d.q1)))
    .attr('height', boxHeight)
    .attr('rx', 4)

  // Median line and mean diamond (their mouse targets are added further down, above the dots).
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
    .attr('d', d3.symbol(d3.symbolDiamond, 120))
    .attr('transform', (d) => `translate(${x(d.mean)},${middle})`)

  // Hit layer: one transparent circle (HIT_RADIUS) over each dot, drawn above the box so that
  // dots are easy to hit, also inside the box. Hovering one highlights its dot.
  const dotNode = new Map() // species id -> its visible dot
  dotsByRow.each(function (d) {
    dotNode.set(d.species.id, this)
  })
  rows
    .selectAll('.dot-hit')
    .data((d) => d.sample.map((species) => ({ species, group: d.name })))
    .join('circle')
    .attr('class', 'dot-hit')
    .attr('cx', (d) => x(d.species[traitKey]))
    .attr('cy', (d) => dotY(d.species))
    .attr('r', HIT_RADIUS)
    .on('mouseenter', (event, d) => {
      d3.select(dotNode.get(d.species.id)).classed('hover', true).attr('r', DOT_RADIUS + 2).raise()
    })
    .on('mousemove', (event, d) =>
      showTooltip(
        event,
        `<b><i>${d.species.name}</i></b><br>${d.group}<br>
         ${label}: ${withUnit(d.species[traitKey], unit)}<br>${
           d.species.id === selectedSpecies ? 'Click again to deselect' : 'Click for details'
         }`,
      ),
    )
    .on('mouseleave', (event, d) => {
      d3.select(dotNode.get(d.species.id)).classed('hover', false).attr('r', DOT_RADIUS)
      hideTooltip()
    })
    .on('click', (event, d) => {
      event.stopPropagation() // don't also trigger the row's click (filter)
      hideTooltip()
      // Clicking the selected species again deselects it.
      if (d.species.id === selectedSpecies) onDeselect()
      else onDotClick(d.species.id)
    })

  // Invisible targets on the median line and the mean diamond, above the dots' hit circles, so
  // the group's statistics can be reached even in a row full of dots.
  rows
    .append('rect')
    .attr('class', 'stat-hit')
    .attr('x', (d) => x(d.median) - 5)
    .attr('width', 10)
    .attr('height', boxHeight)
  rows
    .append('circle')
    .attr('class', 'stat-hit')
    .attr('cx', (d) => x(d.mean))
    .attr('cy', middle)
    .attr('r', 9)

  // The group's statistics show anywhere on its row except over a species dot (which shows that
  // species instead). The events of everything in the row reach the row itself.
  rows
    .on('mousemove', function (event, d) {
      const overDot = event.target.classList.contains('dot-hit')
      d3.select(this).classed('stats-shown', !overDot)
      if (overDot) return
      showTooltip(
        event,
        `<b>${d.name}</b> · ${d3.format(',')(d.n)} species<br>
         Mean ${withUnit(d.mean, unit)} · median ${withUnit(d.median, unit)}<br>
         Middle 50%: ${withUnit(d.q1, unit)} – ${withUnit(d.q3, unit)}`,
      )
    })
    .on('mouseleave', function () {
      d3.select(this).classed('stats-shown', false)
      hideTooltip()
    })

  // The species selected in Details › Species, circled in its group.
  for (const group of groups) {
    const s = group.members.find((m) => m.id === selectedSpecies)
    if (!s) continue
    g.append('circle')
      .attr('class', 'selected')
      .attr('cx', x(s[traitKey]))
      .attr('cy', y(group.name) + dotY(s))
      .attr('r', 7)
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
