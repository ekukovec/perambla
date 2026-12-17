import { load, save } from './storage.ts'

// The Keep buttons are the real thing: what you keep here is kept in the app
const isIds = (value: unknown): value is string[] => Array.isArray(value)

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-keep]')) {
  const id = button.dataset.keep!
  const show = () => {
    const isKept = load('kept', [], isIds).includes(id)
    button.setAttribute('aria-pressed', String(isKept))
    button.textContent = isKept ? 'Kept' : 'Keep'
  }
  button.addEventListener('click', () => {
    const kept = load('kept', [], isIds)
    save('kept', kept.includes(id) ? kept.filter((other) => other !== id) : [...kept, id])
    show()
  })
  show()
}
