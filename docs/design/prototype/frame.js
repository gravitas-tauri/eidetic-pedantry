// Prototype only: adds the tabs to every page with data-area, and wires the delete dialog.
const AREAS = [
  { id: 'study', label: 'Study', href: 'study.html' },
  { id: 'library', label: 'Library', href: 'library.html' },
  { id: 'data', label: 'Data', href: 'data.html' },
]

const area = document.body.dataset.area
const header = document.querySelector('.app-header')
if (area && header) {
  const nav = document.createElement('nav')
  nav.className = 'tabs'
  nav.setAttribute('aria-label', 'Main')
  nav.innerHTML = AREAS.map(({ id, label, href }) => `
    <a href="${href}"${id === area ? ' aria-current="page"' : ''}>
      <svg aria-hidden="true"><use href="icons.svg#${id}"/></svg>
      <span>${label}</span>
    </a>`).join('')
  header.append(nav)
}

// Delete dialog: any [data-delete] button opens #delete-dialog with that note's front and back.
const dialog = document.getElementById('delete-dialog')
if (dialog) {
  let opener = null
  for (const button of document.querySelectorAll('[data-delete]')) {
    button.addEventListener('click', () => {
      opener = button
      const [front, back, cards] = button.dataset.delete.split('|')
      dialog.querySelector('[data-front]').textContent = front
      dialog.querySelector('[data-back]').textContent = back
      dialog.querySelector('[data-cards]').textContent = cards === '1' ? '1 card' : `${cards} cards`
      dialog.showModal()
      dialog.querySelector('[autofocus]')?.focus()
    })
  }
  dialog.addEventListener('close', () => opener?.focus())
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close() })
  if (new URLSearchParams(location.search).has('delete')) document.querySelector('[data-delete]')?.click()
}
