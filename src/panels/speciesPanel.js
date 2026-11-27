// Details › Species: card of the selected species (state.selectedSpecies).
import { TRAITS, MIGRATION, DESCRIPTIONS } from '../data/fields.js'
import { showTooltip, hideTooltip } from '../components/tooltip.js'
import { withUnit } from '../utils/format.js'
import { MAX_COMPARED } from '../state.js'
import { photoSources, photoUrl, credit } from '../utils/photo.js'

// The frame that takes the place of a photo, so the panel has the same layout for every species.
// kind: 'loading' (photos still downloading), 'none' (this species has no photo) or 'error'.
const PLACEHOLDER_TEXT = {
  loading: 'Loading photo…',
  none: 'No photo available for this species',
  error: 'The photo could not be loaded',
}
function placeholder(kind) {
  return `<figure class="photo"><div class="photo-placeholder ${kind}" role="img"
      aria-label="${PLACEHOLDER_TEXT[kind]}">
      <svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true" fill="none"
        stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" />
        <path d="M3 17l5-5 4 4 3-3 6 6" /></svg>
      <span>${PLACEHOLDER_TEXT[kind]}</span></div></figure>`
}

// Enlarged photo, over the page. A <dialog> opened with showModal() dims the page behind it
// (::backdrop in the CSS) and closes with Esc by itself; here it also closes with the × button
// (a form with method="dialog") or a click outside the photo.
const dialog = document.createElement('dialog')
dialog.className = 'photo-dialog'
document.body.append(dialog)
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close() // the dialog itself is only hit outside the figure
})

function openPhoto(s) {
  dialog.innerHTML = `
    <form method="dialog"><button class="close" aria-label="Close">×</button></form>
    <figure>
      <img alt="${s.name}" src="${photoUrl(s.photo, 900)}">
      <figcaption><i>${s.name}</i> · ${credit(s.photo)}</figcaption>
    </figure>`
  dialog.showModal()
}

export function createSpeciesPanel(container, data, { onAdd }) {
  // What the panel shows depends only on these. Any other change of the shared state (filters,
  // map cell, ...) leaves the panel alone, so the photo is not reloaded and does not flicker.
  let shownKey = null

  // Tooltip of the tags. The listeners are on the container (which is never replaced), so they
  // keep working after each new card is drawn.
  container.addEventListener('mousemove', (e) => {
    const tag = e.target.closest('.tags [data-tip]')
    if (tag) showTooltip(e, `<b>${tag.textContent}</b><br>${tag.dataset.tip}`)
    else hideTooltip()
  })
  container.addEventListener('mouseleave', hideTooltip)

  function update(state) {
    const species = state.selectedSpecies === null ? null : data.species[state.selectedSpecies]
    const key = JSON.stringify([
      state.selectedSpecies,
      species?.photo?.key ?? null, // the photo can arrive after the panel was first drawn
      data.photosReady,
      state.trait,
      state.compared.map((c) => c.id),
    ])
    if (key === shownKey) return
    shownKey = key

    if (state.selectedSpecies === null) {
      container.innerHTML =
        '<p class="note">No species selected. Search for one in the sidebar.</p>'
      return
    }

    const s = data.species[state.selectedSpecies]
    // Tags "Diet: Nectarivore", …; hovering one shows what it means (DESCRIPTIONS).
    const tags = [
      ['Diet', 'trophicNiche', s.trophicNiche],
      ['Lifestyle', 'primaryLifestyle', s.primaryLifestyle],
      ['Migration', 'migration', MIGRATION[s.migration]],
      ['Habitat', 'habitat', s.habitat],
    ]
      .filter(([, , value]) => value) // skip missing values
      .map(
        ([label, field, value]) =>
          `<span data-tip="${DESCRIPTIONS[field][value] ?? ''}"><small>${label}:</small> ${value}</span>`,
      )
      .join('')
    // One row per trait; the trait chosen in the sidebar is highlighted.
    const rows = Object.entries(TRAITS)
      .map(
        ([key, { label, unit }]) =>
          `<tr class="${key === state.trait ? 'current' : ''}">
            <td>${label}</td><td>${withUnit(s[key], unit)}</td></tr>`,
      )
      .join('')

    // Button to add the species to the comparison (disabled if already in it, or if full).
    const inComparison = state.compared.some((c) => c.id === s.id)
    const full = state.compared.length >= MAX_COMPARED
    const buttonText = inComparison
      ? 'In the comparison'
      : full
        ? `Comparison full (${MAX_COMPARED})`
        : '+ Add to comparison'

    // Photo with its credit line (every license needs the attribution, so they go together).
    // Without a photo, a placeholder of the same size is shown (loading, none or error).
    const photo = s.photo
    const figure = photo
      ? `<figure class="photo">
           <button type="button" class="photo-open" title="Click to enlarge">
             <img alt="${s.name}" loading="lazy" ${Object.entries(photoSources(photo))
               .map(([k, v]) => `${k}="${v}"`)
               .join(' ')}>
           </button>
           <figcaption>${credit(photo)}</figcaption>
         </figure>`
      : placeholder(data.photosReady ? 'none' : 'loading')

    container.innerHTML = `
      <p class="kicker">${s.family} · ${s.order}</p>
      <h3 class="species-name">${s.name}</h3>
      <div class="tags">${tags}</div>
      ${figure}
      <button type="button" class="btn small" id="add-to-comparison"
        ${inComparison || full ? 'disabled' : ''}>${buttonText}</button>
      <p class="range">${
        s.cells.length
          ? `Range: ${s.cells.length.toLocaleString('en-GB')} grid cells`
          : 'No range data for this species.'
      }</p>
      <table class="trait-table">
        <thead><tr><th>Trait</th><th>Value</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${s.inferred ? '<p class="note">Traits estimated from a related species.</p>' : ''}`

    // If the image cannot be loaded, swap the figure (and its credit) for the placeholder.
    container.querySelector('.photo img')?.addEventListener('error', (e) => {
      e.target.closest('figure').outerHTML = placeholder('error')
    })
    container.querySelector('#add-to-comparison').addEventListener('click', () => onAdd(s.id))
    container.querySelector('.photo-open')?.addEventListener('click', () => openPhoto(s))
  }

  return { update }
}
