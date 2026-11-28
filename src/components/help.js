// "?" buttons that open a short explanation (a popover), as in the Map and Groups views.
// helpButton() returns the HTML of one; a single set of listeners (below) opens and closes all
// of them: a click on a "?" opens its popover (and closes any other), a click elsewhere or Esc
// closes it.

/**
 * @param {string} id     Unique id of the popover.
 * @param {string} label  What it explains, for screen readers ("About the star plot").
 * @param {string} html   The explanation (our own text).
 */
export function helpButton(id, label, html) {
  return `<span class="help">
    <button type="button" class="ghost round" data-help aria-label="${label}"
      aria-expanded="false" aria-controls="${id}">?</button>
    <div class="popover wide from-left" id="${id}" role="note" hidden>${html}</div>
  </span>`
}

function open(button) {
  for (const b of document.querySelectorAll('[data-help]')) {
    const isOpen = b === button && b.getAttribute('aria-expanded') !== 'true'
    b.setAttribute('aria-expanded', String(isOpen))
    const popover = document.getElementById(b.getAttribute('aria-controls'))
    popover.hidden = !isOpen
    // It opens to the right of its "?"; if that would go past the panel, to the left instead.
    if (isOpen) {
      popover.classList.remove('to-left')
      const panel = popover.closest('.tab-panel') ?? document.body
      if (popover.getBoundingClientRect().right > panel.getBoundingClientRect().right - 8) {
        popover.classList.add('to-left')
      }
    }
  }
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-help]')
  if (button) open(button)
  else if (!e.target.closest('.popover')) open(null)
})
document.addEventListener('keydown', (e) => e.key === 'Escape' && open(null))
