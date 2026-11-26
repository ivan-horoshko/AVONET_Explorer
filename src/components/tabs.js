// Tabs: the buttons in `tabList` have data-tab="name"; the panels next to the tab list have
// data-panel="name". Selecting a tab shows its panel and hides the others, then calls
// onSelect(name) if given.

export function createTabs(tabList, onSelect) {
  const buttons = tabList.querySelectorAll('[role="tab"]')
  const panels = tabList.parentElement.querySelectorAll(':scope > [data-panel]')

  function select(name) {
    for (const button of buttons) button.setAttribute('aria-selected', button.dataset.tab === name)
    for (const panel of panels) panel.hidden = panel.dataset.panel !== name
    if (onSelect) onSelect(name)
  }

  for (const button of buttons) {
    button.addEventListener('click', () => select(button.dataset.tab))
  }

  return { select }
}
