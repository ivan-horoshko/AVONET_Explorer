// Shows and hides the right panel (Details). It is hidden by default and opens:
// - automatically, when a map cell or a species is selected: show(tab). It then closes again
//   once both selections are cleared.
// - with its toggle button. It then stays open until the button hides it.
// - with the Cell or Species icon under the button (while closed), on that tab; it then stays
//   open like with the button.
// Whether it is open, and how it was opened, is remembered for a page refresh.
import { loadSaved, save } from '../utils/session.js'

export function createDetailsPanel(workspace, toggle, tabs) {
  const saved = loadSaved()
  let open = saved.detailsOpen === true
  let pinned = saved.detailsPinned === true // opened with the button
  let previous = null // the selections at the last update

  function render() {
    workspace.classList.toggle('details-hidden', !open)
    toggle.setAttribute('aria-expanded', open)
    const label = `${open ? 'Hide' : 'Show'} details`
    toggle.setAttribute('aria-label', label)
    toggle.title = label
  }

  function set(newOpen, newPinned) {
    open = newOpen
    pinned = newPinned
    save({ detailsOpen: open, detailsPinned: pinned })
    render()
  }

  toggle.addEventListener('click', () => set(!open, !open))

  // The icons under the button while the panel is closed: open it on that tab.
  for (const button of toggle.parentElement.querySelectorAll('[data-open-tab]')) {
    button.addEventListener('click', () => {
      tabs.select(button.dataset.openTab)
      set(true, true) // opened by the user, like with the button
    })
  }
  render()

  return {
    /** Opens the panel (if hidden) on the tab "cell" or "species". */
    show(tab) {
      tabs.select(tab)
      if (!open) set(true, false)
    },

    // When a selection is cleared, a panel that opened automatically switches to the tab that
    // still has one, or closes if there is none.
    update({ selectedCell, selectedSpecies }) {
      const cleared =
        previous !== null &&
        ((previous.selectedCell !== null && selectedCell === null) ||
          (previous.selectedSpecies !== null && selectedSpecies === null))
      previous = { selectedCell, selectedSpecies }
      if (!cleared || !open || pinned) return
      if (selectedCell !== null) tabs.select('cell')
      else if (selectedSpecies !== null) tabs.select('species')
      else set(false, false)
    },
  }
}
